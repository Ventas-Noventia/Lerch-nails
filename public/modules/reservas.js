// Reservas repartidas en tramos consecutivos. Las fechas de una serie se confirman juntas.
function isoDay(d) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
function addDays(day, n) {
  let d = parseISO(day);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}
const folio = (a) => (a.folio ? 'C-' + String(a.folio).padStart(5, '0') : a.id);
function bookingControls() {
  const form = $id('appointment-form');
  if (!form) return;
  $id('apt-specialist').after(Object.assign(document.createElement('div'), { id: 'assignments' }));
  $id('apt-date')
    .closest('.row')
    .insertAdjacentHTML(
      'afterend',
      '<div id="pattern" class="pair">' +
        dropdown(
          'Repetición',
          'repeat',
          '<option value="0">Una sola cita</option><option value="manual">Elegir fechas</option>' +
            [15, 21, 30].map((d) => '<option value="' + d + '">Cada ' + d + ' días</option>').join(''),
        ) +
        field('Visitas en total', 'copies', 'number', 2, 'min="2" max="6" disabled') +
        '</div><div id="series-editor" hidden><div id="more-dates"></div><button type="button" class="btn btn-sm btn-ln-soft" id="add-day">+ Agregar fecha</button><small id="series-info" aria-live="polite"></small></div>',
    );
  $id('apt-status').after(
    Object.assign(document.createElement('div'), {
      id: 'why',
      innerHTML: field('Motivo de la cancelación', 'reason-cancel', 'text', '', 'maxlength="300"'),
    }),
  );
  $id('assignments').onchange = () => refreshAvailableTimes(val('apt-time'));
  $id('apt-status').onchange = reasonVisible;
  $id('add-day').onclick = addVisitDate;
  $id('repeat').onchange = () => {
    if(val('repeat')==='manual' && !extraDates().length) addVisitDate();
    else previewSeries();
  };
  $id('copies').oninput = previewSeries;
  $id('apt-date').addEventListener('change', previewSeries);
}
function reasonVisible() {
  const cancel = val('apt-status') === 'cancelada';
  $id('why').hidden = !cancel;
  $id('reason-cancel').required = cancel;
}
function assignments() {
  const box = $id('assignments');
  const previous = Object.fromEntries(Array.from(box.querySelectorAll('select'), (s) => [s.id, s.value]));
  box.innerHTML = '';
  if (editing) return;
  const rest = selectedItems().slice(1);
  for (const x of rest) {
    const id = 'who-' + x.id;
    box.insertAdjacentHTML(
      'beforeend',
      dropdown(
        x.name + ' · ' + x.duration + ' min',
        id,
        '<option value="">Misma especialista principal</option>' + staffOptions(),
      ),
    );
    if (previous[id]) setVal(id, previous[id]);
  }
  if (rest.length)
    box.insertAdjacentHTML(
      'beforeend',
      '<small>Si cambias de especialista, se agendarán tramos consecutivos con cobro individual.</small>',
    );
}
function segments(base) {
  let rows = [],
    start = timeToMins(base.time);
  base.items.forEach((x, i) => {
    const person = (i && !editing && $id('who-' + x.id)?.value) || base.specialist_id;
    if (rows.at(-1)?.specialist_id === person) rows.at(-1).items.push(x);
    else
      rows.push({ ...base, specialist_id: person, procedure_id: x.id, items: [x], time: minsToTime(start) });
    start += Number(x.duration);
  });
  return rows;
}
function canPlace(base) {
  return segments(base).every(
    (a) => !blocked(a) && !appState.appointments.some((b) => b.id !== editing?.id && clashes(a, b)),
  );
}
function draftSeries(a) {
  const group = uid(),
    days = visitDates(a.date),
    rows = [];
  check(days.length<=6 && new Set(days).size===days.length && days[0]===a.date,'Revisa las fechas adicionales.');
  check(editing || val('repeat')==='0' || days.length>1,'Agrega otra fecha.');
  for (const date of days) {
    const visit = editing?.visit || uid();
    for (const segment of segments({ ...a, date })) {
      rows.push({
        ...segment,
        visit,
        series: editing?.series || (days.length > 1 ? group : ''),
        paid: rows.length ? 0 : a.paid,
        deposit: rows.length ? 0 : a.deposit,
      });
    }
  }
  check(rows.length <= 18, 'Reduce la serie a un máximo de 18 tramos por operación.');
  check(
    !rows.length || cost(rows[0]) == null || due(rows[0]) >= 0,
    'El anticipo supera el importe del primer tramo.',
  );
  return rows;
}
async function commitVisits(id, rows, old, source, client, initial, method) {
  const refs = rows.map((_, i) => doc('appointments', i ? uid() : id));
  const dates = [...new Set(rows.map((a) => a.date).concat(old ? [old.date] : []))];
  const locks = dates.map((k) => doc('versions', k));
  const versions = await Promise.all(locks.map(async (r) => (await r.get(sourceServer)).data()?.n || 0));
  await Promise.all(
    dates.map(async (date) => {
      const planned = rows.filter((a) => a.date === date && occupies(a));
      if (!planned.length) return;
      const other = await col('appointments').where('date', '==', date).get(sourceServer);
      for (const a of planned) {
        check(!blocked(a), 'Horario bloqueado el ' + date + ' a las ' + a.time);
        check(
          !other.docs.some((x) => x.id !== id && clashes(a, x.data())),
          'Horario ocupado el ' + date + ' a las ' + a.time,
        );
      }
    }),
  );
  const seq = doc('versions', 'reservas');
  await fbDb.runTransaction(async (tx) => {
    const current = await tx.get(refs[0]);
    sameRevision(current, old);
    const readings = await Promise.all(locks.map((r) => tx.get(r)));
    check(
      readings.every((d, i) => (d.data()?.n || 0) === versions[i]),
      'La agenda cambió. Revisa el horario.',
    );
    if (source)
      check((await tx.get(doc('requests', source))).data()?.state === 'pendiente', 'Solicitud ya atendida.');
    let number = old?.folio || ((await tx.get(seq)).data()?.n || 0) + 1;
    if (initial) await movement(tx, { type: 'Anticipo', amount: initial, method, appointment: id });
    if (!old?.folio) tx.set(seq, { n: number + rows.length - 1 });
    locks.forEach((r, i) => tx.set(r, { n: versions[i] + 1 }));
    const first = rows[0];
    if (!client)
      tx.set(doc('clients', first.client_id), {
        name: first.client_name,
        phone: first.client_phone,
        created: today(),
      });
    if (source) tx.update(doc('requests', source), { state: 'agendada' });
    rows.forEach((a, i) => {
      const after = {
        ...a,
        folio: number + i,
        visitNumber: old?.visitNumber || number + rows.findIndex((x) => x.visit === a.visit),
      };
      tx.set(refs[i], after);
      const detail = old
        ? ['date', 'time', 'specialist_id', 'status', 'procedure_id', 'client_id', 'notes', 'items']
            .filter((k) => JSON.stringify(old[k]) !== JSON.stringify(a[k]))
            .map(
              (k) =>
                ({
                  date: 'fecha',
                  time: 'hora',
                  specialist_id: 'especialista',
                  status: 'estado',
                  procedure_id: 'servicio',
                  client_id: 'cliente',
                  notes: 'notas',
                  items: 'servicios',
                })[k],
            )
            .join(', ')
        : '';
      audit(
        tx,
        (old
          ? 'Edición de ' + (detail || 'reserva') + ' · ' + old.date + ' ' + old.time + ' → '
          : 'Alta · ') +
          a.date +
          ' ' +
          a.time +
          ' · ' +
          statuses[a.status][0] +
          ' · ' +
          folio(after),
        refs[i].id,
      );
    });
  });
}
async function cancelVisit(id) {
  const a = byId('appointments', id);
  popup(
    'Cancelar ' + folio(a),
    field('Motivo obligatorio', 'reason') +
      (paid(a) ? '<small>El anticipo queda registrado hasta su devolución.</small>' : ''),
    async () => {
      const reason = val('reason').trim();
      check(reason, 'Indica el motivo.');
      await fbDb.runTransaction(async (tx) => {
        const r = doc('appointments', id);
        sameRevision(await tx.get(r), a);
        tx.update(r, { status: 'cancelada', reason, rev: (a.rev || 0) + 1, modifiedBy: currentUser.uid });
        tx.set(doc('versions', a.date), { n: firebase.firestore.FieldValue.increment(1) }, { merge: true });
        audit(tx, 'Cancelación · ' + folio(a), id);
      });
    },
    'Cancelar la cita',
  );
}
function availability() {
  if (!desk() || page !== 'calendar') return;
  const target = $id('availability'),
    day = selectedDateStr;
  const opened=new Set(Array.from(target.querySelectorAll('details[open]'),el=>el.dataset.id));
  const html = team()
    .filter((s) => val('filter-cal-specialist') === 'all' || val('filter-cal-specialist') === s.id)
    .map((s) => {
      const plan = dayPlan(s.id, day),
        step = Math.max(5, +appState.schedules.slotInterval || 30),
        times = [];
      if (plan?.open)
        for (let i = timeToMins(plan.start); i + step <= timeToMins(plan.end); i += step) {
          const a = { date: day, time: minsToTime(i), specialist_id: s.id, items: [{ duration: step }] };
          if (!blocked(a) && !appState.appointments.some((x) => clashes(a, x)))
            times.push(
              `<button data-person="${s.id}" data-hour="${a.time}" type="button" onclick="newAt(this)">${a.time}</button>`,
            );
        }
      return `<details class="free" data-id="${esc(s.id)}" ${opened.has(s.id)?'open':''}>
        <summary>${esc(s.name)} <small>${times.length ? times.length+' horarios' : 'Sin espacios'}</small></summary>
        <div>${times.join('')||'Sin disponibilidad para este día'}</div></details>`;
    }).join('');
  target.innerHTML=html?'<b>Horarios libres</b>'+html:'';
}
function newAt(el) {
  openAppointmentModal();
  setVal('apt-specialist', el.dataset.person);
  refreshAvailableTimes(el.dataset.hour);
}
function setupDrag() {
  document.addEventListener('dragstart', (e) => {
    const card = e.target.closest('article[draggable=true]');
    if (card) e.dataTransfer.setData('text/plain', card.dataset.booking);
  });
  const dropTarget = (e) =>
    e.target.closest('[data-hour],#week-strip-grid [onclick],#month-calendar-grid [onclick]');
  document.addEventListener('dragover', (e) => {
    if (dropTarget(e)) e.preventDefault();
  });
  document.addEventListener('drop', (e) => {
    const el = dropTarget(e);
    if (!el || !desk()) return;
    e.preventDefault();
    const a = byId('appointments', e.dataTransfer.getData('text/plain'));
    if (!a || a.status === 'finalizada' || !occupies(a)) return;
    openAppointmentModal(a.id);
    const date = el.getAttribute('onclick')?.match(/\d{4}-\d{2}-\d{2}/)?.[0] || selectedDateStr;
    setVal('apt-date', date);
    setVal('apt-specialist', el.dataset.person || a.specialist_id);
    refreshAvailableTimes(el.dataset.hour || a.time);
    showToast('Confirma el cambio al guardar.');
  });
}
function timerTick() {
  for (const el of document.querySelectorAll('[data-end]')) {
    const remaining = Math.ceil((Number(el.dataset.end) - Date.now()) / 60000);
    el.textContent = remaining > 0 ? 'Quedan ' + remaining + ' min' : 'Tiempo previsto cumplido';
  }
}
function appointmentSearch() {
  const term = val('global-q').trim();
  if (page === 'appointments') {
    setGlobalStatusFilter('all');
    setVal('search-apt-input', term);
    renderAllAppointmentsList();
  } else location.assign('citas.html?q=' + encodeURIComponent(term));
}

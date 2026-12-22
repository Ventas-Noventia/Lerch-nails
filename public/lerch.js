// ===== studio =====
const pref = {
  name: 'Lerch Nails',
  phone: '',
  address: '',
  footer: 'Gracias por tu visita',
  policy: '',
  lead: 5,
  minimum: 0,
  idle: 30,
  color: '#823d57',
  vapid: '',
  logo: '',
};
function studio() {
  bookingControls();
  setupDrag();
  setInterval(timerTick, 10000);
  if (page === 'catalog')
    $id('view-catalog').insertAdjacentHTML(
      'afterbegin',
      button('Ajustar duraciones en lote', 'batchTimes()'),
    );
  document.querySelectorAll('[data-tab=team]').forEach((el) => {
    const a = el.cloneNode(false);
    a.href = 'ajustes.html';
    a.dataset.tab = 'settings';
    a.innerHTML = '<i class="fas fa-gear"></i><span>Ajustes</span>';
    el.after(a);
  });
  document.documentElement.style.setProperty('--ln-primary', pref.color);
  if (/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(pref.logo))
    document.documentElement.style.setProperty('--logo', 'url(' + pref.logo + ')');
  document.title = pref.name + ' · ' + titles[page];
  document
    .querySelector('header')
    .insertAdjacentHTML(
      'afterend',
      `<div class="finder"><form onsubmit="event.preventDefault();appointmentSearch()"><input type="search" id="global-q" placeholder="Buscar cita, cliente, folio o servicio" aria-label="Buscar en citas"><button>Buscar</button></form>${pref.vapid ? button(localStorage.lerchDevice ? 'Silenciar avisos' : 'Activar avisos', 'togglePush()') : ''}</div>`,
    );
  if (page === 'appointments')
    setVal('search-apt-input', new URLSearchParams(location.search).get('q') || '');
  if (['home', 'cash'].includes(page) && desk())
    $id(page === 'home' ? 'period-date' : 'cash-day').parentElement.insertAdjacentHTML(
      'beforeend',
      button('Excel', 'excelReport().catch(syncError)'),
    );
  if (page === 'settings') settingsPage();
  if (page === 'team')
    $id('accounts').insertAdjacentHTML(
      'beforebegin',
      '<div class="tools">' +
        button('Crear cuenta', 'accountBox("create")') +
        button('Activar o suspender', 'accountBox("toggle")') +
        button('Restablecer contraseña', 'accountBox("reset")') +
        '</div><p class="small">Crear y suspender requieren las funciones de Firebase. Asigna el perfil con el UID después del alta.</p>',
    );
  if (page === 'home' && admin()) birthdayAlert().catch(syncError);
  if (pref.policy)
    $id('appointment-form')
      .querySelector('.modal-body')
      ?.insertAdjacentHTML('beforeend', '<p class="small">' + esc(pref.policy) + '</p>');
  let last = Date.now();
  const timeout = () => {
    if (!closing && Date.now() - last > pref.idle * 60000) handleLogout();
  };
  for (const event of ['keydown', 'pointerdown', 'pointermove', 'scroll', 'touchstart'])
    document.addEventListener(
      event,
      () => {
        timeout();
        last = Date.now();
      },
      { passive: true, capture: true },
    );
  document.addEventListener('visibilitychange', timeout);
  setInterval(timeout, 15000);
}
function settingsPage() {
  const common = (label, key, type = 'text', attr = '') => field(label, 's-' + key, type, pref[key], attr);
  $id('preferences').innerHTML =
    '<form id="studio-form">' +
    panel(
      'Identidad y comprobantes',
      '<div class="pair">' +
        common('Nombre', 'name', 'text', 'required') +
        common('Teléfono', 'phone', 'tel') +
        common('Dirección', 'address') +
        common('Pie de ticket', 'footer') +
        common('Color principal', 'color', 'color') +
        field('Cambiar logo', 's-logo', 'file', '', 'accept="image/*"') +
        '</div><label><input type="checkbox" id="s-default"> Usar logo original</label>',
    ) +
    panel(
      'Agenda y sesión',
      '<div class="pair">' +
        common('Política de cancelación', 'policy') +
        common('Anticipo mínimo inicial (MXN)', 'minimum', 'number', 'required min="0" step=".01"') +
        common('Avisar con anticipación (min)', 'lead', 'number', 'min="1" max="180" required') +
        common('Cerrar sesión por inactividad (min)', 'idle', 'number', 'min="5" max="720" required') +
        '</div>' +
        common('Clave pública VAPID para avisos web (opcional)', 'vapid') +
        '<a href="equipo.html#blocklist">Gestionar bloqueos en Equipo</a>',
    ) +
    '<button class="btn btn-ln-primary">Guardar ajustes</button></form>';
  $id('studio-form').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const data = { ...pref };
      for (const k of Object.keys(pref))
        if (k !== 'logo' && $id('s-' + k))
          data[k] = typeof pref[k] === 'number' ? Number(val('s-' + k)) : val('s-' + k).trim();
      if ($id('s-default').checked) data.logo = '';
      else if ($id('s-logo').files.length) data.logo = await compress($id('s-logo').files[0], true);
      const b = fbDb.batch();
      b.set(doc('settings', 'style'), data);
      audit(b, 'Ajustes del salón', 'style');
      await b.commit();
      location.reload();
    } catch (err) {
      syncError(err);
    }
  };
}
async function compress(file, logo = false) {
  const img = await createImageBitmap(file),
    canvas = document.createElement('canvas'),
    k = Math.min(1, (logo ? 550 : 1000) / Math.max(img.width, img.height));
  canvas.width = img.width * k;
  canvas.height = img.height * k;
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  const data = canvas.toDataURL(logo ? 'image/png' : 'image/jpeg', 0.78);
  check(data.length < 780000, 'Selecciona una imagen más pequeña.');
  return data;
}
function completed(c) {
  return [
    ...new Map(c.visits.filter((a) => a.status === 'finalizada').map((a) => [a.visit || a.id, a])).values(),
  ];
}
function inSegment(c) {
  const done = completed(c),
    last = done
      .map((a) => a.date)
      .sort()
      .at(-1);
  return (
    {
      Nuevos: done.length <= 1,
      Frecuentes: done.length >= 3,
      Inactivos: !!last && last < addDays(today(), -30),
      'Con ausencias': c.visits.some((a) => a.status === 'ausente'),
    }[val('group-filter')] ?? true
  );
}
async function loyalty(c) {
  const d = (await doc('files', c.id).get(sourceServer)).data() || {},
    n = completed(c).length,
    g = d.goal || 10;
  popup(
    'Tarjeta de visitas',
    '<div id="loyal" class="loyal"><h3>' +
      esc(c.name) +
      '</h3><p>' +
      n +
      ' visitas · ' +
      Math.max(0, Math.floor(n / g) - (d.used || 0)) +
      ' recompensas disponibles</p><progress max="' +
      g +
      '" value="' +
      (n % g) +
      '"></progress><p>Faltan ' +
      (g - (n % g)) +
      ' visitas para la próxima recompensa.</p></div>' +
      button('Imprimir / PDF', "printDoc($id('loyal').innerHTML)"),
  );
}
function pictures(c) {
  return col('files').where('clientId', '==', c.id).get(sourceServer);
}
async function gallery(c) {
  const rows = (await pictures(c)).docs.sort((a, b) => b.data().day.localeCompare(a.data().day));
  popup(
    'Trabajos de ' + c.name,
    field('Fecha', 'picture-day', 'date', today()) +
      field('Fotografía', 'picture', 'file', '', 'accept="image/*" required') +
      '<label><input type="checkbox" id="permission" required> El cliente autorizó guardar esta imagen</label><div class="pair">' +
      rows
        .map(
          (r, i) =>
            '<figure><img class="img-fluid rounded" src="' +
            esc(r.data().image) +
            '" alt="Trabajo"><figcaption>' +
            esc(r.data().day) +
            ' <button type="button" class="btn btn-sm" data-photo="' +
            i +
            '">Eliminar</button></figcaption></figure>',
        )
        .join('') +
      '</div>',
    async () => {
      check($id('permission').checked, 'Se requiere autorización.');
      await doc('files', 'photo_' + uid()).set({
        day: val('picture-day'),
        image: await compress($id('picture').files[0]),
        clientId: c.id,
        consent: true,
        at: stamp(),
      });
    },
    'Guardar fotografía',
  );
  document.querySelectorAll('[data-photo]').forEach(
    (btn) =>
      (btn.onclick = async () => {
        if (confirm('¿Eliminar esta foto?')) {
          await rows[btn.dataset.photo].ref.delete();
          btn.closest('figure').remove();
        }
      }),
  );
}
async function birthdayAlert() {
  const files = await col('files').where('birth', '>', '').get(sourceServer),
    names = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(today(), i);
    for (const x of files.docs)
      if (x.data().consent && x.data().birth.slice(5) === day.slice(5)) {
        const c = byId('clients', x.id);
        if (c) names.push(day.slice(5) + ' · ' + c.name);
      }
  }
  if (names.length)
    $id('summary').insertAdjacentHTML(
      'beforebegin',
      panel('Cumpleaños en los próximos 7 días', names.map(esc).join('<br>')),
    );
}
async function cloud(data) {
  const token = await currentUser.getIdToken();
  const res = await fetch('https://us-central1-' + firebaseConfig.projectId + '.cloudfunctions.net/studio', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ data }),
  }).catch(() => {
    throw Error('Comprueba la conexión y el despliegue de Functions.');
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error?.message || 'Revisa Functions.');
  return result.result;
}
function accountBox(action) {
  const toggle = action === 'toggle';
  popup(
    toggle ? 'Estado de cuenta' : action === 'reset' ? 'Enviar recuperación' : 'Crear cuenta',
    toggle
      ? field('UID', 'person') + dropdown('Acción', 'state', opts(['Suspender', 'Activar']))
      : field('Correo', 'person', 'email'),
    async () => {
      const value = val('person').trim();
      if (action === 'reset') return fbAuth.sendPasswordResetEmail(value);
      const r = await cloud({ action, value, disabled: toggle && val('state') === 'Suspender' });
      if (!toggle) {
        setVal('member-id', r.uid);
        try {
          await fbAuth.sendPasswordResetEmail(value);
        } catch {
          alert('Cuenta creada. Envía la recuperación manualmente.');
        }
        alert('Asigna el perfil al UID ' + r.uid);
      }
    },
  );
}
async function unlinkDevice() {
  await cloud({ action: 'unlink', value: localStorage.lerchDevice });
  delete localStorage.lerchDevice;
  await firebase.messaging().deleteToken();
}
async function togglePush() {
  try {
    if (localStorage.lerchDevice) await unlinkDevice();
    else {
      check(await firebase.messaging.isSupported(), 'Este navegador no admite avisos web.');
      check(
        (await Notification.requestPermission()) === 'granted',
        'Permite las notificaciones en tu navegador.',
      );
      const registration = await navigator.serviceWorker.ready;
      const value = await firebase
        .messaging()
        .getToken({ vapidKey: pref.vapid, serviceWorkerRegistration: registration });
      await cloud({ action: 'link', value });
      localStorage.lerchDevice = value;
    }
    location.reload();
  } catch (e) {
    syncError(e);
  }
}
function batchTimes() {
  const list = appState.procedures.filter((x) => !legacyService(x));
  popup(
    'Duración de los servicios',
    '<p>Minutos por servicio. Las citas ya registradas conservan su duración guardada.</p><div class="pair">' +
      list
        .map((x, i) => field(x.name, 'minutes-' + i, 'number', x.duration, 'min="1" max="720" required'))
        .join('') +
      '</div>',
    async () => {
      const b = fbDb.batch();
      let changed = 0;
      list.forEach((x, i) => {
        const duration = +val('minutes-' + i);
        if (duration !== Number(x.duration)) {
          changed++;
          b.update(doc('procedures', x.id), { duration });
        }
      });
      if (changed) {
        audit(b, 'Duración de ' + changed + ' servicios', 'procedures');
        await b.commit();
      }
    },
  );
}
async function changeProfile(id, data) {
  const b = fbDb.batch(),
    r = accessRef().doc(id);
  if (data) b.set(r, data);
  else b.delete(r);
  audit(b, data ? 'Asignación de perfil · ' + profileLabel(data.role) + ' ' + data.specialist_id : 'Acceso revocado', id);
  await b.commit();
}

;
// ===== agenda =====
function receptionOnly(s) {
  return [s.role,s.name,s.rol,s.specialty,s.id].some(value =>
    /\b(recepcion(?:istas?)?|reception(?:ists?)?|front desk)\b/.test(clean(value).replaceAll('_',' ')));
}
function profileLabel(role) {
  return role === 'recepcionista' ? 'Gestión de citas' : role;
}

function filterByStaff() {
  const select = $id('list-staff');
  const previous = select.value;
  select.replaceChildren(new Option('Todas las especialistas','all'));
  for (const s of appState.specialists) {
    if (legacyStaff(s) || s.active === false) continue;
    select.add(new Option(s.name,s.id));
  }
  if (Array.from(select.options).some(o=>o.value===previous)) select.value=previous;
  return select.value;
}

function extraDates() {
  return Array.from(document.querySelectorAll('#more-dates input'));
}
function addVisitDate() {
  if (extraDates().length>=5) return;
  const div=document.createElement('div');
  div.className='extra-day';
  div.innerHTML='<input class="form-control" type="date" aria-label="Fecha adicional" required><button type="button" class="btn btn-ln-soft">Quitar</button>';
  const input=div.querySelector('input');
  input.onchange=previewSeries;
  div.querySelector('button').onclick=()=>{
    div.remove();
    if (!extraDates().length && val('repeat')==='manual') setVal('repeat','0');
    previewSeries();
  };
  $id('more-dates').append(div);
  previewSeries();
  input.focus();
}
function suggestedVisits(date) {
  if (!date || editing || !(Number(val('repeat'))>0)) return [date];
  const n=Math.min(6,Math.max(2,Number(val('copies'))||2));
  return Array.from({length:n},(_,i)=>addDays(date,i*Number(val('repeat'))));
}
function visitDates(date) {
  if (!date || editing || val('repeat')==='0') return [date];
  return suggestedVisits(date).concat(extraDates().map(x=>x.value).filter(Boolean)).sort();
}
function previewSeries() {
  const mode=val('repeat'), active=!editing && mode!=='0', manual=mode==='manual';
  const base=val('apt-date');
  const count=$id('copies');
  count.disabled=!active||manual;
  count.closest('label').hidden=count.disabled;
  $id('series-editor').hidden=!active;
  if (!active) $id('more-dates').replaceChildren();
  const inputs=extraDates(), dates=visitDates(base);
  const automatic=suggestedVisits(base);
  const max=6-automatic.length;
  $id('add-day').disabled=inputs.length>=max;
  count.max=String(Math.max(2,6-inputs.length));
  const used=new Set(automatic);
  let issue='';
  for (const input of inputs) {
    input.min=base?addDays(base,1):'';
    const day=input.value;
    const message=!day?'Selecciona la fecha adicional.': day<=base?'Elige una fecha posterior a la primera cita.':
      used.has(day)?'Esa fecha ya está incluida.':'';
    input.setCustomValidity(message);
    if (message && !issue) issue=message;
    used.add(day);
  }
  if (dates.length>6) issue='El máximo es de seis visitas.';
  const info=$id('series-info');
  info.textContent=!active?'':issue || dates.length+' visitas a la misma hora · '+
    dates.map(d=>parseISO(d).toLocaleDateString('es-MX',{day:'numeric',month:'short'})).join(' · ')+
    '. El anticipo se aplica al primer tramo.';
  info.classList.toggle('text-danger',!!issue);
  refreshAvailableTimes(val('apt-time'));
}

;
// ===== reservas =====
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
  $id('apt-status').onchange = ()=>{reasonVisible();refreshAvailableTimes()};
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
        ? ['date', 'time', 'end_time', 'specialist_id', 'status', 'procedure_id', 'client_id', 'notes', 'items']
            .filter((k) => JSON.stringify(old[k]) !== JSON.stringify(a[k]))
            .map(
              (k) =>
                ({
                  date: 'fecha',
                  time: 'inicio',end_time:'fin',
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
      const times=freePeriods(s.id,day).map(([start,end])=>
        `<button data-person="${esc(s.id)}" data-hour="${minsToTime(start)}" type="button" onclick="newAt(this)">${minsToTime(start)} – ${minsToTime(end)}</button>`);
      return `<details class="free" data-id="${esc(s.id)}" ${opened.has(s.id)?'open':''}>
        <summary>${esc(s.name)} <small>${times.length ? times.length===1?'1 espacio':times.length+' espacios' : 'Sin espacios'}</small></summary>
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
    const start=el.dataset.hour||a.time;
    const end=timeToMins(start)+duration(a);
    setVal('apt-end',end<1440?minsToTime(end):'');
    refreshAvailableTimes(start);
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

;
// ===== cobros =====
// Las cantidades se guardan en centavos. La propina se asigna primero al efectivo.
function portions(m) {
  return m.method === 'Combinado'
    ? m.parts
    : methods.map((k) => (m.method === k ? m.amount + (m.tip || 0) : 0));
}
function perMethod(m, k, includeTip) {
  if (!['Anticipo', 'Cobro', 'Devolución'].includes(m.type)) return 0;
  const parts = portions(m).slice();
  if (!includeTip) {
    let tip = m.tip || 0;
    for (let i = 0; i < parts.length && tip > 0; i++) {
      let sub = Math.min(parts[i], tip);
      parts[i] -= sub;
      tip -= sub;
    }
  }
  return parts[methods.indexOf(k)];
}
function paymentDetail(m) {
  return (
    methods
      .map((k, i) => (portions(m)[i] ? k + ' ' + money(portions(m)[i]) : ''))
      .filter(Boolean)
      .join(' · ') || m.method
  );
}
function paymentBox() {
  return (
    dropdown('Método', 'method', opts([...methods, 'Combinado'])) +
    '<div class="pair" id="split-pay" hidden>' +
    amount('Tarjeta', 'by-card', 0) +
    amount('Transferencia', 'by-bank', 0) +
    '</div><div id="cash-part">' +
    field('Efectivo recibido · vacío para pago exacto', 'tender', 'number', '', 'min="0" step="0.01"') +
    '</div>'
  );
}
function amounts() {
  const total = cents(val('pay')) + cents(val('tip')),
    way = val('method'),
    mixed = way === 'Combinado';
  const card = mixed ? cents(val('by-card')) : way === 'Tarjeta' ? total : 0;
  const bank = mixed ? cents(val('by-bank')) : way === 'Transferencia' ? total : 0;
  const cash = total - card - bank;
  const received = cash && val('tender') ? cents(val('tender')) : cash;
  return { parts: [cash, card, bank], change: received - cash, received };
}
function showBill(a) {
  const { parts, change } = amounts(),
    mixed = val('method') === 'Combinado';
  $id('split-pay').hidden = !mixed;
  $id('cash-part').hidden = parts[0] <= 0;
  $id('bill').textContent =
    'Efectivo a cobrar ' +
    money(parts[0]) +
    ' · ' +
    (change < 0 ? 'Falta ' + money(-change) : 'Cambio ' + money(change)) +
    ' · Saldo posterior ' +
    money(due(a) - cents(val('pay')) - cents(val('discount')));
}
const denoms = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05];
function countNotes() {
  return (
    '<details><summary>Arqueo por denominación</summary><div class="pair">' +
    denoms
      .map((d, i) =>
        field(money(cents(d)), 'bill-' + i, 'number', '', 'min="0" step="1" oninput="countTotal()"'),
      )
      .join('') +
    '</div></details><p id="diff"></p>'
  );
}
function denominations() {
  return denoms.map((d, i) => [d, +val('bill-' + i)]);
}
function countTotal() {
  setVal('cash-value', sum(denominations(), (x) => cents(x[0]) * x[1]) / 100);
  showDifference();
}
function showDifference() {
  const diff = cents(val('cash-value')) - drawer().cash;
  $id('diff').textContent =
    diff === 0 ? 'Cuadra el efectivo' : diff > 0 ? 'Sobrante ' + money(diff) : 'Faltante ' + money(-diff);
}
function shifts() {
  const openings = appState.ledger
    .filter((m) => m.type === 'Apertura')
    .sort((a, b) => b.seq - a.seq || b.date.localeCompare(a.date));
  return panel(
    'Historial de turnos',
    openings
      .map((m) => {
        const close = appState.ledger.find((x) => x.shift === m.shift && x.type === 'Cierre');
        return row(
          esc(m.date + ' · Fondo ' + money(m.amount)) +
            '<br><small>' +
            esc(
              close
                ? 'Cierre ' +
                    close.date +
                    ' · Contado ' +
                    money(close.counted) +
                    ' · Diferencia ' +
                    money(close.counted - close.expected)
                : 'Abierto',
            ) +
            '</small>',
          button('Ver corte', "viewShift('" + m.id + "')"),
        );
      })
      .join(''),
  );
}
function viewShift(id) {
  const start = byId('ledger', id),
    ms = appState.ledger.filter((m) => m.shift === start.shift),
    close = ms.find((x) => x.type === 'Cierre');
  const detail =
    methods.map((k) => row(k, money(sum(ms, (m) => perMethod(m, k, true))))).join('') +
    (close
      ? row('Efectivo esperado', money(close.expected)) +
        row('Efectivo contado', money(close.counted)) +
        row('Diferencia', money(close.counted - close.expected)) +
        (close.notesCount || [])
          .filter((x) => x.count)
          .map((x) => row(money(cents(x.value)), esc(x.count) + ' piezas'))
          .join('')
      : '') +
    movesHtml(ms);
  popup(
    'Turno del ' + start.date,
    '<div id="cut-print">' +
      detail +
      '</div>' +
      button('Imprimir / PDF', "printDoc($id('cut-print').innerHTML)"),
  );
}
async function excelReport() {
  const [from, to] = page === 'home' ? range() : [val('cash-day'), val('cash-day')];
  const within = (x) => x.date >= from && x.date <= to;
  const cell = (v) => ({ type: typeof v === 'number' ? Number : String, value: v ?? '' });
  const sheet = (head, rows) => [
    head.map((h) => ({ ...cell(h), fontWeight: 'bold', backgroundColor: '#723A50', color: '#FFFFFF' })),
    ...rows.map((r) => r.map(cell)),
  ];
  const ms = appState.ledger.filter(within);
  const visits = sheet(
    ['Folio', 'Fecha', 'Inicio', 'Fin', 'Cliente', 'Especialista', 'Servicios', 'Estado', 'Pagado MXN', 'Saldo MXN'],
    appState.appointments
      .filter(within).sort(chronological)
      .map((a) => [
        folio(a),
        a.date,
        a.time, endOf(a),
        a.client_name,
        staff(a.specialist_id),
        description(a),
        statuses[a.status]?.[0] || '',
        paid(a) / 100,
        occupies(a) && due(a) != null ? due(a) / 100 : '',
      ]),
  );
  const ledger = sheet(
    [
      'Movimiento',
      'Fecha',
      'Concepto',
      'Método',
      'Importe MXN',
      'Propina MXN',
      ...methods,
      'Descuento',
      'Diferencia',
      'Turno',
      'Cita',
    ],
    ms.map((m) => [
      m.seq || m.id,
      m.date,
      m.type,
      m.method,
      m.amount / 100,
      (m.tip || 0) / 100,
      ...portions(m).map((n) => n / 100),
      (m.discount || 0) / 100,
      m.type === 'Cierre' ? (m.counted - m.expected) / 100 : '',
      m.shift,
      m.appointment || '',
    ]),
  );
  const report = sheet(
    ['Desde', 'Hasta', 'Ingresos netos', 'Gastos', 'Propinas', 'Diferencias'],
    [
      [
        from,
        to,
        sum(ms, revenue) / 100,
        -sum(ms, (m) => (m.type === 'Gasto' ? m.amount : 0)) / 100,
        sum(ms, (m) => m.tip || 0) / 100,
        sum(ms, (m) => (m.type === 'Cierre' ? m.counted - m.expected : 0)) / 100,
      ],
    ],
  );
  const sheets = [report, ledger, visits];
  await window.writeExcel(sheets, {
    sheets: ['Resumen', 'Movimientos', 'Citas'],
    columns: sheets.map((s) => s[0].map(() => ({ width: 22 }))),
    fileName: 'Lerch-' + from + '-' + to + '.xlsx',
  });
}
function savePDF() {
  printDoc('<h3>Corte · ' + range().join(' a ') + '</h3>' + $id('summary').innerHTML);
}
function ticketHeader() {
  return `<div class="ticket-head"><span class="ln-logo"></span><h2>${esc(pref.name)}</h2><p>${esc(pref.address)} · ${esc(pref.phone)}</p></div>`;
}

;
// ===== horario =====
// Rangos manuales del mismo día. Las citas antiguas conservan la duración del catálogo.
const chronological = (a,b) => a.date.localeCompare(b.date) || timeToMins(a.time)-timeToMins(b.time);
const endOf = a => a.end_time || minsToTime(timeToMins(a.time)+duration(a));
const validClock = t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
function serviceGroups(base) {
  const groups=[];
  base.items.forEach((item,index)=>{
    const specialist_id=(index && !editing && $id('who-'+item.id)?.value)||base.specialist_id;
    if(groups.at(-1)?.specialist_id===specialist_id) groups.at(-1).items.push(item);
    else groups.push({specialist_id,procedure_id:item.id,items:[item]});
  });
  return groups;
}
function segments(base) {
  const groups=serviceGroups(base);
  const times=[base.time,...groups.slice(1).map(g=>$id('change-'+g.procedure_id)?.value),base.end_time];
  check(times.every(validClock),'Indica el inicio, el fin y los cambios de especialista.');
  check(times.every((t,i)=>!i||t>times[i-1]),'Las horas deben avanzar dentro del mismo día.');
  return groups.map((g,i)=>({...base,...g,time:times[i],end_time:times[i+1]}));
}
function refreshAvailableTimes(preferred) {
  if(preferred) setVal('apt-time',preferred);
  const base={date:val('apt-date'),time:val('apt-time'),end_time:val('apt-end'),
    specialist_id:val('apt-specialist'),items:selectedItems()};
  const panel=$id('changes'), feedback=$id('availability-feedback');
  const groups=serviceGroups(base).slice(1);
  const key=JSON.stringify(groups.map(g=>[g.specialist_id,g.procedure_id]));
  if(panel.dataset.key!==key){
    const prev=Object.fromEntries([...panel.querySelectorAll('input')].map(el=>[el.id,el.value]));
    panel.innerHTML=groups.map(g=>{
      const id='change-'+g.procedure_id;
      return field('Inicio con '+staff(g.specialist_id)+' · '+g.items[0].name,id,'time',prev[id]||'','required step="60" oninput="refreshAvailableTimes()"');
    }).join('');
    panel.dataset.key=key;
  }
  feedback.className='small mb-3 text-muted';
  if(!base.time || !base.end_time || !base.date){
    feedback.textContent='Escribe ambas horas del mismo día. Puedes elegir cualquier minuto.';
    return;
  }
  try {
    const rows=segments(base);
    if(occupies({status:val('apt-status')})){
      for(const date of visitDates(base.date)) for(const row of rows){
        const a={...row,date};
        check(!blocked(a),'Hay un bloqueo el '+date+' para '+staff(a.specialist_id)+'.');
        check(!appState.appointments.some(b=>b.id!==editing?.id&&clashes(a,b)),
          'Ya existe otra cita en ese horario el '+date+' con '+staff(a.specialist_id)+'.');
      }
    }
    feedback.textContent=duration(base)+' min · '+rows.map(r=>staff(r.specialist_id)+' '+slots(r)).join(' · ');
  }catch(err){
    feedback.className='small mb-3 text-danger';
    feedback.textContent=err.message;
  }
}
// Mostrar huecos continuos en lugar de generar una opción por minuto.
function freePeriods(id,day) {
  const busy=appState.appointments.filter(a=>a.specialist_id===id && a.date===day && occupies(a))
    .map(a=>[timeToMins(a.time),timeToMins(a.time)+duration(a)]);
  for(const b of appState.blocks)
    if((b.staff==='all'||b.staff===id)&&b.date<=day&&day<=b.until)
      busy.push([timeToMins(b.start),timeToMins(b.end)]);
  let cursor=0;
  const periods=[];
  for(const [start,end] of busy.sort((a,b)=>a[0]-b[0])){
    if(start>cursor) periods.push([cursor,start]);
    cursor=Math.max(cursor,end);
  }
  if(cursor<1439) periods.push([cursor,1439]);
  return periods;
}

;
// ===== aplicacion =====
// js/core/utilidades.js
// ==================== UTILIDADES DE FECHA Y FORMATO ====================
function getTodayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseISO(str) {
  const [y, m, d] = str.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function timeToMins(t) {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

function minsToTime(m) {
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function uid() {
  return 'ln_' + Math.random().toString(36).substring(2, 11) + Date.now().toString(36);
}

function showToast(msg) {
  document.getElementById('toast-body-text').textContent = msg;
  const toastEl = document.getElementById('liveToast');
  bootstrap.Toast.getOrCreateInstance(toastEl).show();
}

function escapeHtml(value) {
  const el = document.createElement('span');
  el.textContent = String(value ?? '');
  return el.innerHTML.replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}

// js/core/estado.js
// Estado global
let fbAuth = null;
let fbDb = null;
let isFirebaseReady = false;
let currentUser = null;
let selectedDateStr = getTodayISO();
let monthCalendarOpen = false;
let globalStatusFilter = 'all';
let unsubscribeSnapshots = [];
let alertedAppointmentIds = new Set(); // Evita repetir el sonido cada 15s para la misma cita

let appState = {
  departments: [],
  procedures: [],
  specialists: [],
  blocks: [],
  clients: [],
  members: [],
  appointments: [],
};

const DAY_NAMES = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MONTH_NAMES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

const emptyState = JSON.stringify(appState);

// js/services/firebase.js
const OWNER = 'oWxTsfl9e3aRUkR7dLNceMiihVX2';
const $id = (id) => document.getElementById(id);
let profile = null;
const admin = () => profile?.role === 'admin';
const desk = () => admin() || profile?.role === 'recepcionista';
function userRoot() {
  return fbDb.collection('lerch_nails').doc(OWNER);
}
function accessRef() {
  return fbDb.collection('lerch_access');
}
function connect() {
  firebase.initializeApp(firebaseConfig);
  fbAuth = firebase.auth();
  fbDb = firebase.firestore();
  isFirebaseReady = true;
}

// js/services/auth.js
// js/services/catalogo-inicial.js
// Solo se ejecuta una vez por salón. Los registros anteriores se conservan.
async function installCatalog() {
  const root = userRoot();
  const marker = root.collection('settings').doc('catalogo_v2');
  if ((await marker.get({ source: 'server' })).exists) return;
  const groups = [
    [
      'dep_unas',
      'Uñas y manos',
      [
        'Aplicación de uñas',
        'Retoque de uñas',
        'Manicura',
        'Manicura Spa',
        'Aplicación gel',
        'Aplicación de Rubber',
        'Retiro de uñas',
        'Retiro de gel',
      ],
    ],
    ['dep_spa', 'Pies', ['Pedicura', 'Gel en Pies', 'Pedicura completo']],
    [
      'dep_mirada',
      'Pestañas y cejas',
      [
        'Aplicación de pestañas',
        'Retoque de pestañas',
        'Retiro de pestañas',
        'Lash lifting',
        'Laminado de cejas',
      ],
    ],
    ['dep_cabello', 'Cabello', ['Keratina tratamiento capilar', 'Despunte de cabello']],
  ];
  const rows = [];
  for (const [department_id, name, names] of groups) {
    rows.push(['departments', department_id, { name, color: '#a45166', icon: 'fa-spa' }]);
    names.forEach((name, i) =>
      rows.push([
        'procedures',
        department_id + '_' + i,
        { department_id, name, duration: 60, price: 0, pending: true },
      ]),
    );
  }
  rows.push(['departments', 'dep_general', { name: 'Salón', color: '#9b4863', icon: 'fa-spa' }]);
  ['Areli Gonzales', 'Sinaí Martinez', 'Nadia Segundo'].forEach((name, i) =>
    rows.push([
      'specialists',
      'ln_staff_' + i,
      {
        name,
        active: true,
        role: 'Especialista',
        department_id: 'dep_general',
        color: ['#9b4863', '#356a70', '#725495'][i],
      },
    ]),
  );
  await fbDb.runTransaction(async (tx) => {
    if ((await tx.get(marker)).exists) return;
    const refs = rows.map(([group, id]) => root.collection(group).doc(id));
    const old = await Promise.all(refs.map((ref) => tx.get(ref)));
    old.forEach((d, i) => {
      if (!d.exists) tx.set(refs[i], rows[i][2]);
    });
    tx.set(marker, { version: 2 });
  });
}

// js/features/clientes.js
const clean = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
const digits = (p) =>
  String(p || '')
    .replace(/\D/g, '')
    .replace(/^52(?=\d{10}$)/, '');
const identity = (n, p) => clean(n) + '|' + digits(p);
let selectedClient = '',
  directoryId = '';
function directory() {
  const rows = appState.clients.map((c) => ({ ...c, saved: true, visits: [] }));
  const byId = new Map(rows.map((c) => [c.id, c]));
  const byKey = new Map(rows.map((c) => [identity(c.name, c.phone), c]));
  for (const a of appState.appointments) {
    const key = identity(a.client_name, a.client_phone);
    let c = byId.get(a.client_id) || byKey.get(key);
    if (!c) {
      c = { id: 'old_' + a.id, name: a.client_name, phone: a.client_phone, visits: [] };
      rows.push(c);
      byKey.set(key, c);
    }
    c.visits.push(a);
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
function matchesClient(c, q) {
  return clean(c.name).includes(clean(q)) || (digits(q) && digits(c.phone).includes(digits(q)));
}
function suggestClients() {
  if (selectedClient) $id('apt-client-phone').value = '';
  selectedClient = '';
  const q = $id('apt-client-name').value.trim();
  const list = $id('matches');
  const choices = q
    ? directory()
        .filter((c) => matchesClient(c, q))
        .slice(0, 6)
    : [];
  list.innerHTML = choices.length
    ? '<small class="text-muted">¿Es alguna de estas personas? Selecciona para completar el teléfono.</small>'
    : '';
  for (const c of choices) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'list-group-item list-group-item-action';
    button.textContent = c.name + ' · ' + c.phone;
    button.onclick = () => chooseClient(c);
    list.append(button);
  }
}
function chooseClient(c) {
  selectedClient = c.saved ? c.id : '';
  $id('apt-client-name').value = c.name;
  $id('apt-client-phone').value = c.phone;
  $id('matches').replaceChildren();
}
function validateClient(name, phone) {
  if (!name.trim() || !/^\d{7,15}$/.test(digits(phone)))
    throw Error('Revisa el nombre y el número telefónico (7 a 15 dígitos).');
}

function renderClients() {
  if (!desk()) return;
  const rows = directory().filter((c) => matchesClient(c, $id('client-search').value));
  rows.splice(0, rows.length, ...rows.filter(inSegment));
  const c = rows.find((x) => x.id === directoryId) || rows[0];
  const list = $id('client-list');
  list.replaceChildren();
  $id('client-count').textContent = rows.length + ' personas';
  for (const r of rows) {
    const b = document.createElement('button');
    b.className = 'person ' + (r === c ? 'chosen' : '');
    b.innerHTML =
      '<strong>' +
      escapeHtml(r.name) +
      '</strong><small>' +
      escapeHtml(r.phone) +
      ' · ' +
      r.visits.length +
      (r.visits.length === 1 ? ' cita' : ' citas') +
      '</small>';
    b.onclick = () => {
      directoryId = r.id;
      renderClients();
    };
    list.append(b);
  }
  const panel = $id('history');
  panel.innerHTML =
    '<p class="text-muted">Sin coincidencias. Puedes agregar un cliente con el botón superior.</p>';
  if (!c) return;
  const visits = c.visits.sort((a, b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time));
  panel.innerHTML =
    '<h4 class="brand-serif">' +
    escapeHtml(c.name) +
    '</h4><p>' +
    escapeHtml(c.phone) +
    '</p><div class="d-flex gap-2 flex-wrap mb-4" id="person-actions"></div><h6>Historial de citas</h6>' +
    (visits.map((a) => buildAppointmentCardHtml(a, true)).join('') ||
      '<p class="text-muted">Aún no hay citas.</p>');
  function action(label, fn) {
    const button = document.createElement('button');
    button.className = 'btn btn-sm btn-ln-soft';
    button.textContent = label;
    button.onclick = fn;
    $id('person-actions').append(button);
  }
  $id('person-actions').insertAdjacentHTML('beforebegin', clientSummary(c));
  if (admin() && c.saved) {
    action('Galería', () => gallery(c));
    action('Tarjeta de visitas', () => loyalty(c));
  }
  if (admin() && c.saved) action('Expediente', () => dossier(c));
  action('Agendar cita', () => {
    openAppointmentModal();
    chooseClient(c);
  });
  if (admin() || !c.saved) action(c.saved ? 'Editar datos' : 'Guardar cliente', () => editClient(c));
  if (admin() && c.saved && !visits.length)
    action('Eliminar', () =>
      openConfirmDelete('Eliminar cliente y expediente', c.name, async () => {
        const batch = fbDb.batch();
        batch.delete(doc('clients', c.id));
        batch.delete(doc('files', c.id));
        (await pictures(c)).docs.forEach((x) => batch.delete(x.ref));
        await batch.commit();
      }),
    );
}
function editClient(c = null) {
  $id('person-name').value = c?.name || '';
  $id('person-phone').value = c?.phone || '';
  $id('person-form').onsubmit = async (e) => {
    e.preventDefault();
    const name = $id('person-name').value.trim(),
      phone = $id('person-phone').value.trim();
    validateClient(name, phone);
    if (directory().some((r) => r.id !== c?.id && identity(r.name, r.phone) === identity(name, phone)))
      return showToast('Ya existe en el directorio. Selecciona su ficha.');
    const id = c?.saved ? c.id : uid();
    const batch = fbDb.batch();
    batch.set(userRoot().collection('clients').doc(id), { name, phone, created: c?.created || today() });
    if (admin())
      for (const a of c?.visits || []) {
        if (!a.client_id) batch.update(userRoot().collection('appointments').doc(a.id), { client_id: id });
      }
    directoryId = id;
    await batch.commit();
    bootstrap.Modal.getInstance($id('person-modal')).hide();
    showToast('Cliente guardado');
  };
  bootstrap.Modal.getOrCreateInstance($id('person-modal')).show();
}

// js/features/accesos.js
function renderAccess() {
  if (!admin()) return;
  const select = $id('staff-link'),
    prev = select.value;
  select.replaceChildren(new Option('Selecciona una especialista', ''));
  appState.specialists
    .filter((s) => s.active && !legacyStaff(s))
    .forEach((s) => select.add(new Option(s.name, s.id)));
  select.value = prev;
  const wrap = $id('accounts');
  wrap.replaceChildren();
  for (const m of [{ id: OWNER, role: 'admin' }, ...appState.members]) {
    const row = document.createElement('div');
    row.className = 'py-3 border-bottom text-break';
    const name = appState.specialists.find((s) => s.id === m.specialist_id)?.name;
    row.innerHTML =
      '<strong>' +
      escapeHtml(name || 'Cuenta') +
      '</strong> · ' +
      escapeHtml(profileLabel(m.role)) +
      '<small class="d-block text-muted">' +
      escapeHtml(m.id) +
      '</small>';
    if (m.id !== OWNER && m.id !== currentUser.uid) {
      const b = document.createElement('button');
      b.className = 'btn btn-link text-danger btn-sm';
      b.textContent = 'Revocar acceso';
      b.onclick = () => openConfirmDelete('¿Revocar acceso?', m.id, () => changeProfile(m.id, null));
      row.append(b);
    }
    wrap.append(row);
  }
}
function roleChanged() {
  const link = $id('staff-link');
  link.hidden = link.disabled = $id('member-role').value !== 'especialista';
  link.required = !link.disabled;
}
async function assignRole(event) {
  event.preventDefault();
  const id = $id('member-id').value.trim();
  if (!admin() || id === OWNER || id === currentUser.uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(id))
    return showToast('Verifica el UID de otra cuenta.');
  const role = $id('member-role').value;
  const specialist_id = role === 'especialista' ? $id('staff-link').value : '';
  if (
    !confirm(
      '¿Asignar ' +
        profileLabel(role) +
        ' ' +
        ($id('staff-link').disabled ? '' : $id('staff-link').selectedOptions[0].text) +
        ' al UID ' +
        id +
        '?',
    )
  )
    return;
  await changeProfile(id, { role, specialist_id });
  event.target.reset();
  roleChanged();
  showToast('Perfil asignado');
}
const legacyStaff = (s) => s.id === 'spec_1' && s.name === 'Lerch';
const legacyService = (p) =>
  (p.id === 'proc_1' && p.name === 'Gelish Manos') || (p.id === 'proc_2' && p.name === 'Set Uñas Acrílicas');

// js/services/firestore.js
function setSyncStatus(message, ready) {
  const badge = $id('sidebar-conn-badge');
  badge.textContent = message;
  badge.className =
    'badge rounded-pill ' +
    (ready ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-warning-emphasis');
  $id('mobile-conn-label').textContent = message;
}
function syncError(error) {
  console.error(error);
  showToast('No se completó la operación. ' + (error?.code || error?.message || 'Revisa tu conexión.'));
}
async function setupFirestoreListeners() {
  const root = userRoot();
  const sources = {
    procedures: root.collection('procedures'),
    appointments: root.collection('appointments'),
  };
  if (desk()) {
    sources.blocks = col('blocks');
    if (['cash', 'home', 'clients', 'calendar', 'appointments'].includes(page))
      sources.ledger = col('ledger');
    if (page === 'cash') sources.registers = col('registers');
    if (page === 'appointments') sources.requests = col('requests');
    if (admin() && page === 'home') sources.audit = col('audit');
    for (const key of ['specialists', 'departments', 'clients']) sources[key] = root.collection(key);

    if (admin() && page === 'team') sources.members = accessRef();
  } else {
    sources.appointments = sources.appointments.where('specialist_id', '==', profile.specialist_id);
    sources.specialists = root.collection('specialists').doc(profile.specialist_id);
  }
  const ready = new Set();
  await Promise.all(
    Object.entries(sources).map(
      ([key, ref]) =>
        new Promise((resolve, reject) => {
          let loaded = false;
          const stop = ref.onSnapshot(
            { includeMetadataChanges: true },
            (snapshot) => {
              try {
                const confirmed = !snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites;
                if (confirmed) ready.add(key);
                else ready.delete(key);
                const full = ready.size === Object.keys(sources).length;
                setSyncStatus(full ? 'Sincronizado' : 'Sincronización pendiente', full);
                if (!loaded && !confirmed) return;
                {
                  const docs = snapshot.docs || (snapshot.exists ? [snapshot] : []);
                  const records=docs.map(d=>({...d.data(),id:d.id}));
                  appState[key] = key==='specialists'?records.filter(x=>!receptionOnly(x)):
                    records;
                }
                loaded = true;
                resolve();
                if (mounted) {
                  refreshEntireUI();
                  if (['appointments','blocks'].includes(key) && $id('appointmentModal')?.classList.contains('show'))
                    refreshAvailableTimes(val('apt-time'));
                }
              } catch (e) {
                if (loaded) syncError(e);
                else reject(e);
              }
            },
            (err) => {
              const problem = Error(
                'No se pudo leer ' +
                  key +
                  ' (' +
                  err.code +
                  '). ' +
                  (err.code === 'permission-denied'
                    ? 'Revisa las reglas publicadas de Firestore y el UID propietario.'
                    : 'Comprueba tu conexión.'),
              );
              if (!loaded) return reject(problem);
              if (err.code === 'permission-denied') return fail(problem, 'Acceso a ' + key);
              setSyncStatus('Sin conexión', false);
              syncError(err);
            },
          );
          unsubscribeSnapshots.push(stop);
        }),
    ),
  );
}

// js/ui/navegacion.js
// js/features/calendario.js
// ==================== CALENDARIO (SEMANA + MES + AGENDA DEL DÍA) ====================
function populateFilterSelects() {
  const sel = document.getElementById('filter-cal-specialist');
  const prev = sel.value;
  sel.innerHTML =
    `<option value="all">Todas las especialistas</option>` +
    appState.specialists.map((s) => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
  if ([...sel.options].some((o) => o.value === prev)) sel.value = prev;
}

function selectCalendarDate(dateStr) {
  selectedDateStr = dateStr;
  renderWeekStrip();
  renderMonthCalendar();
  renderDayAgenda();
}

function goToToday() {
  selectCalendarDate(getTodayISO());
}

function shiftSelectedDate(days) {
  const d = parseISO(selectedDateStr);
  d.setDate(d.getDate() + days);
  selectCalendarDate(
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  );
}

function toggleMonthCalendar() {
  monthCalendarOpen = !monthCalendarOpen;
  document.getElementById('month-calendar-collapse').classList.toggle('d-none', !monthCalendarOpen);
}

function renderWeekStrip() {
  const sel = parseISO(selectedDateStr);
  const todayStr = getTodayISO();
  document.getElementById('calendar-month-title').textContent =
    `${MONTH_NAMES[sel.getMonth()]} ${sel.getFullYear()}`;
  document.getElementById('selected-day-label').textContent =
    `${DAY_NAMES[sel.getDay()]}, ${sel.getDate()} de ${MONTH_NAMES[sel.getMonth()]}`;

  const dow = sel.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(sel);
  monday.setDate(sel.getDate() + diff);

  let html = '';
  for (let i = 0; i < 7; i++) {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
    const hasApts = appState.appointments.some((a) => a.date === iso);

    html += `
      <div class="col">
        <div onclick="selectCalendarDate('${iso}')" class="day-pill ${iso === selectedDateStr ? 'active' : ''} ${iso === todayStr ? 'today' : ''}">
          <div style="font-size: 0.68rem; opacity: 0.8;" class="fw-bold text-uppercase">${DAY_SHORT[cur.getDay()]}</div>
          <div class="fw-extrabold fs-6 mt-1">${cur.getDate()}</div>
          <div class="dot-indicator" style="background: ${hasApts ? (iso === selectedDateStr ? '#fff' : 'var(--ln-primary)') : 'transparent'};"></div>
        </div>
      </div>
    `;
  }
  document.getElementById('week-strip-grid').innerHTML = html;
}

function renderMonthCalendar() {
  const sel = parseISO(selectedDateStr);
  const year = sel.getFullYear();
  const month = sel.getMonth();
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const offset = first.getDay() === 0 ? 6 : first.getDay() - 1;

  let html = '';
  for (let i = 0; i < offset; i++) html += `<div class="col"></div>`;
  for (let d = 1; d <= last.getDate(); d++) {
    const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const count = appState.appointments.filter((a) => a.date === iso).length;
    html += `
      <div class="col">
        <button type="button" onclick="selectCalendarDate('${iso}')" class="btn btn-sm w-100 rounded-3 py-1 ${iso === selectedDateStr ? 'btn-ln-primary' : 'btn-light'}">
          <div class="fw-bold" style="font-size: 0.78rem;">${d}</div>
          ${count ? `<span class="badge rounded-pill ${iso === selectedDateStr ? 'bg-white text-dark' : 'bg-danger-subtle text-danger'}" style="font-size: 0.6rem;">${count}</span>` : ''}
        </button>
      </div>
    `;
  }
  document.getElementById('month-calendar-grid').innerHTML = html;
}

function renderDayAgenda() {
  availability();
  const specFilter = document.getElementById('filter-cal-specialist').value;
  const statusFilter = document.getElementById('filter-cal-status').value;

  const dayList = appState.appointments
    .filter((a) => {
      if (a.date !== selectedDateStr) return false;
      if (specFilter !== 'all' && a.specialist_id !== specFilter) return false;
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      return true;
    })
    .sort((a, b) => timeToMins(a.time) - timeToMins(b.time));

  $id('kpi-total-today').textContent = dayList.length;
  $id('kpi-deposits-today').textContent = desk() ? money(sum(dayList, paid)) : '—';
  const outstanding = dayList.filter((a) => occupies(a) && a.status !== 'finalizada');
  $id('kpi-balance-today').textContent = !desk()
    ? '—'
    : outstanding.some((a) => due(a) == null)
      ? 'Pendiente'
      : money(sum(outstanding, due));
  $id('selected-day-badge').textContent = dayList.length + ' citas';

  const container = document.getElementById('day-appointments-container');
  if (dayList.length === 0 && !(columns && desk())) {
    container.innerHTML = `
      <div class="ln-card p-5 text-center">
        <i class="fas fa-calendar-day fs-1 mb-3 opacity-25" style="color: var(--ln-primary);"></i>
        <h6 class="fw-bold">Sin citas agendadas para este día</h6>
        <p class="small text-muted mb-3">${desk() ? 'Toca el botón para reservar un espacio en Lerch Nails.' : 'Aquí aparecerán tus próximas reservas.'}</p>
        <button type="button" onclick="openAppointmentModal()" class="btn btn-ln-primary btn-sm px-4 py-2">
          <i class="fas fa-plus me-1"></i> Agendar Cita
        </button>
      </div>
    `;
    return;
  }

  paintDay(dayList, container);
}

// js/features/listado.js

// ==================== TODAS LAS CITAS (LISTADO GLOBAL) ====================
function setGlobalStatusFilter(status) {
  globalStatusFilter = status;
  document.querySelectorAll('.status-filter-btn').forEach((btn) => {
    const active = btn.getAttribute('data-status') === status;
    btn.className = active
      ? 'btn btn-sm btn-ln-primary status-filter-btn'
      : 'btn btn-sm btn-ln-soft status-filter-btn';
  });
  renderAllAppointmentsList();
}

function renderAllAppointmentsList() {
  const person=filterByStaff();
  const q = (document.getElementById('search-apt-input')?.value || '').toLowerCase();
  const filtered = appState.appointments
    .filter((a) => {
      if (person!=='all' && a.specialist_id!==person) return false;
      if (globalStatusFilter !== 'all' && a.status !== globalStatusFilter) return false;
      if (q) {
        const procName = description(a).toLowerCase();
        return (
          a.client_name.toLowerCase().includes(q) ||
          (a.client_phone || '').toLowerCase().includes(q) ||
          clean(
            [folio(a), a.visitNumber, a.date, staff(a.specialist_id), a.notes, a.client_name, procName].join(
              ' ',
            ),
          ).includes(clean(q)) ||
          procName.includes(q)
        );
      }
      return true;
    })
    .sort(chronological);

  $id('list-count').textContent=filtered.length+(filtered.length===1?' cita':' citas');
  const container = document.getElementById('all-appointments-list');
  container.innerHTML = filtered.length
    ? filtered.map((a) => buildAppointmentCardHtml(a, true)).join('')
    : `<div class="text-center py-4 text-muted small">No se encontraron citas con ese criterio.</div>`;
}

// js/features/citas.js
// ==================== CRUD DE CITAS Y VALIDACIÓN DE HORARIO ====================
function openAppointmentModal(editId = null) {
  if (!desk()) return;
  const original = appState.appointments.find((a) => a.id === editId);
  editing = original || null;
  setVal('apt-time',original?.time||'');
  setVal('apt-end',original?endOf(original):'');
  $id('changes').replaceChildren();
  delete $id('changes').dataset.key;
  $id('more-dates').replaceChildren();
  setVal('repeat', 0);
  setVal('copies', 2);
  $id('pattern').hidden = !!editing;
  $id('assignments').innerHTML = '';
  setVal('reason-cancel', original?.reason || '');
  requestId = '';
  $id('apt-deposit').disabled = !!original;
  $id('deposit-method').hidden = !!original;
  $id('addons').innerHTML = appState.procedures
    .filter((p) => !legacyService(p) || original?.items?.some((x) => x.id === p.id))
    .map(
      (p) =>
        '<label><input type="checkbox" value="' +
        esc(p.id) +
        '" ' +
        (original?.items?.slice(1).some((x) => x.id === p.id) ? 'checked' : '') +
        '> ' +
        esc(p.name) +
        ' · ' +
        p.duration +
        ' min</label>',
    )
    .join('');
  $id('addons').parentElement.open = (original?.items?.length || 0) > 1;
  selectedClient = original?.client_id || '';
  $id('matches').replaceChildren();
  const procSel = document.getElementById('apt-procedure');
  const specSel = document.getElementById('apt-specialist');

  procSel.innerHTML = appState.procedures
    .filter((p) => !legacyService(p) || original?.procedure_id === p.id)
    .map((p) => {
      const dept = appState.departments.find((d) => d.id === p.department_id);
      return `<option value="${p.id}" data-price="${p.price}" data-duration="${p.duration}">
      ${escapeHtml(p.name)} — ${p.pending ? 'Precio pendiente' : '$' + p.price} (${p.duration} min) ${dept ? '[' + escapeHtml(dept.name) + ']' : ''}
    </option>`;
    })
    .join('');

  specSel.innerHTML = appState.specialists
    .filter((s) => (s.active !== false && !legacyStaff(s)) || original?.specialist_id === s.id)
    .map((s) => `<option value="${s.id}">${escapeHtml(s.name)} (${escapeHtml(s.role)})</option>`)
    .join('');

  if (editId) {
    const apt = appState.appointments.find((a) => a.id === editId);
    if (!apt) return;
    document.getElementById('appointmentModalTitle').innerHTML =
      `<i class="fas fa-pen-to-square me-2" style="color: var(--ln-primary);"></i>Editar Cita`;
    document.getElementById('apt-id').value = apt.id;
    procSel.value = apt.procedure_id;
    specSel.value = apt.specialist_id;
    document.getElementById('apt-date').value = apt.date;
    document.getElementById('apt-client-name').value = apt.client_name;
    document.getElementById('apt-client-phone').value = apt.client_phone;
    document.getElementById('apt-deposit').value = paid(apt) / 100;
    document.getElementById('apt-status').value = apt.status;
    document.getElementById('apt-notes').value = apt.notes || '';
    const savedClient = appState.clients.find((c) => c.id === apt.client_id);
    if (savedClient) chooseClient({ ...savedClient, saved: true });
    assignments();
    refreshAvailableTimes(apt.time);
  } else {
    document.getElementById('appointmentModalTitle').innerHTML =
      `<i class="fas fa-calendar-plus me-2" style="color: var(--ln-primary);"></i>Agendar Nueva Cita`;
    document.getElementById('apt-id').value = '';
    document.getElementById('apt-date').value = selectedDateStr;
    document.getElementById('apt-client-name').value = '';
    document.getElementById('apt-client-phone').value = '';
    document.getElementById('apt-deposit').value = '';
    document.getElementById('apt-status').value = 'reservada';
    document.getElementById('apt-notes').value = '';
    assignments();
    refreshAvailableTimes();
  }

  document
    .querySelectorAll('#addons input')
    .forEach((x) => (x.parentElement.hidden = x.value === procSel.value));
  updateDepositSummary();
  reasonVisible();
  previewSeries();
  bootstrap.Modal.getOrCreateInstance(document.getElementById('appointmentModal')).show();
}

async function saveAppointment(e) {
  e.preventDefault();
  const timeVal = document.getElementById('apt-time').value;
  if (!timeVal) return showToast('Selecciona un horario válido disponible');

  const id = document.getElementById('apt-id').value || uid();
  const isEdit = Boolean(document.getElementById('apt-id').value);

  const data = {
    procedure_id: document.getElementById('apt-procedure').value,
    specialist_id: document.getElementById('apt-specialist').value,
    date: document.getElementById('apt-date').value,
    time: timeVal,
    end_time: val('apt-end'),
    client_name: document.getElementById('apt-client-name').value.trim(),
    client_phone: document.getElementById('apt-client-phone').value.trim(),
    deposit: Number(document.getElementById('apt-deposit').value || 0),
    status: document.getElementById('apt-status').value,
    notes: document.getElementById('apt-notes').value.trim(),
  };

  if (!desk()) return;
  const submit = e.target.querySelector('[type=submit]');
  submit.disabled = true;
  try {
    await writeBooking(id, data);
  } catch(error) {
    const feedback=$id('availability-feedback');
    feedback.className='small text-danger mb-3';
    feedback.textContent=error.message;
    feedback.scrollIntoView({block:'center'});
    showToast(error.message);
    return;
  } finally {
    submit.disabled = false;
  }

  selectedDateStr = data.date;
  refreshEntireUI();
  bootstrap.Modal.getInstance(document.getElementById('appointmentModal')).hide();
  showToast(isEdit ? 'Cita actualizada' : 'Cita agendada en Lerch Nails');
  checkUpcomingAppointmentsNow();
}

// js/features/alertas.js
// ==================== SISTEMA DE ALERTA 5 MINUTOS ANTES ====================
function startFiveMinuteAlertMonitor() {
  checkUpcomingAppointmentsNow();
  setInterval(checkUpcomingAppointmentsNow, 15000); // Revisión cada 15 segundos
}

function checkUpcomingAppointmentsNow() {
  const todayStr = getTodayISO();
  const now = new Date();
  const currentTotalMins = now.getHours() * 60 + now.getMinutes();

  const upcoming = appState.appointments.find((apt) => {
    if (apt.date !== todayStr || !['reservada', 'confirmada'].includes(apt.status)) return false;
    if (alertedAppointmentIds.has(apt.id)) return false;
    const aptMins = timeToMins(apt.time);
    const diff = aptMins - currentTotalMins;
    return diff >= 0 && diff <= pref.lead;
  });

  if (upcoming) {
    alertedAppointmentIds.add(upcoming.id);
    showUrgent5MinBanner(upcoming);
  }
}

function showUrgent5MinBanner(apt) {
  const proc = appState.procedures.find((p) => p.id === apt.procedure_id);
  const spec = appState.specialists.find((s) => s.id === apt.specialist_id);

  document.getElementById('urgent-alert-title').textContent = `Clienta: ${apt.client_name} · ${apt.time} hrs`;
  document.getElementById('urgent-alert-desc').textContent =
    `Procedimiento: ${description(apt)} · Especialista: ${spec?.name || 'Lerch'}`;

  document.getElementById('urgent-5min-banner').classList.remove('d-none');
  playElegantChimeSound();
}

function dismissUrgentBanner() {
  document.getElementById('urgent-5min-banner').classList.add('d-none');
}

function playElegantChimeSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const notes = [587.33, 880, 1174.66]; // Acorde suave tipo campanilla de salón
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.16);
      gain.gain.setValueAtTime(0.14, ctx.currentTime + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + idx * 0.16 + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.16);
      osc.stop(ctx.currentTime + idx * 0.16 + 0.95);
    });
  } catch (e) {
    // Ignorar si el navegador bloquea autoplay antes de interacción
  }
}

// js/features/catalogos.js
// ==================== CRUD DEPARTAMENTOS Y PROCEDIMIENTOS ====================
function renderCatalogs() {
  const deptContainer = document.getElementById('departments-container');
  deptContainer.innerHTML = appState.departments
    .map(
      (d) => `
    <div class="p-3 rounded-4 border bg-white d-flex align-items-center justify-content-between">
      <div class="d-flex align-items-center gap-3">
        <div class="rounded-3 text-white d-flex align-items-center justify-content-center" style="width: 40px; height: 40px; background: ${d.color};">
          <i class="fas ${d.icon || 'fa-spa'}"></i>
        </div>
        <div class="fw-bold small">${escapeHtml(d.name)}</div>
      </div>
      <div class="d-flex gap-1">
        <button type="button" onclick="openDepartmentModal('${d.id}')" class="btn btn-sm btn-light"><i class="fas fa-pen"></i></button>
        <button type="button" onclick="deleteDepartment('${d.id}')" class="btn btn-sm btn-light text-danger"><i class="fas fa-trash"></i></button>
      </div>
    </div>
  `,
    )
    .join('');

  const procContainer = document.getElementById('procedures-container');
  procContainer.innerHTML = appState.procedures
    .map((p) => {
      const dept = appState.departments.find((d) => d.id === p.department_id);
      return `
      <div class="p-3 rounded-4 border bg-white d-flex align-items-center justify-content-between">
        <div>
          <div class="fw-bold small">${escapeHtml(p.name)}${legacyService(p) ? ' · Anterior' : ''}</div>
          <div class="text-muted" style="font-size: 0.78rem;">
            <span class="badge bg-light text-dark border me-1">${dept ? escapeHtml(dept.name) : 'General'}</span>
            <i class="far fa-clock me-1"></i>${p.duration} min · <strong class="text-success">${p.pending ? 'Precio pendiente' : '$' + p.price}</strong>
          </div>
        </div>
        <div class="d-flex gap-1">
          <button type="button" onclick="openProcedureModal('${p.id}')" class="btn btn-sm btn-light"><i class="fas fa-pen"></i></button>
          <button type="button" onclick="deleteProcedure('${p.id}')" class="btn btn-sm btn-light text-danger"><i class="fas fa-trash"></i></button>
        </div>
      </div>
    `;
    })
    .join('');
}

function openDepartmentModal(id = null) {
  if (id) {
    const d = appState.departments.find((x) => x.id === id);
    document.getElementById('dept-id').value = d.id;
    document.getElementById('dept-name').value = d.name;
    document.getElementById('dept-color').value = d.color;
    document.getElementById('dept-icon').value = d.icon || 'fa-hand-sparkles';
  } else {
    document.getElementById('dept-id').value = '';
    document.getElementById('dept-name').value = '';
    document.getElementById('dept-color').value = '#be5a78';
  }
  bootstrap.Modal.getOrCreateInstance(document.getElementById('departmentModal')).show();
}

async function saveDepartment(e) {
  e.preventDefault();
  const id = document.getElementById('dept-id').value || uid();
  const data = {
    name: document.getElementById('dept-name').value.trim(),
    color: document.getElementById('dept-color').value,
    icon: document.getElementById('dept-icon').value,
  };

  await userRoot().collection('departments').doc(id).set(data);
  bootstrap.Modal.getInstance(document.getElementById('departmentModal')).hide();
  showToast('Departamento guardado');
}

function deleteDepartment(id) {
  openConfirmDelete('¿Eliminar departamento?', 'Se eliminará esta categoría principal.', async () => {
    await userRoot().collection('departments').doc(id).delete();
    showToast('Departamento eliminado');
  });
}

function openProcedureModal(id = null) {
  const deptSel = document.getElementById('proc-dept-id');
  deptSel.innerHTML = appState.departments
    .map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`)
    .join('');

  if (id) {
    const p = appState.procedures.find((x) => x.id === id);
    document.getElementById('proc-id').value = p.id;
    deptSel.value = p.department_id;
    document.getElementById('proc-name').value = p.name;
    document.getElementById('proc-duration').value = p.duration;
    document.getElementById('proc-price').value = p.pending ? '' : p.price;
  } else {
    document.getElementById('proc-id').value = '';
    document.getElementById('proc-name').value = '';
    document.getElementById('proc-duration').value = '60';
    document.getElementById('proc-price').value = '';
  }
  bootstrap.Modal.getOrCreateInstance(document.getElementById('procedureModal')).show();
}

async function saveProcedure(e) {
  e.preventDefault();
  const id = document.getElementById('proc-id').value || uid();
  const data = {
    department_id: document.getElementById('proc-dept-id').value,
    name: document.getElementById('proc-name').value.trim(),
    duration: Number(document.getElementById('proc-duration').value),
    price: val('proc-price') === '' ? (byId('procedures', id)?.price ?? 0) : Number(val('proc-price')),
    pending: val('proc-price') === '' ? (byId('procedures', id)?.pending ?? !byId('procedures', id)) : false,
  };

  await userRoot().collection('procedures').doc(id).set(data);
  bootstrap.Modal.getInstance(document.getElementById('procedureModal')).hide();
  showToast('Procedimiento guardado');
}

function deleteProcedure(id) {
  if (appState.appointments.some((a) => items(a).some((x) => x.id === id)))
    return showToast('Hay citas vinculadas a este servicio.');
  openConfirmDelete('¿Eliminar procedimiento?', 'Dejará de aparecer en la lista de servicios.', async () => {
    await userRoot().collection('procedures').doc(id).delete();
    showToast('Procedimiento eliminado');
  });
}

// js/features/especialistas.js
// ==================== CRUD ESPECIALISTAS Y HORARIOS ====================
function renderSpecialists() {
  const container = document.getElementById('specialists-container');
  container.innerHTML = appState.specialists
    .map((s) => {
      const dept = appState.departments.find((d) => d.id === s.department_id);
      return `
      <div class="p-3 rounded-4 border bg-white d-flex align-items-center justify-content-between">
        <div class="d-flex align-items-center gap-3">
          <div class="rounded-circle text-white fw-bold d-flex align-items-center justify-content-center" style="width: 42px; height: 42px; background: ${s.color};">
            ${escapeHtml(s.name.slice(0, 2).toUpperCase())}
          </div>
          <div>
            <div class="fw-bold small">${escapeHtml(s.name)}${legacyStaff(s) ? ' · Anterior' : ''}
              <span class="badge rounded-pill ${s.active !== false ? 'bg-success-subtle text-success' : 'bg-secondary-subtle text-secondary'} ms-1">
                ${s.active !== false ? 'Activa' : 'Inactiva'}
              </span>
            </div>
            <div class="text-muted" style="font-size: 0.78rem;">${escapeHtml(s.role)} ${dept ? '· ' + escapeHtml(dept.name) : ''}</div>
          </div>
        </div>
        <div class="d-flex gap-1">
          <button type="button" onclick="openSpecialistModal('${s.id}')" class="btn btn-sm btn-light"><i class="fas fa-pen"></i></button>
          <button type="button" onclick="deleteSpecialist('${s.id}')" class="btn btn-sm btn-light text-danger"><i class="fas fa-trash"></i></button>
        </div>
      </div>
    `;
    })
    .join('');
}

function openSpecialistModal(id = null) {
  const deptSel = document.getElementById('spec-dept-id');
  deptSel.innerHTML = appState.departments
    .map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`)
    .join('');

  if (id) {
    const s = appState.specialists.find((x) => x.id === id);
    document.getElementById('spec-id').value = s.id;
    document.getElementById('spec-name').value = s.name;
    document.getElementById('spec-role').value = s.role;
    deptSel.value = s.department_id || '';
    document.getElementById('spec-color').value = s.color || '#be5a78';
    document.getElementById('spec-active').checked = s.active !== false;
  } else {
    document.getElementById('spec-id').value = '';
    document.getElementById('spec-name').value = '';
    document.getElementById('spec-role').value = '';
    document.getElementById('spec-color').value = '#be5a78';
    document.getElementById('spec-active').checked = true;
  }
  bootstrap.Modal.getOrCreateInstance(document.getElementById('specialistModal')).show();
}

async function saveSpecialist(e) {
  e.preventDefault();
  const id = document.getElementById('spec-id').value || uid();
  const data = {
    name: document.getElementById('spec-name').value.trim(),
    role: document.getElementById('spec-role').value.trim(),
    department_id: document.getElementById('spec-dept-id').value,
    color: document.getElementById('spec-color').value,
    active: document.getElementById('spec-active').checked,
  };

  if (receptionOnly(data)) return showToast('Este perfil se administra en Accesos del equipo.');
  if (!data.active && appState.members.some((m) => m.specialist_id === id))
    return showToast('Revoca el acceso en Equipo antes de desactivar la ficha.');
  await userRoot().collection('specialists').doc(id).set(data);
  bootstrap.Modal.getInstance(document.getElementById('specialistModal')).hide();
  showToast('Perfil de especialista guardado');
}

function deleteSpecialist(id) {
  if (
    appState.members.some((m) => m.specialist_id === id) ||
    appState.appointments.some((a) => a.specialist_id === id)
  )
    return showToast('Esta especialista tiene citas o accesos vinculados.');
  if (appState.specialists.length <= 1) return showToast('Debe quedar al menos 1 especialista');
  openConfirmDelete('¿Eliminar especialista?', 'Se quitará de la lista del equipo.', async () => {
    await userRoot().collection('specialists').doc(id).delete();
    showToast('Especialista eliminada');
  });
}

// js/features/horarios.js
// js/ui/confirmacion.js
// ==================== CONFIRMACIÓN DE ELIMINACIÓN ====================
function openConfirmDelete(title, text, onConfirm) {
  document.getElementById('confirm-delete-title').textContent = title;
  document.getElementById('confirm-delete-text').textContent = text;
  const btn = document.getElementById('confirm-delete-btn');
  btn.onclick = async () => {
    bootstrap.Modal.getInstance(document.getElementById('confirmDeleteModal')).hide();
    await onConfirm();
  };
  bootstrap.Modal.getOrCreateInstance(document.getElementById('confirmDeleteModal')).show();
}

const serviceNames = [
  'Aplicación de uñas',
  'Retoque de uñas',
  'Manicura',
  'Manicura Spa',
  'Aplicación gel',
  'Aplicación de Rubber',
  'Retiro de uñas',
  'Retiro de gel',
  'Pedicura',
  'Gel en Pies',
  'Pedicura completo',
  'Aplicación de pestañas',
  'Retoque de pestañas',
  'Retiro de pestañas',
  'Lash lifting',
  'Laminado de cejas',
  'Keratina tratamiento capilar',
  'Despunte de cabello',
];
// Utilidades de la agenda y la caja. Importes internos en centavos.
const esc = escapeHtml,
  val = (id) => $id(id).value,
  setVal = (id, v) => ($id(id).value = v);
const col = (k) => userRoot().collection(k),
  doc = (k, id) => col(k).doc(id);
const stamp = () => firebase.firestore.FieldValue.serverTimestamp();
const money = (n) => (Number(n || 0) / 100).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
const cents = (n) => Math.round(Number(n || 0) * 100);
const today = getTodayISO;
const sourceServer = { source: 'server' };
const byId = (k, id) => appState[k]?.find((x) => x.id === id);
const staff = (id) => byId('specialists', id)?.name || 'Sin asignar';
const statuses = {
  reservada: ['Por confirmar', '#fff0bd'],
  confirmada: ['Confirmada', '#dceaff'],
  en_proceso: ['En proceso', '#e8dafa'],
  finalizada: ['Finalizada', '#d7f5e2'],
  cancelada: ['Cancelada', '#ffdede'],
  ausente: ['No asistió', '#e7e7eb'],
};
const occupies = (a) => !['cancelada', 'ausente'].includes(a.status);
const methods = ['Efectivo', 'Tarjeta', 'Transferencia'];
const opts = (arr) => arr.map((x) => '<option>' + esc(x) + '</option>').join('');
function check(ok, msg) {
  if (!ok) throw Error(msg);
}
function button(title, fn, primary = false) {
  return (
    '<button type="button" class="btn btn-sm ' +
    (primary ? 'btn-ln-primary' : 'btn-ln-soft') +
    '" onclick="' +
    esc(fn) +
    '">' +
    esc(title) +
    '</button>'
  );
}
function field(title, id, type = 'text', v = '', attr = 'required') {
  return `<label class="field">${esc(title)}<input class="form-control mt-1" type="${type}" id="${id}" value="${esc(v)}" ${attr}></label>`;
}
function amount(title, id, v = '') {
  return field(title, id, 'number', v, 'required min="0" max="10000000" step="0.01"');
}
function dropdown(title, id, options) {
  return `<label class="field">${esc(title)}<select class="form-select mt-1" id="${id}">${options}</select></label>`;
}
function popup(title, html, submit, label = 'Guardar') {
  const el = $id('extras'),
    form = $id('extra-form');
  $id('extra-title').textContent = title;
  $id('extra-content').innerHTML = html;
  $id('extra-save').hidden = !submit;
  $id('extra-save').textContent = label;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!submit || $id('extra-save').disabled) return;
    $id('extra-save').disabled = true;
    try {
      await submit();
      bootstrap.Modal.getInstance(el)?.hide();
      showToast(
        label === 'Enviar solicitud'
          ? 'Solicitud enviada. Espera la confirmación del salón.'
          : 'Operación guardada',
      );
    } catch (err) {
      syncError(err);
    } finally {
      $id('extra-save').disabled = false;
    }
  };
  bootstrap.Modal.getOrCreateInstance(el).show();
}
const line = (p) => ({
  id: p.id,
  name: p.name,
  duration: Number(p.duration),
  price: p.pending ? null : cents(p.price),
});
function items(a) {
  const p = byId('procedures', a.procedure_id);
  return (
    a.items ||
    (p ? [line(p)] : [{ id: a.procedure_id, name: 'Servicio anterior', duration: 60, price: null }])
  );
}
function duration(a) {
  if(a.end_time && a.time) return timeToMins(a.end_time)-timeToMins(a.time);
  return items(a).reduce((s, x) => s + Number(x.duration), 0);
}
function cost(a) {
  const ls = items(a);
  return ls.some((x) => x.price == null) ? null : ls.reduce((s, x) => s + x.price, 0);
}
const paid = (a) => a.paid ?? cents(a.deposit);
const due = (a) => (cost(a) == null ? null : cost(a) - paid(a) - (a.discount || 0));
const description = (a) =>
  items(a)
    .map((x) => x.name)
    .join(' + ');
const slots = (a) => a.time + ' – ' + minsToTime(timeToMins(a.time) + duration(a));
const team = () => appState.specialists.filter((x) => x.active !== false && !legacyStaff(x));
function buildAppointmentCardHtml(a, showDate = false) {
  const [label, color] = Object.hasOwn(statuses, a.status) ? statuses[a.status] : statuses.reservada;
  const id = a.id,
    open = occupies(a) && a.status !== 'finalizada';
  return `<article class="slot" draggable="${open && desk()}" data-booking="${esc(a.id)}"><small>${esc(folio(a))} ${a.visit ? ' · Visita ' + esc(a.visitNumber || a.visit.slice(3, 10)) : ''}</small>
${a.reason ? '<p>' + esc(a.reason) + '</p>' : ''}
${a.status === 'en_proceso' ? '<small data-end="' + (new Date(a.date + 'T' + a.time).getTime() + duration(a) * 60000) + '">En curso</small>' : ''}
 <div class="d-flex align-items-center justify-content-between gap-2 flex-wrap mb-2"><strong>${showDate ? esc(a.date) + ' · ' : ''}${esc(slots(a))}</strong><span class="tag" style="background:${color}">${label}</span></div>
 <h6>${esc(a.client_name)}</h6><p>${esc(description(a))}</p><small>${esc(staff(a.specialist_id))} · ${duration(a)} min</small>
 ${a.notes ? '<p>' + esc(a.notes) + '</p>' : ''}
 ${
   desk()
     ? `<p>${esc(a.client_phone)} · Pagado ${money(paid(a))} · ${due(a) == null ? 'Precio pendiente' : occupies(a) ? 'Saldo ' + money(due(a)) : 'Sin reserva activa'}</p>
 <div class="tools">${open ? button('Cobrar', "checkout('" + id + "')", true) + button('Editar', "openAppointmentModal('" + id + "')") + button('Cancelar', "cancelVisit('" + id + "')") : ''}
 ${!occupies(a) && paid(a) > 0 && admin() ? button('Devolver anticipo', "refund('" + id + "')") : ''}
 ${a.status === 'finalizada' ? button('Comprobante', "ticket('" + id + "')") : ''}</div>`
     : ''
 }</article>`;
}
let columns = false,
  editing = null,
  requestId = '',
  dailyView = 'day';
function paintDay(rows, container) {
  if (!columns || !desk()) {
    container.innerHTML = rows.map((a) => buildAppointmentCardHtml(a)).join('');
    return;
  }
  const ids = new Set([...team().map((s) => s.id), ...rows.map((a) => a.specialist_id)]);
  container.innerHTML =
    '<div class="tiles">' +
    [...ids]
      .filter((id) => val('filter-cal-specialist') === 'all' || val('filter-cal-specialist') === id)
      .map(
        (id) =>
          `<section><h6 class="mb-3 fw-bold">${esc(staff(id))}</h6>${
            rows
              .filter((a) => a.specialist_id === id)
              .map((a) => buildAppointmentCardHtml(a))
              .join('') || '<small>Sin citas</small>'
          }</section>`,
      )
      .join('') +
    '</div>';
}
function selectedItems() {
  const ids = [
    val('apt-procedure'),
    ...Array.from(document.querySelectorAll('#addons input:checked'), (x) => x.value),
  ];
  return [...new Set(ids)].filter(Boolean).map((id) => {
    const prev = editing?.items?.find((x) => x.id === id);
    const current = byId('procedures', id);
    return prev?.price != null ? prev : line(current);
  });
}
function onProcedureSelectChange() {
  document.querySelectorAll('#addons input').forEach((x) => {
    x.parentElement.hidden = x.value === val('apt-procedure');
    if (x.parentElement.hidden) x.checked = false;
  });
  assignments();
  updateDepositSummary();
  refreshAvailableTimes(val('apt-time'));
}
function updateDepositSummary() {
  const draft = { items: selectedItems() },
    price = cost(draft),
    d = cents(val('apt-deposit'));
  $id('summary-price').textContent =
    (price == null ? 'Por definir' : money(price));
  $id('summary-deposit').textContent = money(d);
  $id('summary-balance').textContent = price == null ? 'Pendiente' : money(price - d);
}
function blocked(a) {
  const start=timeToMins(a.time), end=start+duration(a);
  return (
    appState.blocks.some(
      (b) =>
        (b.staff === 'all' || b.staff === a.specialist_id) &&
        a.date >= b.date &&
        a.date <= b.until &&
        start < timeToMins(b.end) &&
        end > timeToMins(b.start),
    )
  );
}
function clashes(a, b) {
  return (
    occupies(b) &&
    a.date === b.date &&
    a.specialist_id === b.specialist_id &&
    timeToMins(a.time) < timeToMins(b.time) + duration(b) &&
    timeToMins(b.time) < timeToMins(a.time) + duration(a)
  );
}
function audit(tx, action, target) {
  tx.set(col('audit').doc(), { action, target, actor: currentUser.uid, at: stamp(), date: today() });
}
function sameRevision(snap, old) {
  check(
    snap.exists === !!old && (!old || (snap.data().rev || 0) === (old.rev || 0)),
    'La cita cambió en otra sesión. Vuelve a abrirla.',
  );
}
async function writeBooking(id, data) {
  validateClient(data.client_name, data.client_phone);
  const old = editing,
    source = requestId,
    initial = old ? 0 : cents(data.deposit),
    method = val('deposit-method');
  const key = identity(data.client_name, data.client_phone);
  const client = appState.clients.find((c) => identity(c.name, c.phone) === key);
  const a = {
    ...data,
    items: selectedItems(),
    paid: old ? paid(old) : initial,
    client_id: client?.id || uid(),
    rev: (old?.rev || 0) + 1,
    modifiedBy: currentUser.uid,
  };
  check(a.procedure_id && a.items.length && a.items.every((x) => x.duration > 0), 'Selecciona los servicios');
  check(cost(a) == null || due(a) >= 0, 'El anticipo supera el precio.');
  check(!initial || occupies(a), 'No se puede recibir un anticipo en una cita cancelada.');
  a.reason = a.status === 'cancelada' ? val('reason-cancel').trim() : '';
  check(a.status !== 'cancelada' || a.reason, 'Indica el motivo');
  if (old) a.deposit = old.deposit || 0;
  if (!old && occupies(a))
    check(
      initial >= Math.min(cents(pref.minimum), cost(segments(a)[0]) ?? Infinity),
      'Revisa el anticipo mínimo del salón.',
    );
  if (old && paid(old) > 0)
    check(
      a.client_id === old.client_id ||
        (!old.client_id && key === identity(old.client_name, old.client_phone)),
      'No cambies el cliente de una cita con pagos.',
    );
  await commitVisits(id, draftSeries(a), old, source, client, initial, method);
}

// Caja compartida. Cada movimiento es inmutable. Los pagos externos se registran manualmente.
const drawer = () => byId('registers', 'current') || {};
const sessionMoves = () => appState.ledger.filter((m) => m.shift === drawer().shift);
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const revenue = (m) => (['Anticipo', 'Cobro', 'Devolución'].includes(m.type) ? m.amount : 0);
async function movement(tx, m) {
  const ref = doc('registers', 'current'),
    state = (await tx.get(ref)).data() || {};
  if (m.type === 'Apertura') {
    check(!state.open, 'Ya hay una caja abierta.');
    Object.assign(state, { shift: uid(), open: true, cash: 0, day: today() });
  } else check(state.open, 'Abre caja antes de registrar dinero.');
  if (m.type === 'Cierre') {
    check(state.cash === m.expected, 'El saldo cambió. Revisa el corte.');
    state.open = false;
  }
  state.cash += portions(m)[0];
  const moveRef = col('ledger').doc();
  tx.set(ref, { ...state, last: moveRef.id, seq: (state.seq || 0) + 1 });
  tx.set(moveRef, {
    ...m,
    seq: (state.seq || 0) + 1,
    actor: currentUser.uid,
    date: today(),
    at: stamp(),
    shift: state.shift,
  });
}
function cashAction(type) {
  const close = type === 'Cierre',
    expense = type === 'Gasto',
    expected = drawer().cash || 0;
  popup(
    type + ' de caja',
    (close ? '<p>Efectivo esperado <b>' + money(expected) + '</b></p>' : '') +
      amount(
        close ? 'Efectivo contado' : expense ? 'Importe pagado en efectivo' : 'Fondo de apertura',
        'cash-value',
        expense ? '' : 0,
      ) +
      (close ? countNotes() : '') +
      field(expense ? 'Concepto' : 'Observaciones', 'memo', 'text', '', expense ? 'required' : ''),
    async () => {
      const value = cents(val('cash-value'));
      check(!expense || value > 0, 'Indica el importe del gasto.');
      await fbDb.runTransaction((tx) =>
        movement(tx, {
          type,
          notesCount: close ? denominations().map(([value, count]) => ({ value, count })) : [],
          amount: close ? 0 : expense ? -value : value,
          method: 'Efectivo',
          note: val('memo').trim(),
          expected,
          counted: close ? value : 0,
        }),
      );
    },
  );
  if (close) {
    $id('cash-value').oninput = showDifference;
    showDifference();
  }
}
function checkout(id) {
  const a = byId('appointments', id);
  if (cost(a) == null) return showToast('Define el precio en Servicios y vuelve a guardar la cita.');
  if (!a || !occupies(a) || a.status === 'finalizada') return;
  popup(
    'Cobrar cita',
    `<p>${esc(a.client_name)} · ${esc(description(a))}</p><p>Total ${money(cost(a))} · Pagado ${money(paid(a))}</p>` +
      dropdown('Operación', 'kind', opts(['Liquidar y finalizar', 'Abonar'])) +
      amount('Descuento en pesos al liquidar', 'discount', 0) +
      amount('Pago del servicio', 'pay', due(a) / 100) +
      amount('Propina', 'tip', 0) +
      paymentBox() +
      '<div class="alert alert-light mt-3" id="bill"></div><small>Registra únicamente dinero ya recibido. La app no procesa tarjetas ni transferencias.</small>',
    async () => {
      const finish = val('kind') !== 'Abonar',
        discount = cents(val('discount')),
        amount = cents(val('pay')),
        tip = cents(val('tip')),
        method = val('method');
      const mix = amounts();
      check(
        mix.change >= 0 &&
          mix.parts.every((n) => n >= 0) &&
          (method !== 'Combinado' || mix.parts.filter((n) => n > 0).length >= 2),
        'Revisa los importes y el efectivo recibido.',
      );
      check(
        finish ? amount + discount === due(a) : amount > 0 && amount < due(a) && !discount && !tip,
        'Revisa el saldo. El abono debe ser parcial y sin descuento ni propina.',
      );
      await fbDb.runTransaction(async (tx) => {
        const ref = doc('appointments', id);
        sameRevision(await tx.get(ref), a);
        await movement(tx, {
          ...mix,
          type: finish ? 'Cobro' : 'Anticipo',
          amount,
          method,
          tip,
          discount,
          appointment: id,
        });
        tx.update(ref, {
          items: items(a),
          paid: paid(a) + amount,
          discount,
          tip,
          method,
          status: finish ? 'finalizada' : a.status,
          rev: (a.rev || 0) + 1,
          modifiedBy: currentUser.uid,
        });
        audit(tx, finish ? 'Liquidación' : 'Abono', id);
      });
    },
    'Registrar pago',
  );
  const refresh = () => showBill(a);
  for (const k of ['by-card', 'by-bank', 'tender', 'method']) $id(k).oninput = refresh;
  $id('method').onchange = refresh;

  $id('kind').onchange = () => {
    const partial = val('kind') === 'Abonar';
    for (const k of ['discount', 'tip']) {
      $id(k).disabled = partial;
      setVal(k, 0);
    }
    setVal('pay', partial ? '' : due(a) / 100);
    refresh();
  };
  $id('discount').oninput = () => {
    setVal('pay', (due(a) - cents(val('discount'))) / 100);
    refresh();
  };
  $id('tip').oninput = $id('pay').oninput = refresh;
  refresh();
}
function refund(id) {
  const a = byId('appointments', id);
  popup(
    'Devolución · ' + money(paid(a)),
    dropdown('Método de devolución', 'refund-way', opts(methods)) + field('Motivo', 'reason'),
    async () => {
      await fbDb.runTransaction(async (tx) => {
        const ref = doc('appointments', id);
        sameRevision(await tx.get(ref), a);
        await movement(tx, {
          type: 'Devolución',
          amount: -paid(a),
          method: val('refund-way'),
          appointment: id,
          note: val('reason'),
        });
        tx.update(ref, { paid: 0, rev: (a.rev || 0) + 1, modifiedBy: currentUser.uid });
        audit(tx, 'Devolución', id);
      });
    },
    'Registrar devolución realizada',
  );
}
function printDoc(html) {
  $id('receipt').innerHTML = ticketHeader() + html + '<p>' + esc(pref.footer) + '</p>';
  document.body.classList.add('printing');
  window.print();
  document.body.classList.remove('printing');
}
function ticket(id) {
  const a = byId('appointments', id);
  printDoc(
    `<p>Comprobante interno · ${esc(folio(a))} · ${esc(a.date)}</p><h3>${esc(a.client_name)}</h3>` +
      items(a)
        .map((x) => row(esc(x.name), x.price == null ? 'Pendiente' : money(x.price)))
        .join('') +
      row('Descuento', money(a.discount)) +
      row('Pagado por servicios', money(paid(a))) +
      row('Propina', money(a.tip)) +
      row('Total recibido', money(paid(a) + (a.tip || 0))) +
      appState.ledger
        .filter((m) => m.appointment === id)
        .map((m) =>
          row(
            esc(
              (m.seq ? 'V-' + m.seq + ' · ' : '') +
                m.date +
                ' · ' +
                paymentDetail(m) +
                (m.change ? ' · Cambio ' + money(m.change) : ''),
            ),
            money(m.amount + (m.tip || 0)),
          ),
        )
        .join(''),
  );
}
const row = (left, right) => `<div class="minirow"><span>${left}</span><b>${right}</b></div>`;
const panel = (title, body) =>
  `<section class="sheet"><h4>${esc(title)}</h4>${body || '<small>Sin registros</small>'}</section>`;
const stats = (arr) =>
  '<div class="stats">' +
  arr.map(([k, v]) => `<div class="stat"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join('') +
  '</div>';
function drawCash() {
  const c = drawer(),
    ms = sessionMoves(),
    open = c.open;
  $id('cash-info').innerHTML =
    `<div class="intro"><div><small>Turno · ${esc(c.day || today())}</small><h2>Caja ${open ? 'abierta' : 'cerrada'}</h2></div><div class="d-flex gap-2">${open && admin() ? button('Gasto', "cashAction('Gasto')") : ''}${button(open ? 'Cerrar caja' : 'Abrir caja', open ? "cashAction('Cierre')" : "cashAction('Apertura')")}</div></div>` +
    stats([
      ['Efectivo esperado', money(c.cash)],
      ['Servicios y anticipos', money(sum(ms, revenue))],
      ['Propinas', money(sum(ms, (m) => m.tip || 0))],
      ['Gastos', money(-sum(ms, (m) => (m.type === 'Gasto' ? m.amount : 0)))],
    ]) +
    panel(
      'Cobros por método',
      methods.map((k) => row(k, money(sum(ms, (m) => perMethod(m, k, true))))).join(''),
    ) +
    panel(
      'Citas por cobrar',
      appState.appointments
        .filter((a) => a.date === val('cash-day') && occupies(a) && a.status !== 'finalizada')
        .sort(chronological)
        .map((a) => row(esc(slots(a) + ' · ' + a.client_name), button('Cobrar', "checkout('" + a.id + "')")))
        .join(''),
    ) +
    panel('Movimientos del turno', movesHtml(ms)) +
    shifts();
}
function movesHtml(ms) {
  return ms
    .slice()
    .sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0))
    .map((m) =>
      row(
        esc(
          [
            m.seq ? 'V-' + m.seq : '',
            m.date,
            m.at?.toDate().toLocaleTimeString('es-MX'),
            m.type,
            paymentDetail(m),
            m.note,
            m.appointment,
          ]
            .filter(Boolean)
            .join(' · '),
        ),
        m.type === 'Cierre' ? 'Diferencia ' + money(m.counted - m.expected) : money(m.amount + (m.tip || 0)),
      ),
    )
    .join('');
}
function range() {
  const day = val('period-date') || today(),
    d = parseISO(day),
    end = parseISO(day);
  if (val('period') === 'week') {
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    end.setTime(d.getTime());
    end.setDate(d.getDate() + 6);
  }
  if (val('period') === 'month') {
    d.setDate(1);
    end.setMonth(end.getMonth() + 1, 0);
  }
  const iso = (x) =>
    [x.getFullYear(), String(x.getMonth() + 1).padStart(2, '0'), String(x.getDate()).padStart(2, '0')].join(
      '-',
    );
  return [iso(d), iso(end)];
}
function bars(entries) {
  const max = Math.max(1, ...entries.map((x) => x[1]));
  return entries
    .sort((a, b) => b[1] - a[1])
    .map(
      ([k, n]) =>
        `<section class="barline">${esc(k)} <b class="float-end">${n}</b><div><i style="width:${(n * 100) / max}%"></i></div></section>`,
    )
    .join('');
}
function overview() {
  const [from, to] = range(),
    inside = (a) => a.date >= from && a.date <= to;
  const all = appState.appointments.filter(inside).sort(chronological),
    done = all.filter((a) => a.status === 'finalizada'),
    ms = (appState.ledger || []).filter(inside),
    counts = new Map();
  done.flatMap(items).forEach((i) => counts.set(i.name, (counts.get(i.name) || 0) + 1));
  const income = sum(ms, revenue),
    expenses = -sum(
      ms.filter((m) => m.type === 'Gasto'),
      (m) => m.amount,
    );
  const active = all.filter(occupies),
    pending = active.filter((a) => a.status !== 'finalizada');
  const bookedMinutes=sum(active,duration);
  $id('summary').innerHTML =
    `<div class="intro"><div><small>${from} · ${to}</small><h2>${desk() ? 'Resumen de ' + esc(pref.name) + '' : 'Mis reservas'}</h2></div>${desk() ? button('Nueva cita', 'openAppointmentModal()') : ''}</div>` +
    stats([
      ['Citas activas y atendidas', active.length],
      ['Finalizadas', done.length],
      ['Canceladas', all.filter((a) => a.status === 'cancelada').length],
      ['Inasistencias', all.filter((a) => a.status === 'ausente').length],
    ]) +
    (desk()
      ? stats([
          ['Cobros netos', money(income)],
          [
            'Anticipos incluidos',
            money(
              sum(
                ms.filter((m) => m.type === 'Anticipo'),
                (m) => m.amount,
              ),
            ),
          ],
          ['Saldo de citas', pending.some((a) => due(a) == null) ? 'Por definir' : money(sum(pending, due))],
          ['Tiempo reservado',Math.floor(bookedMinutes/60)+' h '+bookedMinutes%60+' min'],
        ]) +
        stats([
          ['Gastos', money(expenses)],
          ['Cobros menos gastos', money(income - expenses)],
          ['Propinas', money(sum(ms, (m) => m.tip || 0))],
          ['Clientes nuevos', appState.clients.filter((c) => c.created >= from && c.created <= to).length],
        ])
      : '') +
    '<div class="sides">' +
    panel('Servicios realizados', bars([...counts])) +
    panel(
      'Citas atendidas por especialista',
      bars(
        appState.specialists
          .filter((s) => !legacyStaff(s) || done.some((a) => a.specialist_id === s.id))
          .map((s) => [s.name, done.filter((a) => a.specialist_id === s.id).length]),
      ),
    ) +
    '</div>' +
    (desk()
      ? incomeChart(ms, from, to) +
        panel(
          'Corte del periodo',
          methods.map((k) => row(k, money(sum(ms, (m) => perMethod(m, k, false))))).join('') +
            '<p class="small mt-2">Cobros por fecha de pago, sin propinas ni fondos de apertura. Citas por fecha del servicio.</p>' +
            movesHtml(ms),
        )
      : '') +
    (admin()
      ? panel(
          'Historial de actividad',
          appState.audit
            .filter(inside)
            .sort((a, b) => (b.at?.seconds || 0) - (a.at?.seconds || 0))
            .map((m) =>
              row(
                esc(
                  m.date +
                    ' ' +
                    (m.at?.toDate().toLocaleTimeString('es-MX') || '') +
                    ' · ' +
                    String(m.action).replace(/recepcionista/gi,'Gestión de citas') +
                    ' · ' +
                    m.target,
                ),
                esc(m.actor),
              ),
            )
            .join(''),
        )
      : '');
}
// Horarios, expedientes y solicitudes.
function staffOptions() {
  return team()
    .map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`)
    .join('');
}
function blockTime() {
  popup(
    'Bloquear horario',
    dropdown('Aplicar a', 'b-staff', '<option value="all">Todo el salón</option>' + staffOptions()) +
      field('Desde', 'b-day', 'date', selectedDateStr) +
      field('Hasta', 'b-until', 'date', selectedDateStr) +
      field('Inicio', 'b-start', 'time', '00:00') +
      field('Fin', 'b-end', 'time', '23:59') +
      field('Motivo', 'b-note'),
    async () => {
      const b = {
        staff: val('b-staff'),
        date: val('b-day'),
        until: val('b-until'),
        start: val('b-start'),
        end: val('b-end'),
        note: val('b-note'),
      };
      check(b.date <= b.until && b.start < b.end, 'Revisa el intervalo.');
      check(
        !appState.appointments.some(
          (a) =>
            occupies(a) &&
            (b.staff === 'all' || a.specialist_id === b.staff) &&
            a.date >= b.date &&
            a.date <= b.until &&
            timeToMins(a.time) < timeToMins(b.end) &&
            timeToMins(a.time) + duration(a) > timeToMins(b.start),
        ),
        'Reprograma primero las citas que coinciden con el bloqueo.',
      );
      await col('blocks').add(b);
    },
  );
}
function clientSummary(c) {
  const done = c.visits.filter((a) => a.status === 'finalizada'),
    last = done[0]?.date;
  const favorites = new Map();
  for (const a of done) favorites.set(a.specialist_id, (favorites.get(a.specialist_id) || 0) + 1);
  const top = [...favorites].sort((a, b) => b[1] - a[1])[0];
  const days =
    done.length > 1
      ? Math.round((parseISO(last) - parseISO(done.at(-1).date)) / 86400000 / (done.length - 1))
      : 0;
  return (
    '<p class="small">' +
    completed(c).length +
    ' visitas · ' +
    money(sum(done, paid)) +
    ' pagados · ' +
    c.visits.filter((a) => a.status === 'ausente').length +
    ' ausencias<br>Última visita ' +
    esc(last || '—') +
    ' · Frecuencia ' +
    (days ? days + ' días' : '—') +
    ' · Especialista habitual ' +
    esc(top ? staff(top[0]) : '—') +
    '</p>'
  );
}
async function dossier(c) {
  const ref = doc('files', c.id),
    data = (await ref.get(sourceServer)).data() || {};
  const count = completed(c).length;
  popup(
    'Expediente privado',
    `<p>${esc(c.name)} · ${count} visitas completadas</p>` +
      field('Cumpleaños', 'birth', 'date', data.birth || '', '') +
      field('Colores y diseños', 'prefs', 'text', data.prefs || '', '') +
      field('Observaciones y alergias', 'health', 'text', data.health || '', '') +
      field(
        'Visitas necesarias para una recompensa',
        'goal',
        'number',
        data.goal || 10,
        'required min="1" max="999"',
      ) +
      field('Recompensas entregadas', 'used', 'number', data.used || 0, 'required min="0"') +
      '<p>Recompensas disponibles con la meta guardada · ' +
      Math.max(0, Math.floor(count / (data.goal || 10)) - (data.used || 0)) +
      '</p>' +
      (data.photo?.startsWith('data:image/jpeg;base64,')
        ? '<img class="img-fluid rounded" alt="Último trabajo" src="' + esc(data.photo) + '">'
        : '') +
      field('Foto del último trabajo', 'photo', 'file', '', 'accept="image/*"') +
      '<label><input id="no-photo" type="checkbox"> Retirar foto</label><label><input id="consent" type="checkbox" ' +
      (data.consent ? 'checked' : '') +
      '> El cliente autorizó guardar estos datos y la foto</label>',
    async () => {
      const consent = $id('consent').checked;
      let photo = $id('no-photo').checked ? '' : data.photo || '';
      const file = $id('photo').files[0];
      if (file && !$id('no-photo').checked) {
        const img = await createImageBitmap(file),
          canvas = document.createElement('canvas'),
          k = Math.min(1, 800 / Math.max(img.width, img.height));
        canvas.width = img.width * k;
        canvas.height = img.height * k;
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        img.close();
        photo = canvas.toDataURL('image/jpeg', 0.74);
        check(photo.length < 800000, 'Selecciona una imagen más pequeña.');
      }
      check(
        consent || !(photo || val('health') || val('birth') || val('prefs')),
        'Confirma la autorización o retira los datos personales.',
      );
      await ref.set({
        birth: val('birth'),
        prefs: val('prefs'),
        health: val('health'),
        goal: +val('goal'),
        used: +val('used'),
        photo,
        consent,
      });
    },
  );
}
function requestForm(internal = false) {
  popup(
    internal ? 'Lista de espera' : 'Solicitar una cita',
    field('Nombre', 'rq-name', 'text', '', 'required maxlength="80"') +
      field('Teléfono', 'rq-phone', 'tel', '', 'required maxlength="24"') +
      field('Servicio deseado', 'rq-service', 'text', '', 'required maxlength="100" list="services-list"') +
      '<datalist id="services-list">' +
      opts(serviceNames) +
      '</datalist>' +
      field('Fecha preferida', 'rq-date', 'date', today(), 'required min="' + today() + '"') +
      field('Hora preferida', 'rq-time', 'time', '', 'required step="60"') +
      '<p class="small text-muted">El salón revisará la disponibilidad. El envío no confirma la cita.</p>',
    async () => {
      const name = val('rq-name').trim(),
        phone = val('rq-phone').trim();
      validateClient(name, phone);
      await col('requests').add({
        name,
        phone,
        service: val('rq-service').trim(),
        date: val('rq-date'),
        time: val('rq-time'),
        state: 'pendiente',
        created: stamp(),
      });
    },
    'Enviar solicitud',
  );
}
function acceptRequest(id) {
  const r = byId('requests', id);
  selectedDateStr = r.date;
  openAppointmentModal();
  requestId = id;
  setVal('apt-client-name', r.name);
  setVal('apt-client-phone', r.phone);
  const p = appState.procedures.find((x) => clean(x.name) === clean(r.service));
  setVal('apt-procedure', p?.id || '');
  setVal('apt-notes', 'Solicitud · ' + r.service + ' · ' + r.time);
  onProcedureSelectChange();
  refreshAvailableTimes(r.time);
}
function drawExtras() {
  if (!desk()) return;
  const pending = (appState.requests || [])
    .filter((r) => r.state === 'pendiente')
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  if ($id('waitlist'))
    $id('waitlist').innerHTML = panel(
      'Solicitudes y lista de espera · ' + pending.length,
      button('Agregar a espera', 'requestForm(true)') +
        pending
          .map((r) =>
            row(
              esc(r.date + ' ' + r.time + ' · ' + r.name + ' · ' + r.phone + ' · ' + r.service),
              button('Agendar', "acceptRequest('" + r.id + "')") +
                button('Archivar', "doc('requests','" + r.id + "').update({state:'archivada'})"),
            ),
          )
          .join(''),
    );
  if (admin() && page === 'team') {
    $id('blocklist').innerHTML = appState.blocks
      .map((b) =>
        row(
          esc(
            [b.staff === 'all' ? 'Salón' : staff(b.staff), b.date, b.until, b.start, b.end, b.note].join(
              ' · ',
            ),
          ),
          button('Liberar', "doc('blocks','" + b.id + "').delete()"),
        ),
      )
      .join('');
  }
}
async function exportData() {
  const raw = { studio: OWNER, time: new Date().toISOString(), data: {} };
  for (const key of [
    'appointments',
    'departments',
    'procedures',
    'specialists',
    'clients',
    'files',
    'settings',
    'ledger',
    'registers',
    'audit',
    'plans',
    'blocks',
    'requests',
    'versions',
    'lerch_access',
  ]) {
    const snap = await (key === 'lerch_access' ? accessRef() : col(key)).get(sourceServer);
    raw.data[key] = snap.docs.map((d) => ({ id: d.id, data: d.data() }));
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(raw)], { type: 'application/json' }));
  a.download = 'Lerch-' + today() + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function resetPass() {
  const email = val('auth-email').trim();
  if (!email) return showToast('Escribe tu correo en el campo de acceso.');
  await fbAuth.sendPasswordResetEmail(email);
  showToast('Revisa tu correo para recuperar el acceso.');
}
async function portal() {
  const r = doc('settings', 'portal'),
    on = (await r.get(sourceServer)).data()?.enabled === true;
  if (
    confirm(
      on
        ? '¿Desactivar las solicitudes públicas?'
        : '¿Permitir solicitudes públicas desde el enlace de acceso? Pueden llegar solicitudes no deseadas.',
    )
  ) {
    await r.set({ enabled: !on });
    showToast(on ? 'Solicitudes públicas desactivadas' : 'Solicitudes públicas habilitadas');
  }
}
function incomeChart(ms, from, to) {
  const entries = new Map();
  for (const m of ms) {
    const k =
      from === to
        ? (m.at?.toDate().toLocaleTimeString('es-MX', { hour: '2-digit', hour12: false }) || '00') + ' h'
        : m.date;
    if (revenue(m)) entries.set(k, (entries.get(k) || 0) + revenue(m));
  }
  const peak = Math.max(1, ...[...entries.values()].map(Math.abs));
  return panel(
    from === to ? 'Cobros por hora' : 'Cobros por día',
    [...entries]
      .sort()
      .map(
        ([k, n]) =>
          `<div class="barline">${esc(k)}<b class="float-end">${money(n)}</b><div><i style="width:${(Math.abs(n) * 100) / peak}%"></i></div></div>`,
      )
      .join(''),
  );
}

const commonShell =
  '  <div id="main-app" class="d-none">\n\n    <!-- SIDEBAR PARA ESCRITORIO -->\n    <aside class="app-sidebar d-none d-lg-flex flex-column justify-content-between p-4">\n      <div>\n<div class="mb-3 text-center"><span class="ln-logo" role="img" aria-label="Lerch Nails"></span><div>\n            <span id="sidebar-conn-badge" class="badge rounded-pill bg-warning-subtle text-warning-emphasis" style="font-size: 0.68rem;">Conectando…</span>\n          </div>\n        </div>\n\n        <button type="button" onclick="openAppointmentModal()" class="btn btn-ln-primary w-100 py-2.5 mb-4">\n          <i class="fas fa-plus me-2"></i>Agendar Nueva Cita\n        </button>\n\n        <nav class="d-flex flex-column gap-2"><a href="dashboard.html" class="nav-pill-ln" data-tab="home"><i class="fas fa-chart-simple"></i>Inicio</a>\n          <a href="calendario.html" class="nav-pill-ln" data-tab="calendar">\n            <i class="fas fa-calendar-days fa-fw"></i> Calendario & Agenda\n          </a>\n          <a href="citas.html" class="nav-pill-ln" data-tab="appointments">\n            <i class="fas fa-list-check fa-fw"></i> Todas las Citas\n          </a><a href="caja.html" class="nav-pill-ln desk-only" data-tab="cash"><i class="fas fa-wallet"></i>Caja</a>\n<a href="clientes.html" class="nav-pill-ln" data-tab="clients"><i class="fas fa-address-book fa-fw"></i><span>Clientes</span></a>\n          <a href="servicios.html" class="nav-pill-ln" data-tab="catalog">\n            <i class="fas fa-hand-sparkles fa-fw"></i> Departamentos & Servicios\n          </a>\n          <a href="equipo.html" class="nav-pill-ln" data-tab="team">\n            <i class="fas fa-user-group fa-fw"></i> Especialistas & Horarios\n          </a>\n        </nav>\n      </div>\n\n      <div class="pt-3 border-top" style="border-color: var(--ln-border) !important;">\n        <div class="d-flex align-items-center gap-2 mb-3">\n          <div id="desktop-avatar" class="rounded-circle text-white fw-bold d-flex align-items-center justify-content-center" style="width: 38px; height: 38px; background: var(--ln-primary); font-size: 0.85rem;">LN</div>\n          <div class="overflow-hidden">\n            <div id="desktop-user-name" class="fw-bold small text-truncate">Lerch Admin</div>\n            <div id="desktop-user-email" class="text-muted text-truncate" style="font-size: 0.75rem;">studio@lerchnails.com</div>\n          </div>\n        </div>\n        <div class="d-flex gap-2">\n\n          <button type="button" onclick="handleLogout()" class="btn btn-sm btn-outline-danger rounded-3" title="Cerrar sesión">\n            <i class="fas fa-right-from-bracket"></i>\n          </button>\n        </div>\n      </div>\n    </aside>\n\n    <!-- CONTENIDO PRINCIPAL -->\n    <div class="app-main-content">\n\n      <!-- BARRA SUPERIOR (HEADER) -->\n      <header class="sticky-top bg-white border-bottom px-3 px-md-4 py-3 d-flex align-items-center justify-content-between" style="border-color: var(--ln-border) !important; z-index: 1015;">\n        <div class="d-flex align-items-center gap-2">\n<div><div class="d-lg-none" style="width:145px"><span class="ln-logo" role="img" aria-label="Lerch Nails"></span></div>\n            <h5 id="page-header-title" class="fw-bold mb-0 d-none d-lg-block">Calendario de Citas</h5>\n            <small id="mobile-conn-label" class="text-muted d-lg-none" style="font-size: 0.72rem;">Conectando…</small>\n          </div>\n        </div>\n\n        <div class="d-flex align-items-center gap-2">\n\n          <button type="button" onclick="handleLogout()" class="btn btn-sm btn-light border rounded-3 d-lg-none text-danger" title="Salir">\n            <i class="fas fa-right-from-bracket"></i>\n          </button>\n        </div>\n      </header>\n\n      <!-- BANNER FLOTANTE DE ALERTA URGENTE (5 MINUTOS ANTES DE CITA) -->\n      <div id="urgent-5min-banner" class="d-none mx-3 mx-md-4 mt-3 p-3 rounded-4 text-white urgent-alert-pulse" style="background: linear-gradient(135deg, #be5a78, #8c2f4b);">\n        <div class="d-flex align-items-start justify-content-between gap-3">\n          <div class="d-flex align-items-start gap-3">\n            <div class="rounded-circle bg-white text-danger d-flex align-items-center justify-content-center flex-shrink-0 mt-1" style="width: 42px; height: 42px;">\n              <i class="fas fa-bell fa-beat fs-5" style="color: var(--ln-primary);"></i>\n            </div>\n            <div>\n              <span class="badge bg-white text-dark rounded-pill mb-1 fw-bold">\n                <i class="fas fa-clock me-1 text-danger"></i>PRÓXIMA CITA\n              </span>\n              <h6 id="urgent-alert-title" class="fw-bold mb-1">Clienta: Fernanda López · 14:30</h6>\n              <p id="urgent-alert-desc" class="small mb-0 opacity-90">Procedimiento: Gelish + Diseño · Especialista: Lerch</p>\n            </div>\n          </div>\n          <button type="button" onclick="dismissUrgentBanner()" class="btn btn-sm btn-light rounded-pill px-3 fw-bold">\n            Entendido\n          </button>\n        </div>\n      </div>\n<div id="screen"></div>    </div>\n\n    <!-- BOTÓN FLOTANTE MÓVIL (+) -->\n    <button type="button" onclick="openAppointmentModal()" class="btn btn-ln-primary fab-add-btn shadow-lg" aria-label="Nueva cita">\n      <i class="fas fa-plus"></i>\n    </button>\n\n    <!-- BARRA DE NAVEGACIÓN INFERIOR PARA MÓVIL -->\n    <nav class="mobile-bottom-nav" aria-label="Secciones"><a href="dashboard.html" class="mobile-nav-item" data-tab="home"><i class="fas fa-chart-simple"></i>Inicio</a>\n      <a href="calendario.html" class="mobile-nav-item" data-tab="calendar">\n        <i class="fas fa-calendar-days"></i>\n        <span>Calendario</span>\n      </a>\n      <a href="citas.html" class="mobile-nav-item" data-tab="appointments">\n        <i class="fas fa-list-check"></i>\n        <span>Citas</span>\n      </a><a href="caja.html" class="mobile-nav-item desk-only" data-tab="cash"><i class="fas fa-wallet"></i>Caja</a>\n<a href="clientes.html" class="mobile-nav-item" data-tab="clients"><i class="fas fa-address-book fa-fw"></i><span>Clientes</span></a>\n      <a href="servicios.html" class="mobile-nav-item" data-tab="catalog">\n        <i class="fas fa-hand-sparkles"></i>\n        <span>Servicios</span>\n      </a>\n      <a href="equipo.html" class="mobile-nav-item" data-tab="team">\n        <i class="fas fa-user-group"></i>\n        <span>Equipo</span>\n      </a>\n    </nav></div>';
const commonDialogs =
  '<div id="receipt"></div><div class="modal fade" id="extras" tabindex="-1"><div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form class="modal-content rounded-4" id="extra-form"><div class="modal-header"><h4 id="extra-title" class="brand-serif"></h4><button class="btn-close" type="button" data-bs-dismiss="modal" aria-label="Cerrar"></button></div><div id="extra-content" class="modal-body"></div><div class="modal-footer"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cerrar</button><button id="extra-save" type="submit" class="btn btn-ln-primary">Guardar</button></div></form></div></div>\n\n  <!-- ========================================================================\n       MODALES BOOTSTRAP 5\n       ======================================================================== -->\n\n  <!-- MODAL 1: AGENDAR / EDITAR CITA -->\n  <div class="modal fade" id="appointmentModal" tabindex="-1" aria-hidden="true">\n    <div class="modal-dialog modal-dialog-centered modal-dialog-scrollable">\n      <div class="modal-content rounded-4 border-0 shadow-lg">\n        <div class="modal-header border-bottom" style="border-color: var(--ln-border) !important;">\n          <h5 class="modal-title fw-bold" id="appointmentModalTitle">\n            <i class="fas fa-calendar-plus me-2" style="color: var(--ln-primary);"></i>Agendar Cita\n          </h5>\n          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Cerrar"></button>\n        </div>\n        <form id="appointment-form" onsubmit="saveAppointment(event)">\n          <div class="modal-body p-4">\n            <input type="hidden" id="apt-id" />\n\n            <!-- Procedimiento (Lista) -->\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Procedimiento <span class="text-danger">*</span></label>\n              <select id="apt-procedure" onchange="onProcedureSelectChange()" class="form-select fw-semibold" required></select><details class="mt-2"><summary>Agregar más servicios</summary><div id="addons" onchange="onProcedureSelectChange()"></div></details>\n            </div>\n\n            <!-- Especialista que lo realizará -->\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Especialista que lo realizará <span class="text-danger">*</span></label>\n              <select id="apt-specialist" onchange="refreshAvailableTimes()" class="form-select fw-semibold" required></select>\n            </div>\n\n            <div class="row g-2 mb-3"><label class="col-12 form-label small fw-bold">Fecha<input type="date" id="apt-date" class="form-control mt-1" required></label><label class="col-6 form-label small fw-bold">Hora de inicio<input id="apt-time" type="time" step="60" required class="form-control mt-1" oninput="refreshAvailableTimes()"></label><label class="col-6 form-label small fw-bold">Hora de fin<input id="apt-end" type="time" step="60" required class="form-control mt-1" oninput="refreshAvailableTimes()"></label><div id="changes"></div></div><div id="availability-feedback" class="alert alert-success py-2 px-3 small rounded-3 mb-3">\n              <i class="fas fa-circle-check me-1"></i> Horario disponible.\n            </div>\n\n            <!-- Nombre de la clienta y Teléfono -->\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Nombre de la clienta <span class="text-danger">*</span></label>\n              <div class="input-group">\n                <span class="input-group-text bg-white"><i class="fas fa-user text-muted"></i></span>\n                <input type="text" id="apt-client-name" autocomplete="off" oninput="suggestClients()" class="form-control" required placeholder="Ej. Mariana Hernández" />\n              </div>\n<div id="matches" class="list-group mt-2"></div><small class="text-muted">Al agendar se guardará el contacto. Un teléfono diferente crea otra ficha.</small>            </div>\n\n            <div class="row g-2 mb-3">\n              <div class="col-6">\n                <label class="form-label small fw-bold">Número telefónico <span class="text-danger">*</span></label>\n                <div class="input-group">\n                  <span class="input-group-text bg-white"><i class="fas fa-phone text-muted"></i></span>\n                  <input type="tel" id="apt-client-phone" class="form-control" required placeholder="55 1234 5678" />\n                </div>\n              </div>\n              <div class="col-6">\n                <label class="form-label small fw-bold">Anticipo ($ Opcional)</label>\n                <div class="input-group">\n                  <span class="input-group-text bg-white fw-bold text-success">$</span>\n                  <input type="number" id="apt-deposit" oninput="updateDepositSummary()" min="0" step="0.01" class="form-control" placeholder="0" />\n                </div>\n              </div>\n            </div><select class="form-select mb-2" aria-label="Método del anticipo" id="deposit-method"><option>Efectivo</option><option>Tarjeta</option><option>Transferencia</option></select><small>Los abonos posteriores se registran desde Cobrar.</small>\n\n            <!-- Resumen de costo y saldo -->\n            <div class="p-3 rounded-3 mb-3 d-flex justify-content-between align-items-center" style="background: var(--ln-primary-light);">\n              <div>\n                <div class="small text-muted">Total: <strong id="summary-price">$0</strong></div>\n                <div class="small text-success">Pagado: <strong id="summary-deposit">$0</strong></div>\n              </div>\n              <div class="text-end">\n                <span class="small text-muted d-block">Saldo restante</span>\n                <strong id="summary-balance" class="fs-5" style="color: var(--ln-primary-dark);">$0</strong>\n              </div>\n            </div>\n\n            <!-- Estatus de la cita -->\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Estatus de la cita <span class="text-danger">*</span></label>\n              <select id="apt-status" class="form-select fw-bold">\n                <option value="reservada">🟡 Reservada</option>\n                <option value="en_proceso">🔵 En proceso</option>\n<option value="confirmada">Confirmada</option><option value="cancelada">Cancelada</option><option value="ausente">No asistió</option>\n              </select>\n            </div>\n\n            <!-- Notas opcionales -->\n            <div>\n              <label class="form-label small fw-bold">Notas / Diseño (Opcional)</label>\n              <input type="text" id="apt-notes" class="form-control" placeholder="Ej. Efecto aura rosa, retiro previo..." />\n            </div>\n          </div>\n\n          <div class="modal-footer border-top" style="border-color: var(--ln-border) !important;">\n            <button type="button" class="btn btn-light rounded-3 fw-semibold" data-bs-dismiss="modal">Cancelar</button>\n            <button type="submit" class="btn btn-ln-primary px-4">\n              <i class="fas fa-check me-1"></i> Guardar Cita\n            </button>\n          </div>\n        </form>\n      </div>\n    </div>\n  </div>\n\n  <!-- MODAL 2: DEPARTAMENTO (CRUD) -->\n  <div class="modal fade" id="departmentModal" tabindex="-1" aria-hidden="true">\n    <div class="modal-dialog modal-dialog-centered">\n      <div class="modal-content rounded-4 border-0 shadow">\n        <div class="modal-header">\n          <h5 class="modal-title fw-bold" id="deptModalTitle">Departamento</h5>\n          <button type="button" class="btn-close" data-bs-dismiss="modal"></button>\n        </div>\n        <form onsubmit="saveDepartment(event)">\n          <div class="modal-body p-4">\n            <input type="hidden" id="dept-id" />\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Nombre del Departamento</label>\n              <input type="text" id="dept-name" class="form-control" required placeholder="Ej. Uñas Acrílicas & Gel" />\n            </div>\n            <div class="row g-2">\n              <div class="col-6">\n                <label class="form-label small fw-bold">Color</label>\n                <input type="color" id="dept-color" class="form-control form-control-color w-100" value="#be5a78" />\n              </div>\n              <div class="col-6">\n                <label class="form-label small fw-bold">Icono FontAwesome</label>\n                <select id="dept-icon" class="form-select">\n                  <option value="fa-hand-sparkles">Uñas / Manicura</option>\n                  <option value="fa-spa">Spa / Pedicura</option>\n                  <option value="fa-wand-magic-sparkles">Alaciado / Cabello</option>\n                  <option value="fa-eye">Pestañas / Cejas</option>\n                </select>\n              </div>\n            </div>\n          </div>\n          <div class="modal-footer">\n            <button type="button" class="btn btn-light rounded-3" data-bs-dismiss="modal">Cancelar</button>\n            <button type="submit" class="btn btn-ln-primary px-4">Guardar</button>\n          </div>\n        </form>\n      </div>\n    </div>\n  </div>\n\n  <!-- MODAL 3: PROCEDIMIENTO / CATEGORÍA (CRUD) -->\n  <div class="modal fade" id="procedureModal" tabindex="-1" aria-hidden="true">\n    <div class="modal-dialog modal-dialog-centered">\n      <div class="modal-content rounded-4 border-0 shadow">\n        <div class="modal-header">\n          <h5 class="modal-title fw-bold" id="procModalTitle">Procedimiento</h5>\n          <button type="button" class="btn-close" data-bs-dismiss="modal"></button>\n        </div>\n        <form onsubmit="saveProcedure(event)">\n          <div class="modal-body p-4">\n            <input type="hidden" id="proc-id" />\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Departamento</label>\n              <select id="proc-dept-id" class="form-select" required></select>\n            </div>\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Nombre del Procedimiento</label>\n              <input type="text" id="proc-name" class="form-control" required placeholder="Ej. Set Escultural + Gelish" />\n            </div>\n            <div class="row g-2">\n              <div class="col-6">\n                <label class="form-label small fw-bold">Duración (minutos)</label>\n                <select id="proc-duration" class="form-select">\n                  <option value="30">30 min</option>\n                  <option value="60" selected>60 min (1 hr)</option>\n                  <option value="90">90 min (1.5 hrs)</option>\n                  <option value="120">120 min (2 hrs)</option>\n                  <option value="180">180 min (3 hrs)</option>\n                </select>\n              </div>\n              <div class="col-6">\n                <label class="form-label small fw-bold">Precio ($ MXN)</label>\n                <input type="number" id="proc-price" min="0" step="0.01" class="form-control" placeholder="Opcional" />\n              </div>\n            </div>\n          </div>\n          <div class="modal-footer">\n            <button type="button" class="btn btn-light rounded-3" data-bs-dismiss="modal">Cancelar</button>\n            <button type="submit" class="btn btn-ln-primary px-4">Guardar</button>\n          </div>\n        </form>\n      </div>\n    </div>\n  </div>\n\n  <!-- MODAL 4: ESPECIALISTA / PERFIL (CRUD) -->\n  <div class="modal fade" id="specialistModal" tabindex="-1" aria-hidden="true">\n    <div class="modal-dialog modal-dialog-centered">\n      <div class="modal-content rounded-4 border-0 shadow">\n        <div class="modal-header">\n          <h5 class="modal-title fw-bold" id="specModalTitle">Perfil de Especialista</h5>\n          <button type="button" class="btn-close" data-bs-dismiss="modal"></button>\n        </div>\n        <form onsubmit="saveSpecialist(event)">\n          <div class="modal-body p-4">\n            <input type="hidden" id="spec-id" />\n            <div class="mb-3">\n              <label class="form-label small fw-bold">Nombre de la especialista</label>\n              <input type="text" id="spec-name" class="form-control" required placeholder="Ej. Lerch" />\n            </div>\n            <div class="row g-2 mb-3">\n              <div class="col-7">\n                <label class="form-label small fw-bold">Especialidad / Rol</label>\n                <input type="text" id="spec-role" class="form-control" required placeholder="Ej. Master Nail Artist" />\n              </div>\n              <div class="col-5">\n                <label class="form-label small fw-bold">Departamento</label>\n                <select id="spec-dept-id" class="form-select"></select>\n              </div>\n            </div>\n            <div class="d-flex align-items-center justify-content-between p-3 rounded-3 bg-light">\n              <div class="d-flex align-items-center gap-2">\n                <input type="color" id="spec-color" class="form-control form-control-color" value="#be5a78" />\n                <span class="small fw-bold">Color en agenda</span>\n              </div>\n              <div class="form-check form-switch">\n                <input class="form-check-input" type="checkbox" id="spec-active" checked />\n                <label class="form-check-label small fw-bold" for="spec-active">Activa</label>\n              </div>\n            </div>\n          </div>\n          <div class="modal-footer">\n            <button type="button" class="btn btn-light rounded-3" data-bs-dismiss="modal">Cancelar</button>\n            <button type="submit" class="btn btn-ln-primary px-4">Guardar Perfil</button>\n          </div>\n        </form>\n      </div>\n    </div>\n  </div>\n\n<div class="modal fade" id="person-modal" tabindex="-1">\n<div class="modal-dialog modal-dialog-centered"><form class="modal-content p-4" id="person-form">\n<h4 class="brand-serif">Datos del cliente</h4>\n<label class="my-2">Nombre<input id="person-name" class="form-control" required maxlength="120"></label>\n<label class="my-2">Teléfono<input type="tel" id="person-phone" class="form-control" required></label>\n<div class="d-flex gap-2 mt-3"><button type="button" class="btn btn-light" data-bs-dismiss="modal">Cancelar</button>\n<button class="btn btn-ln-primary">Guardar cliente</button></div>\n</form></div></div>\n  <!-- MODAL 6: CONFIRMACIÓN DE ELIMINACIÓN -->\n  <div class="modal fade" id="confirmDeleteModal" tabindex="-1" aria-hidden="true">\n    <div class="modal-dialog modal-dialog-centered modal-sm">\n      <div class="modal-content rounded-4 border-0 shadow text-center p-3">\n        <div class="modal-body">\n          <div class="rounded-circle bg-danger-subtle text-danger d-inline-flex align-items-center justify-content-center mb-3" style="width: 52px; height: 52px;">\n            <i class="fas fa-trash-can fs-4"></i>\n          </div>\n          <h6 class="fw-bold" id="confirm-delete-title">¿Eliminar registro?</h6>\n          <p class="small text-muted mb-4" id="confirm-delete-text">Esta acción no se puede deshacer.</p>\n          <div class="d-flex gap-2">\n            <button type="button" class="btn btn-light flex-fill rounded-3 fw-semibold" data-bs-dismiss="modal">Cancelar</button>\n            <button type="button" id="confirm-delete-btn" class="btn btn-danger flex-fill rounded-3 fw-semibold">Eliminar</button>\n          </div>\n        </div>\n      </div>\n    </div>\n  </div>\n\n  <!-- TOAST DE NOTIFICACIONES -->\n  <div class="toast-container position-fixed top-0 end-0 p-3" style="z-index: 1090;">\n    <div id="liveToast" class="toast align-items-center text-bg-dark border-0 rounded-4 shadow" role="alert" aria-live="assertive" aria-atomic="true">\n      <div class="d-flex">\n        <div class="toast-body fw-semibold small" id="toast-body-text">Listo</div>\n        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>\n      </div>\n    </div>\n  </div>\n';
// Control de sesión común para las ocho páginas.
const page = document.body.dataset.page;
const routes = {
  home: 'dashboard',
  calendar: 'calendario',
  appointments: 'citas',
  cash: 'caja',
  clients: 'clientes',
  catalog: 'servicios',
  settings: 'ajustes',
  team: 'equipo',
};
const titles = {
  home: 'Inicio',
  calendar: 'Calendario de citas',
  appointments: 'Todas las citas',
  cash: 'Caja',
  clients: 'Clientes',
  catalog: 'Servicios',
  settings: 'Ajustes del salón',
  team: 'Equipo',
};
let closing = false,
  mounted = false;
function go(file) {
  location.replace(new URL(file, location.href).href);
}
function stopListeners() {
  unsubscribeSnapshots.splice(0).forEach((fn) => fn());
}
function fail(err, step = 'Abrir la agenda') {
  if (closing) return;
  console.error(step, err);
  stopListeners();
  mounted = false;
  $id('main-app')?.classList.add('d-none');
  const code = err?.code || '';
  let detail =
    code === 'permission-denied'
      ? 'Firestore rechazó la consulta. Verifica las reglas publicadas y que el UID propietario coincida en las reglas y en lerch.js.'
      : code === 'unavailable'
        ? 'Firebase no está disponible. Revisa la conexión.'
        : err.message || 'Revisa tu configuración de Firebase.';
  $id('loading').hidden = false;
  $id('status').textContent = step + ' · ' + detail + (code ? ' (' + code + ')' : '');
  $id('retry').hidden = false;
  $id('leave').hidden = !currentUser;
  $id('spinner').hidden = true;
}
async function handleLogout() {
  closing = true;
  stopListeners();
  if ($id('main-app')) $id('main-app').classList.add('d-none');
  try {
    if (localStorage.lerchDevice)
      await Promise.race([unlinkDevice().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]);
    await fbAuth.signOut();
    go('index.html');
  } catch (err) {
    closing = false;
    fail(err, 'Cerrar sesión');
  }
}
async function handleAuthSubmit(event) {
  event.preventDefault();
  const submit = $id('auth-submit-btn');
  submit.disabled = true;
  $id('auth-error').hidden = true;
  submit.textContent = 'Iniciando sesión…';
  try {
    await fbAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
    await fbAuth.signInWithEmailAndPassword(val('auth-email').trim(), val('auth-password'));
    // El observador de Auth hace la redirección una vez confirmada la sesión.
  } catch (err) {
    const reasons = {
      'auth/invalid-credential': 'Verifica el correo y la contraseña.',
      'auth/invalid-login-credentials': 'Verifica el correo y la contraseña.',
      'auth/network-request-failed': 'Revisa tu conexión a internet.',
      'auth/too-many-requests': 'Espera unos minutos antes de intentar nuevamente.',
    };
    $id('auth-error').textContent =
      reasons[err.code] || 'No se pudo iniciar sesión. ' + (err.code || 'Revisa la conexión.');
    $id('auth-error').hidden = false;
    submit.disabled = false;
    submit.textContent = 'Ingresar';
  }
}
function refreshEntireUI() {
  if (!mounted) return;
  switch (page) {
    case 'home':
      overview();
      break;
    case 'calendar':
      populateFilterSelects();
      renderWeekStrip();
      renderMonthCalendar();
      renderDayAgenda();
      break;
    case 'appointments':
      renderAllAppointmentsList();
      drawExtras();
      break;
    case 'cash':
      drawCash();
      break;
    case 'clients':
      renderClients();
      break;
    case 'catalog':
      renderCatalogs();
      break;
    case 'team':
      renderSpecialists();

      renderAccess();
      drawExtras();
      break;
  }
}
function launchApp() {
  studio();
  const name =
    appState.specialists.find((x) => x.id === profile.specialist_id)?.name ||
    (profile.role!=='recepcionista' && currentUser.displayName) ||
    { admin: 'Administración', recepcionista: 'Gestión de citas', especialista: 'Especialista' }[profile.role];
  document.body.dataset.role = profile.role;
  $id('desktop-user-name').textContent = name;
  $id('desktop-user-email').textContent = profile.role==='recepcionista'?'':currentUser.email || '';
  $id('desktop-avatar').textContent = name.slice(0, 2).toUpperCase();
  $id('page-header-title').textContent = titles[page];
  document.querySelectorAll('[data-tab]').forEach((a) => {
    const tab = a.dataset.tab;
    a.classList.toggle('active', tab === page);
    if (tab === page) a.setAttribute('aria-current', 'page');
    if (!allowed(tab)) a.remove();
  });
  if (page === 'home') setVal('period-date', today());
  if (page === 'cash') setVal('cash-day', today());
  mounted = true;
  refreshEntireUI();
  $id('loading').hidden = true;
  $id('main-app').classList.remove('d-none');
  document.querySelector('.mobile-nav-item.active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  startFiveMinuteAlertMonitor();
}
function allowed(tab) {
  if (['catalog', 'team', 'settings'].includes(tab)) return admin();
  if (['clients', 'cash'].includes(tab)) return desk();
  return ['home', 'appointments', 'calendar'].includes(tab);
}
async function loadSession(user) {
  if (closing) return;
  if (page === 'login') {
    if (user) return go('dashboard.html');
    $id('loading').hidden = true;
    $id('auth-screen').classList.remove('d-none');
    $id('auth-submit-btn').disabled = false;
    doc('settings', 'portal')
      .get(sourceServer)
      .then((s) => {
        $id('request-public').hidden = !s.data()?.enabled;
      })
      .catch(() => {});
    return;
  }
  if (!user) return go('index.html');
  if (currentUser) {
    if (user.uid !== currentUser.uid) go('dashboard.html');
    return;
  }
  currentUser = user;
  let step = 'Verificar el perfil';
  const stage = (title) => {
    step = title;
    $id('status').textContent = title + '…';
  };
  let timer;
  try {
    const prepare = async () => {
      stage(step);
      if (user.uid === OWNER) profile = { role: 'admin' };
      else {
        const ref = accessRef().doc(user.uid);
        profile = (await ref.get(sourceServer)).data();
        if (
          !profile ||
          !['admin', 'recepcionista', 'especialista'].includes(profile.role) ||
          (profile.role === 'especialista' && !profile.specialist_id)
        )
          throw Error(
            'Esta cuenta no tiene acceso asignado. Solicita al administrador que vincule tu UID en Equipo. UID de esta sesión: ' +
              user.uid,
          );
        unsubscribeSnapshots.push(
          ref.onSnapshot(
            (s) => {
              if (
                !s.metadata.hasPendingWrites &&
                !s.metadata.fromCache &&
                (s.data()?.role !== profile.role || s.data()?.specialist_id !== profile.specialist_id)
              )
                go('dashboard.html');
            },
            (err) => fail(err, 'Verificar el perfil'),
          ),
        );
      }
      if (!allowed(page)) {
        go('dashboard.html');
        return false;
      }
      stage('Cargar ajustes del salón');
      Object.assign(pref, (await doc('settings', 'style').get(sourceServer)).data() || {});
      if (admin() && page === 'home') {
        stage('Comprobar el catálogo');
        await installCatalog();
      }
      stage('Cargar ' + titles[page]);
      await setupFirestoreListeners();
      return true;
    };
    if (
      await Promise.race([
        prepare(),
        new Promise((_, reject) => {
          timer = setTimeout(
            () =>
              reject(
                Error('La carga tardó más de 35 segundos. Comprueba tu conexión y vuelve a intentarlo.'),
              ),
            35000,
          );
        }),
      ])
    ) {
      if (!closing && !$id('retry').hidden) return;
      stage('Mostrar ' + titles[page]);
      if (!closing) launchApp();
    }
  } catch (err) {
    fail(err, step);
  } finally {
    clearTimeout(timer);
  }
}
window.addEventListener('unhandledrejection', (event) => syncError(event.reason));
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload();
});
window.addEventListener('pagehide', () => {
  if (page !== 'login') $id('main-app').classList.add('d-none');
});
function startPage() {
  try {
    if (page !== 'login') {
      const partial = $id('page-content');
      document.body.insertAdjacentHTML('beforeend', commonShell);
      $id('screen').replaceWith(partial.content.cloneNode(true));
    }
    document.body.insertAdjacentHTML('beforeend', commonDialogs);
    connect();
    fbAuth.onAuthStateChanged(loadSession, (err) => fail(err, 'Verificar la sesión'));
    if ('serviceWorker' in navigator && window.isSecureContext)
      navigator.serviceWorker.register('./lerch-sw.js').catch(console.warn);
  } catch (err) {
    fail(err, 'Iniciar la aplicación');
  }
}
startPage();

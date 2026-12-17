// Se actualiza la apertura heredada en memoria. Los siguientes cambios en Equipo se respetan.
function withOpening(schedule) {
  if (!schedule?.days || schedule.openingVersion === 31) return schedule;
  const days = {};
  for (const [index, day] of Object.entries(schedule.days)) {
    days[index] = {...day, start: '08:00'};
  }
  return {...schedule, days, openingVersion: 31};
}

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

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

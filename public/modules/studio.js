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
        '<a href="equipo.html#schedules-container">Editar horarios en Equipo</a>',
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

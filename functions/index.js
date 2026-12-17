const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');
const { getAuth } = require('firebase-admin/auth');
const { getMessaging } = require('firebase-admin/messaging');
const { getStorage } = require('firebase-admin/storage');
const { DateTime } = require('luxon');
const { createHash } = require('node:crypto');
const { gzipSync } = require('node:zlib');
initializeApp();
const OWNER = 'oWxTsfl9e3aRUkR7dLNceMiihVX2',
  zone = 'America/Mexico_City';
const db = getFirestore(),
  root = db.doc('lerch_nails/' + OWNER),
  members = db.collection('lerch_access');
const digest = (value) => createHash('sha256').update(value).digest('hex');
const now = () => DateTime.now().setZone(zone);
const roleFor = async (uid) => (uid === OWNER ? { role: 'admin' } : (await members.doc(uid).get()).data());
exports.studio = onCall({ maxInstances: 3 }, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Inicia sesión.');
  const user = await getAuth().getUser(uid);
  const profile = await roleFor(uid);
  if (user.disabled || !profile) throw new HttpsError('permission-denied', 'Sin acceso.');
  const { action, value, disabled } = request.data;
  if (typeof value !== 'string' || !value || value.length > 4096)
    throw new HttpsError('invalid-argument', 'Valor inválido.');
  if (['link', 'unlink'].includes(action)) {
    const ref = root.collection('devices').doc(digest(value));
    if (action === 'link') await ref.set({ uid, token: value, at: FieldValue.serverTimestamp() });
    else
      await db.runTransaction(async (tx) => {
        if ((await tx.get(ref)).data()?.uid === uid) tx.delete(ref);
      });
    return { ok: true };
  }
  if (profile.role !== 'admin') throw new HttpsError('permission-denied', 'Solo administración.');
  let target;
  if (action === 'create') {
    try {
      target = (await getAuth().createUser({ email: value })).uid;
    } catch {
      throw new HttpsError('invalid-argument', 'Revisa el correo o comprueba si la cuenta ya existe.');
    }
  } else if (
    action === 'toggle' &&
    typeof disabled === 'boolean' &&
    /^[\w-]{1,128}$/.test(value) &&
    value !== uid &&
    value !== OWNER
  ) {
    target = value;
    const role = await roleFor(target);
    if (role?.role === 'admin' && uid !== OWNER)
      throw new HttpsError('permission-denied', 'Requiere propietario.');
    const saved = root.collection('suspended').doc(target);
    if (disabled) {
      await db.runTransaction(async (tx) => {
        const x = await tx.get(members.doc(target));
        if (x.exists) {
          tx.set(saved, x.data());
          tx.delete(x.ref);
        }
      });
      await getAuth().updateUser(target, { disabled: true });
      await getAuth().revokeRefreshTokens(target);
    } else {
      const stored = (await saved.get()).data();
      if (stored?.role === 'admin' && uid !== OWNER)
        throw new HttpsError('permission-denied', 'Requiere propietario.');
      await getAuth().updateUser(target, { disabled: false });
      if (stored) {
        const b = db.batch();
        if (!role) b.set(members.doc(target), stored);
        b.delete(saved);
        await b.commit();
      }
    }
  } else throw new HttpsError('invalid-argument', 'Comprueba la acción y el UID.');
  await root
    .collection('audit')
    .add({
      actor: uid,
      target,
      action: action === 'create' ? 'Cuenta creada' : disabled ? 'Cuenta suspendida' : 'Cuenta activada',
      date: now().toISODate(),
      at: FieldValue.serverTimestamp(),
    });
  return { uid: target };
});
exports.avisos = onSchedule({ schedule: 'every 1 minutes', timeZone: zone, maxInstances: 1 }, async () => {
  const settings = (await root.doc('settings/style').get()).data();
  if (!settings?.vapid) return;
  const base = now(),
    lead = Number(settings.lead || 5),
    limit = base.plus({ minutes: lead });
  const devices = await root.collection('devices').get();
  if (devices.empty) return;
  const visits = await root
    .collection('appointments')
    .where('date', 'in', [...new Set([base.toISODate(), limit.toISODate()])])
    .get();
  for (const snap of visits.docs) {
    const a = snap.data(),
      start = DateTime.fromISO(a.date + 'T' + a.time, { zone });
    if (!['reservada', 'confirmada'].includes(a.status) || !start.isValid || start < base || start > limit)
      continue;
    const marker = root.collection('sent').doc(digest([snap.id, a.date, a.time, a.specialist_id].join('|')));
    if ((await marker.get()).exists) continue;
    const eligible = [];
    for (const d of devices.docs) {
      const { uid, token } = d.data(),
        r = await roleFor(uid);
      if (
        ['admin', 'recepcionista'].includes(r?.role) ||
        (r?.role === 'especialista' && r.specialist_id === a.specialist_id)
      )
        eligible.push({ token, ref: d.ref });
    }
    if (!eligible.length) continue;
    try {
      await marker.create({ date: a.date });
    } catch (err) {
      if (err.code === 6) continue;
      throw err;
    }
    try {
      for (let i = 0; i < eligible.length; i += 500) {
        const chunk = eligible.slice(i, i + 500);
        const res = await getMessaging().sendEachForMulticast({
          tokens: chunk.map((x) => x.token),
          notification: { title: 'Próxima cita', body: 'Revisa tu agenda de las ' + a.time },
          webpush: { notification: { tag: marker.id } },
        });
        for (const [j, item] of res.responses.entries())
          if (item.error?.code === 'messaging/registration-token-not-registered') await chunk[j].ref.delete();
      }
    } catch (err) {
      await marker.delete();
      throw err;
    }
  }
});
exports.respaldo = onSchedule(
  { schedule: '0 3 * * *', timeZone: zone, memory: '1GiB', timeoutSeconds: 540 },
  async () => {
    if (!process.env.BACKUP_BUCKET)
      throw new Error('Define BACKUP_BUCKET con un bucket privado para respaldos.');
    const bucket = getStorage().bucket(process.env.BACKUP_BUCKET),
      date = now().toISODate(),
      prefix = 'lerch-private/' + date + '/';
    const counts = {};
    for (const name of [
      'clients',
      'appointments',
      'settings',
      'specialists',
      'procedures',
      'departments',
      'plans',
      'blocks',
      'ledger',
      'registers',
      'files',
      'requests',
      'versions',
      'audit',
      'lerch_access',
      'suspended',
    ]) {
      const col = name === 'lerch_access' ? members : root.collection(name);
      let last = null,
        part = 0;
      counts[name] = 0;
      do {
        let query = col.orderBy('__name__').limit(50);
        if (last) query = query.startAfter(last);
        const page = await query.get();
        if (page.empty) break;
        await bucket
          .file(prefix + name + '-' + part++ + '.json.gz')
          .save(gzipSync(JSON.stringify(page.docs.map((x) => ({ id: x.id, data: x.data() })))), {
            contentType: 'application/gzip',
            resumable: false,
          });
        counts[name] += page.size;
        last = page.docs.at(-1);
      } while (last);
    }
    await bucket
      .file(prefix + 'manifest.json')
      .save(JSON.stringify({ date, counts }), { contentType: 'application/json' });
  },
);

'use strict';
const {initializeApp} = require('firebase-admin/app');
const {getFirestore, FieldPath} = require('firebase-admin/firestore');
const {getAuth} = require('firebase-admin/auth');
const {onSchedule} = require('firebase-functions/v2/scheduler');
const {defineSecret, defineString} = require('firebase-functions/params');
const {dueSlots, eligible, reserve, sendReminder} = require('./reminders');
initializeApp();
const db = getFirestore();
const secret = defineSecret('RESEND_API_KEY');
const from = defineString('REMINDER_FROM');

async function deliver(snapshot) {
  if (!dueSlots(snapshot.data(), Date.now()).length) return;
  const uid = snapshot.id;
  const ref = db.collection('deliveryReceipts').doc(uid);
  const initial = (await ref.get()).data();
  if (!reserve(initial, dueSlots(snapshot.data(), Date.now()), Date.now())) return;
  const user = await getAuth().getUser(uid);
  if (!eligible(user)) return;
  const claim = await db.runTransaction(async tx => {
    const schedule = (await tx.get(snapshot.ref)).data();
    const receipts = (await tx.get(ref)).data();
    const now = Date.now();
    const next = reserve(receipts, dueSlots(schedule, now), now);
    if (!next) return null;
    tx.set(ref, {entries:next.entries});
    return next;
  });
  if (!claim) return;
  // Retryable failures leave a short lease. Reuse the provider idempotency key.
  await sendReminder({uid, email:user.email, batch:claim.batch, from:from.value(), secret:secret.value()});
  await db.runTransaction(async tx => {
    const entries = (await tx.get(ref)).data().entries;
    for (const slot of claim.pending) {
      if (entries[slot]?.batch === claim.batch) entries[slot].sent = true;
    }
    tx.set(ref, {entries});
  });
}

exports.sendDueReminders = onSchedule({
  schedule:'every 1 minutes', timeZone:'UTC', region:'asia-south1',
  secrets:[secret], maxInstances:1, concurrency:1, timeoutSeconds:55
}, async () => {
  let cursor;
  let failed = 0;
  do {
    let query = db.collection('schedules').where('emailEnabled','==',true)
      .orderBy(FieldPath.documentId()).limit(50);
    if (cursor) query = query.startAfter(cursor);
    const page = await query.get();
    for (const snapshot of page.docs) {
      try { await deliver(snapshot); }
      catch (error) {
        failed++;
        console.error('Reminder failed', error.code || error.name);
      }
    }
    cursor = page.size === 50 ? page.docs[49] : null;
  } while (cursor);
  if (failed) throw new Error('Unsuccessful reminder checks: ' + failed);
});

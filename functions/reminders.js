'use strict';

const minute = 60000;
const appURL = 'https://ksk-22.github.io/SmartMedicineReminder/';

// Convert real minutes to the user's wall clock, including midnight and DST.
// A repeated local minute gets the same slot key on both passes.
function dueSlots(schedule, now) {
  if (!schedule?.emailEnabled || !Array.isArray(schedule.meds) ||
      typeof schedule.timeZone !== 'string' || !schedule.timeZone) return [];
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone:schedule.timeZone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'
  });
  const slots = new Set();
  const end = Math.floor(now / minute);
  for (let n = end - 9; n <= end; n++) {
    const parts = Object.fromEntries(formatter.formatToParts(n * minute).map(p => [p.type, p.value]));
    const day = [parts.year, parts.month, parts.day].join('-');
    const time = parts.hour + ':' + parts.minute;
    for (const med of schedule.meds) {
      if (!med || !/^[a-z0-9]{1,64}$/.test(med.id) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(med.start) || med.start > day ||
          !(med.repeat === 'Daily' || (med.repeat === 'Once' && day === med.start))) continue;
      const key = day + '_' + med.id;
      if (schedule.logs?.[key]) continue;
      const snooze = schedule.snoozes?.[key];
      if (snooze != null ? Math.floor(snooze / minute) === n : med.time === time) {
        slots.add(day + 'T' + time);
      }
    }
  }
  return [...slots];
}

function eligible(user) {
  return Boolean(user && !user.disabled && user.emailVerified && user.email);
}

// Shared receipt state is only accessible to the Admin SDK. Keep receipts bounded.
function reserve(state, slots, now) {
  const keep = Object.entries(state?.entries || {}).filter(([, r]) => now - r.at < 86400000);
  const entries = Object.fromEntries(keep);
  if (keep.length >= 24) return null;
  const pending = slots.filter(slot => !entries[slot] ||
    (!entries[slot].sent && now - entries[slot].at >= 120000));
  if (!pending.length) return null;
  const batch = entries[pending[0]]?.batch || pending[0];
  for (const slot of pending) entries[slot] = {at:now, sent:false, batch};
  return {entries, batch, pending};
}

async function sendReminder({uid, email, batch, from, secret}, request = fetch) {
  const response = await request('https://api.resend.com/emails', {
    method:'POST',
    headers:{
      Authorization:'Bearer ' + secret,
      'Content-Type':'application/json',
      'Idempotency-Key':'smartmeds/' + encodeURIComponent(uid) + '/' + batch
    },
    body:JSON.stringify({
      from, to:[email], subject:'SmartMeds reminder',
      text:'You have a scheduled reminder. Review your dashboard at ' + appURL +
        '\n\nYou opted in to SmartMeds demo emails. To turn them off, sign in and open Reminders.'
    }),
    signal:AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('Email provider returned ' + response.status);
}
module.exports = {dueSlots, eligible, reserve, sendReminder};

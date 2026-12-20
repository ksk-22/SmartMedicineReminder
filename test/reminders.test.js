'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {dueSlots, eligible, reserve, sendReminder} = require('../functions/reminders');
const med = {id:'a1', name:'Secret sample', dose:'Secret dose', start:'2026-12-19', time:'12:30', repeat:'Daily'};
const schedule = {meds:[med], timeZone:'Asia/Kolkata', emailEnabled:true};
const now = Date.parse('2026-12-20T07:00:00Z');
const slot = '2026-12-20T12:30';
const key = '2026-12-20_a1';
const due = (s,t=now) => dueSlots({...schedule,...s},t);

test('daily doses use local time and a bounded catch-up window', ()=>{
  assert.deepEqual(due({},now-1),[]);
  assert.deepEqual(due({}),[slot]);
  assert.deepEqual(due({},now+599999),[slot]);
  assert.deepEqual(due({},now+600000),[]);
  assert.deepEqual(due({emailEnabled:false}),[]);
  assert.deepEqual(due({meds:[{...med,start:'2026-12-21'}]}),[]);
});
test('one-time entries, logs and simultaneous reminders', ()=>{
  assert.deepEqual(due({meds:[{...med,repeat:'Once'}]}),[]);
  assert.deepEqual(due({meds:[{...med,repeat:'Once',start:'2026-12-20'}]}),[slot]);
  for (const status of ['Taken','Skipped']) assert.deepEqual(due({logs:{[key]:{status}}}),[]);
  assert.deepEqual(due({meds:[med,{...med,id:'b2'}]}),[slot]);
});
test('snooze replaces the original time', ()=>{
  const snoozes = {[key]:now+300000};
  assert.deepEqual(due({snoozes}),[]);
  assert.deepEqual(due({snoozes},now+300000),['2026-12-20T12:35']);
});
test('midnight catch-up and daylight saving fall-back', ()=>{
  assert.deepEqual(due({meds:[{...med,time:'23:59'}]},Date.parse('2026-12-20T18:31:00Z')),['2026-12-20T23:59']);
  for(const hour of ['05','06']) {
    assert.deepEqual(due({timeZone:'America/New_York',meds:[{...med,start:'2026-10-01',time:'01:30'}]},
      Date.parse('2026-11-01T'+hour+':30:00Z')),['2026-11-01T01:30']);
  }
});
test('only active users with verified addresses qualify', ()=>{
  const user={email:'demo@example.com',emailVerified:true};
  assert.equal(eligible(user),true);
  for (const u of [null,{}, {...user,disabled:true},{...user,emailVerified:false}]) assert.equal(eligible(u),false);
});
test('overlapping runs cannot reclaim a lease and retries keep the provider key',()=>{
  const a=reserve(null,[slot],now);
  assert.equal(reserve(a,[slot],now+60000),null);
  const retry=reserve(a,[slot],now+120000);
  assert.equal(retry.batch,a.batch);
  retry.entries[slot].sent=true;
  assert.equal(reserve(retry,[slot],now+480000),null);
  assert.equal(reserve(retry,[slot],now+86400001+120000).batch,slot);
});
test('provider receives a generic message with a stable key and failures propagate', async ()=>{
  const args={uid:'test',email:'demo@example.com',batch:slot,from:'hello@example.com',secret:'fake'};
  await sendReminder(args,async(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    assert.equal(options.headers['Idempotency-Key'],'smartmeds/test/'+slot);
    const body=JSON.parse(options.body);
    assert.deepEqual(body.to,[args.email]);
    assert.ok(!options.body.includes('Secret') && !options.body.includes('fake'));
    return {ok:true};
  });
  await assert.rejects(sendReminder(args,async()=>({ok:false,status:429})),/429/);
});

'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=file=>fs.readFileSync(file,'utf8');
const context=vm.createContext({});
const app=source('docs/app.js');
vm.runInContext(app.slice(app.indexOf('const pad ='),app.indexOf('const longDate'))+source('docs/push.js')+source('timer/Code.gs'),context);
const now=Date.parse('2026-12-29T07:00:00Z');
const schedule={meds:[{id:'a',time:'12:31',repeat:'Daily',start:'2026-12-29'}],logs:{},snoozes:{}};
const queue=record=>context.reminderQueue(record,now,'Asia/Kolkata');
test('registered zone, rolling window, skips, snooze and duplicate times',()=>{
  assert.equal(queue(schedule).times.length,28);
  assert.equal(queue(schedule).next,now+60000);
  assert.equal(queue({...schedule,meds:[...schedule.meds,...schedule.meds]}).times.length,28);
  assert.equal(queue({...schedule,logs:{'2026-12-29_a':{status:'Skipped'}}}).times.length,27);
  assert.equal(queue({...schedule,snoozes:{'2026-12-29_a':now+600000}}).next,now+600000);
  assert.equal(queue({...schedule,meds:[]}).times.length,0);
});
test('private timer catches up briefly, retries failures and drops expired tokens',()=>{
  const requests=[];
  const entry=()=>({name:'pushDevices/owner',updateTime:'version',fields:{
    token:{stringValue:'dummy'},until:{integerValue:String(now+86400000)},
    times:{arrayValue:{values:[now-300000,now-60000,now,now+60000].map(t=>({integerValue:String(t)}))}}}});
  context.request_=(url,method,body)=>{requests.push({url,method,body});return {};};
  context.processDevice_(entry(),now);
  assert.equal(requests.length,2);
  assert.equal(requests[0].body.message.data.kind,'smartmeds-due');
  assert.equal(requests[1].body.fields.next.integerValue,String(now+60000));
  assert.match(requests[1].url,/currentDocument.updateTime=version/);
  requests.length=0;context.processDevice_(entry(),now+360000);
  assert.deepEqual(requests.map(r=>r.method),['patch']);
  requests.length=0;
  context.request_=(_,method)=>{requests.push(method);throw Error('transient');};
  assert.throws(()=>context.processDevice_(entry(),now));
  assert.deepEqual(requests,['post']);
  requests.length=0;context.request_=(_,method)=>{requests.push(method);return null;};
  context.processDevice_(entry(),now);
  assert.deepEqual(requests,['post','delete']);
});

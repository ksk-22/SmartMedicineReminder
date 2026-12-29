// Run only against a fresh local demo-smartmeds project. No external messages.
'use strict';
const assert = require('node:assert/strict');
const project = 'demo-smartmeds';
assert.equal(process.env.GCLOUD_PROJECT,project);
for (const name of ['FIRESTORE_EMULATOR_HOST','FIREBASE_AUTH_EMULATOR_HOST']) {
  assert.match(process.env[name]||'', /^(127\.0\.0\.1|localhost):\d+$/);
}
process.env.RESEND_API_KEY='fake-for-local-test';
process.env.REMINDER_FROM='demo@example.com';
const {sendDueReminders} = require('../functions');
const fromFunctions = require('node:module').createRequire(require.resolve('../functions'));
const {getAuth} = fromFunctions('firebase-admin/auth');
const {getFirestore} = fromFunctions('firebase-admin/firestore');
const db=getFirestore();
const auth=getAuth();
const host='http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST;
const root='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+project+'/databases/(default)/documents/';
async function run() {
  const email='first@example.com';
  const password='emulator-local-only';
  const owner=await auth.createUser({email,password,emailVerified:true});
  const other=await auth.createUser({email:'second@example.com',password,emailVerified:true});
  const pending=await auth.createUser({email:'pending@example.com',password});
  async function token(user) {
    const resp=await fetch(host+'/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email:user.email,password,returnSecureToken:true})
    });
    assert.ok(resp.ok);
    return (await resp.json()).idToken;
  }
  const path='schedules/'+owner.uid;
  const [mine,theirs,unverified]=await Promise.all([owner,other,pending].map(token));
  const call=async (id,path,fields) => (await fetch(root+path,{
    method:fields?'PATCH':'GET',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json'},
    body:fields?JSON.stringify({fields}):undefined
  })).status;
  const fields={name:{stringValue:'Test'},meds:{arrayValue:{values:[]}},logs:{mapValue:{fields:{}}},
    snoozes:{mapValue:{fields:{}}},revision:{integerValue:'1'},timeZone:{stringValue:'UTC'},emailEnabled:{booleanValue:false}};
  assert.equal(await call(unverified,'schedules/'+pending.uid,fields),403);
  assert.equal(await call(mine,path,fields),200);
  assert.equal(await call(mine,path),200);
  assert.equal(await call(theirs,path),403);
  assert.equal(await call(theirs,path,fields),403);
  assert.equal(await call(mine,path,fields),403);
  assert.equal(await call(mine,'deliveryReceipts/'+owner.uid,fields),403);
  const device='pushDevices/'+owner.uid;
  const optIn={token:{stringValue:'x'.repeat(120)},times:{arrayValue:{values:[]}},
    zone:{stringValue:'Asia/Kolkata'},next:{integerValue:'42'},until:{integerValue:'43'},
    binding:{stringValue:'x'.repeat(36)}};
  assert.equal(await call(mine,device,optIn),200);
  assert.equal(await call(mine,device),200);
  assert.equal(await call(theirs,device),403);
  assert.equal(await call(theirs,device,optIn),403);
  assert.equal(await call(unverified,'pushDevices/'+pending.uid,optIn),403);
  assert.equal(await call(mine,device,{...optIn,extra:{stringValue:'x'}}),403);
  assert.equal(await call(mine,'pushConfig/current',optIn),403);
  const remove=async id=>(await fetch(root+device,{method:'DELETE',headers:{Authorization:'Bearer '+id}})).status;
  assert.equal(await remove(theirs),403);
  assert.equal(await remove(mine),200);
  console.log('Passed push enrollment, verified ownership, revocation and timer isolation.');
  const link='familyLinks/example';
  const invite={owner:{stringValue:owner.uid},sender:{stringValue:owner.email},
    target:{stringValue:other.email},member:{stringValue:''},recipient:{stringValue:''},
    since:{integerValue:'0'},alerts:{booleanValue:true},reports:{booleanValue:false},
    events:{arrayValue:{values:[]}},summary:{stringValue:''},updatedAt:{integerValue:'0'}};
  const third=await token(await auth.createUser({email:'third@example.com',password,emailVerified:true}));
  assert.equal(await call(mine,link,invite),200);
  const canList=async (id,field,value)=>{
    const res=await fetch(root.slice(0,-1)+':runQuery',{
      method:'POST',headers:{Authorization:'Bearer '+id,'Content-Type':'application/json'},
      body:JSON.stringify({structuredQuery:{from:[{collectionId:'familyLinks'}],
        where:{fieldFilter:{field:{fieldPath:field},op:'EQUAL',value:{stringValue:value}}}}})
    });
    return res.status;
  };
  assert.equal(await canList(mine,'owner',owner.uid),200);
  assert.equal(await canList(theirs,'target',other.email),200);
  assert.equal(await canList(third,'target',other.email),403);
  assert.equal(await call(third,link),403);
  assert.equal(await call(unverified,link),403);
  const accepted={...invite,target:{stringValue:''},member:{stringValue:other.uid},
    recipient:{stringValue:other.email},since:{integerValue:String(Date.now())}};
  assert.equal(await call(mine,link,accepted),403);
  assert.equal(await call(theirs,link,accepted),200);
  assert.equal(await canList(theirs,'member',other.uid),200);
  assert.equal(await call(theirs,link,{...accepted,reports:{booleanValue:true}}),403);
  assert.equal(await call(mine,link,{...accepted,summary:{stringValue:'private'}}),403);
  assert.equal(await call(mine,link,{...accepted,reports:{booleanValue:true},summary:{stringValue:'Shared'}}),200);
  assert.equal(await call(theirs,link),200);
  assert.equal(await call(theirs,path),403);
  assert.equal((await fetch(root+link,{method:'DELETE',headers:{Authorization:'Bearer '+mine}})).status,200);
  assert.equal(await call(theirs,link),403);
  console.log('Passed family consent, permissions, isolation and revocation.');
  const iso=new Date().toISOString();
  await db.doc(path).update({emailEnabled:true,meds:[
    {id:'abc',name:'Hidden',time:iso.slice(11,16),repeat:'Daily',start:iso.slice(0,10)}
  ]});
  const original=global.fetch;
  let count=0;
  global.fetch=async (url,options)=>{
    if (url!=='https://api.resend.com/emails') {
      assert.ok(['localhost','127.0.0.1'].includes(new URL(url).hostname));
      return original(url,options);
    }
    count++;
    assert.deepEqual(JSON.parse(options.body).to,[email]);
    assert.ok(!options.body.includes('Hidden'));
    return {ok:true};
  };
  try {
    await sendDueReminders.run({});
    await sendDueReminders.run({});
    assert.equal(count,1);
  } finally {global.fetch=original;}
  console.log('Passed: verified access, account isolation, revision checks, protected receipts, one simulated delivery across two scheduler runs.');
}
run().then(()=>process.exit(0)).catch(e=>{console.error(e);process.exit(1);});

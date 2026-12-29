// Only times and an opaque browser registration are sent to the private timer.
function reminderQueue(record, now=Date.now(), zone=Intl.DateTimeFormat().resolvedOptions().timeZone){
  // Resolve wall-clock times in the registered phone's zone, even for edits from another PC.
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
  const wall=t=>{
    const p=Object.fromEntries(fmt.formatToParts(t).map(x=>[x.type,x.value]));
    return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute+':'+p.second;
  };
  const instant=local=>{
    const target=Date.parse(local+'Z');
    let t=target;
    for(let i=0;i<3;i++){
      const offset=Date.parse(wall(t)+'Z')-target;
      if(!offset)break;
      t-=offset;
    }
    return t;
  };
  const first=wall(now).slice(0,10), slots=new Set();
  for(let i=0;i<28;i++){
    const day=shift(first,i);
    for(const m of record.meds){
      const key=day+'_'+m.id;
      if(m.start>day || (m.repeat==='Once'&&m.start!==day) || record.logs[key])continue;
      const t=record.snoozes[key]||instant(day+'T'+m.time);
      if(t>now)slots.add(t);
    }
  }
  const times=[...slots].sort((a,b)=>a-b);
  const until=instant(shift(first,28)+'T00:00');
  return {times,next:times[0]||until,until,zone};
}

const backgroundPush=(()=>{
  const key='smartmeds-push-id';
  const local=()=>localStorage.getItem(key);
  let current, api, owner, generation=0;
  const enrolled=()=>Boolean(current && current.binding===local() && current.until>Date.now());
  const supported=()=>window.isSecureContext && 'Notification' in window &&
    'serviceWorker' in navigator && 'PushManager' in window;
  const permission=()=>supported() && Notification.permission==='granted';
  function reset(){
    generation++;api=null;owner=null;current=null;
  }
  async function bind(service,uid){
    reset();
    const version=generation;
    try{
      const entry=await service.pushStatus(uid);
      if(generation!==version)return;
      api=service;owner=uid;current=entry;
      if(enrolled() && permission() && current.until-Date.now()<7*86400000 &&
         current.zone===Intl.DateTimeFormat().resolvedOptions().timeZone){
        await service.renew(uid,current.binding);
      }
    }catch{/* Older projects can still use open-app and calendar alerts. */}
  }
  async function panel(){
    const box=document.querySelector('#background-push');
    if(!box)return;
    const version=generation;
    if(!account.active()){
      box.textContent='Sign in with a verified account to check background push availability.';
      return;
    }
    try{
      const [config,entry]=await Promise.all([api.pushConfig(),api.pushStatus(owner)]);
      if(version!==generation||!box.isConnected)return;
      current=entry;
      const ready=config?.key && Date.now()-config.heartbeat<20*60000;
      const here=enrolled();
      const status=!supported()?'Use a supported browser. On iPhone, add SmartMeds to your Home Screen and open it there.':
        !ready?'Background push is unavailable. Use calendar alerts for now.':
        !permission()&&here?'Allow notifications in device settings, then reconnect.':
        here?'This device is registered through '+longDate(iso(new Date(entry.until-1)))+' ('+esc(entry.zone)+').':
        entry?'A previous registration exists. Connecting here replaces it.':'Get generic alerts even with the app closed.';
      box.innerHTML='<b>Background reminders</b><p>'+status+'</p>'+
        (ready&&supported()?'<small>One device per account. Save 28 days of reminder times in this device’s time zone. Reconnect after travel. Alerts continue after closing the app.</small>'+
        action('push-on',here?'Reconnect device':'Enable background alerts','bell','btn outline'):'')+
        (entry?action('push-off','Disconnect registered device','','textbtn'):'');
      box.querySelector('[data-act=push-on]')?.addEventListener('click',()=>enable(config.key,box));
      box.querySelector('[data-act=push-off]')?.addEventListener('click',async()=>{
        try{await disconnect(true);await panel();}catch{problem('Could not confirm disconnection. Check your connection and try again.');}
      });
    }catch{box.textContent='Background push is unavailable. Calendar alerts still work.';}
  }
  async function messaging(){
    const sdk=await import('https://www.gstatic.com/firebasejs/13.5.1/firebase-messaging.js');
    return {...sdk,client:sdk.getMessaging(api.app)};
  }
  async function enable(vapidKey,box){
    const version=generation;
    try{
      box.querySelectorAll('button').forEach(b=>b.disabled=true);
      if(await Notification.requestPermission()!=='granted')throw Error();
      const registration=await navigator.serviceWorker.getRegistration();
      if(!registration?.active || version!==generation)throw Error();
      const sdk=await messaging();
      // Rotate the subscription before moving this browser to another account.
      if(local()&&current?.binding!==local())await sdk.deleteToken(sdk.client);
      const token=await sdk.getToken(sdk.client,{vapidKey,serviceWorkerRegistration:registration});
      if(!token||version!==generation)throw Error();
      const binding=crypto.randomUUID();
      const prior=local();
      localStorage.setItem(key,binding);
      try{await api.enroll(owner,{binding,token});}
      catch(e){if(prior)localStorage.setItem(key,prior);else localStorage.removeItem(key);throw e;}
      if(version===generation)await panel();
    }catch{if(box.isConnected)problem('Registration failed. Check notification permissions and your connection.');}
    finally{box.querySelectorAll('button').forEach(b=>b.disabled=false);}
  }
  async function disconnect(all=false){
    if(!api)return;
    const binding=local();
    if(!all&&!binding)return;
    const removed=await api.disconnect(owner,all?null:binding);
    if(removed===binding && binding){
      localStorage.removeItem(key);
      try{const sdk=await messaging();await sdk.deleteToken(sdk.client);}catch{}
    }
    current=null;
  }
  return {bind,reset,panel,disconnect};
})();

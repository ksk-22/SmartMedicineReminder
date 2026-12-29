// Private Apps Script. Never deploy as a web app or log registrations.
const PROJECT='smartmedicinereminder-b7e87';
const ROOT='https://firestore.googleapis.com/v1/projects/'+PROJECT+'/databases/(default)/documents';
const FCM='https://fcm.googleapis.com/v1/projects/'+PROJECT+'/messages:send';
function request_(url,method,body){
  const options={method,headers:{Authorization:'Bearer '+ScriptApp.getOAuthToken()},muteHttpExceptions:true};
  if(body){options.contentType='application/json';options.payload=JSON.stringify(body);}
  const response=UrlFetchApp.fetch(url,options);
  const code=response.getResponseCode();
  if(code===200)return JSON.parse(response.getContentText());
  if(url===FCM && code===404 && JSON.parse(response.getContentText()).error?.details?.some(d=>d.errorCode==='UNREGISTERED'))return null;
  if(url.startsWith(ROOT+'/pushDevices/') && [400,404,409,412].includes(code))return null;
  throw Error((url===FCM?'Messaging':'Firestore')+' returned '+code);
}
function publish_(key,heartbeat){
  request_(ROOT+'/pushConfig/current','patch',{fields:{
    key:{stringValue:key},heartbeat:{integerValue:String(heartbeat)}
  }});
}
function install(){
  const key=PropertiesService.getScriptProperties().getProperty('VAPID_PUBLIC_KEY');
  if(!/^B[\w-]{86}$/.test(key||''))throw Error('Set the Firebase Web Push public key first.');
  // Validate the same query used by the timer before publishing availability.
  due_(Date.now());
  removeTimer_();
  ScriptApp.newTrigger('poll').timeBased().everyMinutes(1).create();
  publish_(key,Date.now());
}
function removeTimer_(){
  for(const trigger of ScriptApp.getProjectTriggers()){
    if(trigger.getHandlerFunction()==='poll')ScriptApp.deleteTrigger(trigger);
  }
}
function stop(){
  removeTimer_();publish_('',0);
}
function due_(now){
  return request_(ROOT+':runQuery','post',{structuredQuery:{
    from:[{collectionId:'pushDevices'}],
    where:{fieldFilter:{field:{fieldPath:'next'},op:'LESS_THAN_OR_EQUAL',value:{integerValue:String(now)}}},
    orderBy:[{field:{fieldPath:'next'},direction:'ASCENDING'}],limit:10
  }}).filter(row=>row.document).map(row=>row.document);
}
function processDevice_(doc,now){
  const fields=doc.fields, uid=doc.name.split('/').pop();
  const ref=ROOT+'/pushDevices/'+encodeURIComponent(uid)+'?currentDocument.updateTime='+encodeURIComponent(doc.updateTime);
  const until=Number(fields.until.integerValue);
  const times=(fields.times.arrayValue?.values||[]).map(v=>Number(v.integerValue)).filter(t=>Number.isSafeInteger(t)&&t<=until);
  const remaining=times.filter(t=>t>now).sort((a,b)=>a-b);
  const due=times.filter(t=>t<=now&&now-t<300000);
  if(due.length && now<until){
    const ttl=Math.max(1,300-Math.floor((now-Math.max(...due))/1000));
    const result=request_(FCM,'post',{message:{
      token:fields.token.stringValue,data:{kind:'smartmeds-due'},
      webpush:{headers:{Urgency:'high',TTL:String(ttl),Topic:'smartmeds'}}
    }});
    if(!result){request_(ref,'delete');return;}
  }
  if(now>=until){request_(ref,'delete');return;}
  // Compare updateTime to avoid replacing a concurrent schedule edit or revocation.
  request_(ref,'patch',{fields:{...fields,times:{arrayValue:{values:remaining.map(t=>({integerValue:String(t)}))}},
    next:{integerValue:String(remaining[0]||until)}}});
}
function poll(){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return;
  try{
    const now=Date.now(), props=PropertiesService.getScriptProperties();
    let failures=0;
    for(const doc of due_(now)){
      try{processDevice_(doc,now);}catch{failures++;}
    }
    if(failures)throw Error('Delivery or receipt failed. Pending alerts retry for up to five minutes.');
    if(now-Number(props.getProperty('heartbeat')||0)>600000){
      publish_(props.getProperty('VAPID_PUBLIC_KEY'),now);
      props.setProperty('heartbeat',String(now));
    }
  }finally{lock.releaseLock();}
}

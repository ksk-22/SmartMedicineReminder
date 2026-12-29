// This module loads only when the owner has configured a Firebase project.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut, sendEmailVerification,
  sendPasswordResetEmail, browserSessionPersistence, setPersistence
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore, getDocFromServer, doc, onSnapshot, runTransaction, collection, query, where, addDoc, deleteDoc, updateDoc
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

export async function connect(config, changed) {
  const app = initializeApp({messagingSenderId:config.appId.split(':')[1],...config});
  const auth = getAuth(app);
  await setPersistence(auth, browserSessionPersistence);
  const db = getFirestore(app);
  const record = uid => doc(db, 'schedules', uid);
  const device=uid=>doc(db,'pushDevices',uid);
  let pushRules=false;
  onAuthStateChanged(auth, changed);
  return {
    app,
    async pushStatus(uid){
      const snapshot=await getDocFromServer(device(uid));
      pushRules=true;
      return snapshot.data();
    },
    pushConfig:async ()=>(await getDocFromServer(doc(db,'pushConfig','current'))).data(),
    enroll:(uid,registration)=>runTransaction(db,async tx=>{
      const schedule=(await tx.get(record(uid))).data();
      tx.set(device(uid),{...registration,...reminderQueue(schedule||{meds:[]})});
    }),
    renew:(uid,binding)=>runTransaction(db,async tx=>{
      const ref=device(uid);
      const entry=(await tx.get(ref)).data();
      const schedule=(await tx.get(record(uid))).data();
      if(entry?.binding===binding && schedule)tx.update(ref,reminderQueue(schedule));
    }),
    disconnect:(uid,binding)=>runTransaction(db,async tx=>{
      const ref=device(uid),entry=(await tx.get(ref)).data();
      if(!entry || (binding && entry.binding!==binding))return null;
      tx.delete(ref);return entry.binding;
    }),
    family: user=>familyService(db,user),
    register: (email, password) => createUserWithEmailAndPassword(auth, email, password),
    login: (email, password) => signInWithEmailAndPassword(auth, email, password),
    reset: email => sendPasswordResetEmail(auth, email),
    verify: () => sendEmailVerification(auth.currentUser),
    async refresh() {
      const user = auth.currentUser;
      await user.reload();
      await user.getIdToken(true);
      if (user.emailVerified) changed(user);
      return user.emailVerified;
    },
    logout: () => signOut(auth),
    watch(uid, receive, fail) {
      return onSnapshot(record(uid), {includeMetadataChanges:true}, snapshot => {
        if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) {
          receive(snapshot.data());
        }
      }, fail);
    },
    async write(uid, previous, next) {
      const ref = record(uid);
      return runTransaction(db, async tx => {
        if (auth.currentUser?.uid !== uid) throw new Error('Session ended');
        const snapshot = await tx.get(ref);
        if ((snapshot.data()?.revision ?? 0) !== previous) {
          throw new Error('conflict');
        }
        if(pushRules){
          const entry=(await tx.get(device(uid))).data();
          if(entry)tx.update(device(uid),reminderQueue(next,Date.now(),entry.zone));
        }
        tx.set(ref, {...next, revision:previous + 1});
      });
    }
  };
}

// Each accepted relationship has its own aggregate feed. Never grant access to schedules.
function familyService(db,user){
  const uid=user.uid, email=user.email;
  const collectionRef=collection(db,'familyLinks');
  const ref=id=>doc(collectionRef,id);
  let refresh=()=>{};
  function watch(receive,fail,snapshot){
    const buckets=[[],[],[]];
    const inflight=new Set();
    let stopped=false;
    const stops=['owner','target','member'].map((field,i)=>
      onSnapshot(query(collectionRef,where(field,'==',i===1?email:uid)),{includeMetadataChanges:true},result=>{
        if(stopped||result.metadata.hasPendingWrites||result.metadata.fromCache)return;
        buckets[i]=result.docs.map(d=>({...d.data(),id:d.id,mine:i===0}));
        receive(buckets.flat());
        refresh();
      },()=>{if(!stopped)fail();}));
    refresh=()=>{
      if(stopped||account.busy()||!account.active()||account.profileId()!==uid)return;
      for(const link of buckets[0]){
        if(!link.since||inflight.has(link.id))continue;
        const next=snapshot(link);
        if(link.summary===next.summary && link.events.length===next.events.length &&
          next.events.every((e,i)=>link.events[i].at===e.at&&link.events[i].state===e.state))continue;
        inflight.add(link.id);
        runTransaction(db,async tx=>{
          const d=(await tx.get(ref(link.id))).data();
          if(stopped||!d||d.since!==link.since||d.alerts!==link.alerts||d.reports!==link.reports)return;
          tx.update(ref(link.id),{...next,updatedAt:Date.now()});
        }).catch(()=>{if(!stopped)fail();}).finally(()=>inflight.delete(link.id));
      }
    };
    const timer=setInterval(refresh,30000);
    document.addEventListener('smartmeds:saved',refresh);
    return ()=>{stopped=true;stops.forEach(stop=>stop());clearInterval(timer);document.removeEventListener('smartmeds:saved',refresh);};
  }
  async function change(verb,{id,target,alerts,reports}){
    if(verb==='invite'){
      if(!target||target===email.toLowerCase())throw Error('Invalid recipient');
      return addDoc(collectionRef,{owner:uid,sender:email,target,member:'',recipient:'',
        since:0,alerts,reports,events:[],summary:'',updatedAt:0});
    }
    if(verb==='remove')return deleteDoc(ref(id));
    if(verb==='accept')return updateDoc(ref(id),{target:'',member:uid,recipient:email,since:Date.now()});
    if(verb==='permissions')return updateDoc(ref(id),{alerts,reports,events:[],summary:'',updatedAt:0});
    throw Error('Unknown request');
  }
  return {watch,change};
}

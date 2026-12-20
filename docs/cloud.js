// This module loads only when the owner has configured a Firebase project.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import {
  getAuth, onAuthStateChanged, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut, sendEmailVerification,
  sendPasswordResetEmail, browserSessionPersistence, setPersistence
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import {
  getFirestore, doc, onSnapshot, runTransaction
} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';

export async function connect(config, changed) {
  const app = initializeApp(config);
  const auth = getAuth(app);
  await setPersistence(auth, browserSessionPersistence);
  const db = getFirestore(app);
  const record = uid => doc(db, 'schedules', uid);
  onAuthStateChanged(auth, changed);
  return {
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
        tx.set(ref, {...next, revision:previous + 1});
      });
    }
  };
}

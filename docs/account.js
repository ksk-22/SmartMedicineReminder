'use strict';
// Guest data never enters a cloud schedule. Cloud data stays in memory on this device.
const account = (() => {
  const settings = window.SMARTMEDS_CONFIG || {};
  const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
  const blank = () => ({name:'Friend', meds:[], logs:{}, snoozes:{}, emailEnabled:false, timeZone:zone(), revision:0});
  let service, user, stop, confirmed, saving = false, generation = 0;
  const active = () => Boolean(user?.emailVerified && confirmed);
  const status = text => { $('#storage').textContent = text; };
  const emailAvailable = () => active() && settings.emailService;
  const button = () => $('#signin');

  function accountForm(mode='login') {
    const register = mode === 'register', reset = mode === 'reset';
    const label = register ? 'Create account' : reset ? 'Send reset link' : 'Sign in';
    modal(reset?'Reset password':label, `
      <p class="hint">${reset?'Enter your account email.':'Sync your schedule across devices. Demo entries stay in this browser.'}</p>
      <label>Email address<input name="email" type="email" required autocomplete="email" maxlength="254"></label>
      ${reset?'':`<label>Password<input type="password" name="password" required minlength="${register?8:1}" autocomplete="${register?'new-password':'current-password'}" placeholder="${register?'At least 8 characters':'Password'}"></label>`}
      <div class="accountlinks">${register||reset?action('login','Back to sign in','','textbtn'):
        action('register','Create account','','textbtn')+action('recover','Forgot password?','','textbtn')}</div>
    `,label, async ({email,password})=>{
      const submit = dialog.querySelector('[type=submit]');
      submit.disabled = true;
      try {
        if (reset) {
          await service.reset(email.trim());
          dialog.close();
          toast('If this account exists, check your email for a reset link.');
        } else if (register) {
          await service.register(email.trim(),password);
          await service.verify();
          toast('Check your inbox for a verification link.');
        } else await service.login(email.trim(),password);
      } catch (err) {
        const message = {
          'auth/network-request-failed':'Connection failed. Try again.',
          'auth/weak-password':'Choose a stronger password.',
          'auth/too-many-requests':'Too many requests. Please try again later.',
          'auth/operation-not-allowed':'Email sign-in has not been enabled for this project.'
        }[err.code] || (user ? 'Could not send verification. Please try again.' :
          'Could not complete the request. Check your details or reset your password.');
        if (dialog.open) problem(message);
      } finally { submit.disabled = false; }
    });
  }

  function verification() {
    modal('Verify your email',`<p>Open the verification link sent to <strong>${esc(user.email)}</strong>, then return here.</p>
      ${action('refresh-user','I verified my email','','btn primary')}
      ${action('verify','Resend verification link','','btn outline')}
      ${action('logout','Sign out','','textbtn')}`);
  }
  function cloudProblem() {
    modal('Schedule unavailable',`<p>Check your connection and Firebase setup. Your guest schedule is still separate.</p>
      ${action('retry','Retry','','btn primary')}${action('logout','Sign out','','textbtn')}`);
  }

  function valid(record) {
    const validMed = m => m && /^[a-z0-9]{1,64}$/.test(m.id) && typeof m.id==='string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(m.start) && /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) &&
      ['Daily','Once'].includes(m.repeat) && types.includes(m.type) && colors.includes(m.color) &&
      ['name','dose','notes','time','start'].every(k=>typeof m[k]==='string');
    return typeof record.name === 'string' && record.name.trim() &&
      Number.isInteger(record.revision) && Array.isArray(record.meds) && record.meds.every(validMed) &&
      record.logs && record.snoozes && Object.values(record.snoozes).every(Number.isFinite) &&
      Object.entries(record.logs).every(([k,l])=>l && validMed(l.med) && Number.isFinite(l.at) &&
        ['Taken','Skipped'].includes(l.status) && /^\d{4}-\d{2}-\d{2}$/.test(l.day) && k===l.day+'_'+l.med.id);
  }

  function show(record, local={}) {
    confirmed = structuredClone(record);
    data = {...structuredClone(record), sent:local.sent || {}, notifications:Boolean(local.notifications)};
    day = day || today();
    status(record.emailEnabled?'Synced · Email on':'Synced');
    render();
  }

  function session(next) {
    backgroundPush.reset();
    family.bind(null);
    const token = ++generation;
    stop?.();
    stop = null;
    confirmed = null;
    saving = false;
    user = next;
    dialog.close();
    dialog.innerHTML = '';
    closeMenu();
    day=today(); filter='All doses';
    data=load();
    render();
    $('#mode').textContent='Demo mode';
    button().hidden=false;
    button().textContent=user ? 'Account' : 'Sign in';
    if (!user) {save(); return;}
    if (!user.emailVerified) {verification(); return;}
    status('Connecting…');
    const failed = () => {
      if (token !== generation) return;
      ++generation;
      stop?.();
      confirmed=null;
      saving=false;
      data=load();
      $('#mode').textContent='Demo mode';
      render();
      family.bind(null);
      status('Sync unavailable');
      cloudProblem();
    };
    stop = service.watch(user.uid, record => {
      if (token!==generation) return;
      record = record || blank();
      if (!valid(record)) return failed();
      const initial=!confirmed;
      if (!initial && record.revision <= confirmed.revision) return;
      if (!initial && saving) { confirmed=structuredClone(record); return; }
      dialog.close();
      closeMenu();
      button().hidden=true;
      $('#mode').textContent='Cloud account';
      const preferences=initial?{}:data;
      if(initial){
        try {preferences.notifications=localStorage.getItem('smartmeds-alerts-'+user.uid)==='true';} catch {}
      }
      show(record, preferences);
      if(initial){family.bind(service.family(user));backgroundPush.bind(service,user.uid);}
      else document.dispatchEvent(new Event('smartmeds:saved'));
      if (!initial) toast('Schedule updated from another device.');
    },failed);
  }

  async function commit(message) {
    if (saving || !active()) return;
    const token=generation, revision=confirmed.revision;
    const {name,meds,logs,snoozes,emailEnabled,timeZone}=data;
    const value=structuredClone({name,meds,logs,snoozes,emailEnabled,timeZone});
    for (const k of Object.keys(value.snoozes)) if (k.slice(0,10)<today()) delete value.snoozes[k];
    saving=true;
    status('Saving…');
    render();
    try {
      await service.write(user.uid,revision,value);
      if (token!==generation) return;
      show(confirmed.revision>revision+1 ? confirmed : {...value,revision:revision+1}, data);
      toast(message);
    } catch (err) {
      if (token!==generation) return;
      show(confirmed,data);
      status('Change not saved');
      toast(err.message==='conflict'?'Another device changed this schedule. Review the latest version and try again.':'Could not save to the cloud. Change reverted.');
    } finally { if (token===generation) {
        saving=false;
        document.dispatchEvent(new Event('smartmeds:saved'));
      } }
  }

  function emailPanel() {
    if (!emailAvailable()) return '';
    const changeZone = data.emailEnabled && data.timeZone!==zone();
    return `<div class="emailpanel"><strong>Email reminders · ${data.emailEnabled?'On':'Off'}</strong>
      <p class="hint">Send a generic reminder to ${esc(user.email)} through Resend, even with the page closed. Time zone: ${esc(data.emailEnabled?data.timeZone:zone())}.</p>
      ${action('toggle-email',data.emailEnabled?'Turn off emails':'Enable email reminders','bell','btn outline')}
      ${changeZone?action('zone','Use '+esc(zone()),'clock','textbtn'):''}</div>`;
  }

  function profileInfo() {
    if (active()) return `<p class="hint">Signed in as ${esc(user.email)}. Use fictional data only. Signing out leaves your cloud schedule and email preferences in place.</p>
      ${action('logout','Sign out','','textbtn')}`;
    return `<p class="hint">This demo schedule stays in this browser. Use fictional data only.</p>
      ${action('reset','Reset demo data','reset','textbtn danger')}`;
  }

  async function handle(act) {
    try {
      switch(act) {
        case 'login':return !user?accountForm():user.emailVerified?cloudProblem():verification();
        case 'register':return accountForm('register');
        case 'recover':return accountForm('reset');
        case 'logout':await backgroundPush.disconnect();return await service.logout();
        case 'retry':return session(user);
        case 'verify':
          await service.verify();
          return problem('Check your inbox for a new verification link.');
        case 'refresh-user':
          if (!await service.refresh()) problem('The address is still unverified. Open the link in your email first.');
          return;
        case 'toggle-email':
          if (!emailAvailable()) return;
          data.emailEnabled=!data.emailEnabled;
          data.timeZone=zone();
          return finish(data.emailEnabled?'Email reminders enabled':'Email reminders disabled');
        case 'zone':
          if (!emailAvailable()) return;
          data.timeZone=zone();
          return finish('Reminder time zone updated');
      }
    } catch { if(dialog.open) problem('Unable to complete that action. Please try again.'); }
  }

  async function init() {
    if (!settings.firebase?.projectId) return;
    try {
      const {connect}=await import('./cloud.js');
      // Wait for the service reference before processing the initial auth state.
      const ready=connect(settings.firebase, async u=>{await ready; session(u);});
      service=await ready;
    } catch { toast('Cloud connection unavailable. Guest demo is still available.'); }
  }
  return {profileId:()=>active()?user.uid:"guest", init, active, commit, handle, profileInfo, emailPanel, busy:()=>saving};
})();

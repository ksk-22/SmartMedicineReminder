'use strict';
// Implements the same account interface as the Firebase client.
const account = (() => {
  const boot = JSON.parse(document.querySelector('#boot').textContent);
  const device = 'smartmeds-local-' + boot.uid;
  let revision = boot.revision, saving = false, due = {};
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  let confirmed = structuredClone(boot.state);

  function initial() {
    let prefs = {};
    try { prefs = JSON.parse(localStorage.getItem(device)) || {}; } catch {}
    return {...structuredClone(confirmed), sent:prefs.sent || {}, notifications:!!prefs.notifications};
  }
  function saveDevice(state) {
    try {
      localStorage.setItem(device, JSON.stringify({sent:state.sent, notifications:state.notifications}));
    } catch { /* Notifications still work in this tab. */ }
  }
  async function api(path, method='GET', payload) {
    const response = await fetch(path, {
      method, headers:{'Content-Type':'application/json', 'X-CSRF-Token':boot.token},
      body:JSON.stringify(payload), redirect:'error'
    });
    if ([403,409].includes(response.status)) {
      if (response.status === 409) {
        sessionStorage.setItem('smartmeds-conflict','1');
      }
      location.reload();
      throw Error('Session changed. Refreshing.');
    }
    if (!response.ok) throw Error('Request failed.');
    if (response.status !== 204) return response.json();
  }
  async function commit(message) {
    saving = true;
    $('#storage').textContent = 'Saving…';
    const {sent, notifications, ...state} = data;
    try {
      const result = await api('/api/state', 'PUT', {revision, state});
      revision = result.revision;
      confirmed = structuredClone(state);
      due = {};
      saveDevice(data);
      $('#storage').textContent = 'Saved in SQLite';
      toast(message);
    } catch {
      data = initial();
      $('#storage').textContent = 'Change not saved · refresh to retry';
      toast('Could not save. Check the server and refresh.');
    } finally {
      saving = false;
      render();
    }
  }
  async function poll() {
    if (saving) return;
    const before = revision;
    try {
      const result = await api('/api/due');
      if (saving || revision !== before) return;
      if (result.uid !== boot.uid || result.revision !== revision) {
        if (!dialog.open) location.reload();
        else $('#storage').textContent = 'Changed in another tab · refresh before editing';
        return;
      }
      due = result.due;
      if ($('#storage').textContent.startsWith('Offline')) $('#storage').textContent = 'Saved in SQLite';
      tick();
    } catch {
      $('#storage').textContent = 'Offline or signed out · refresh';
    }
  }
  async function report() {
    try {
      const result = await api('/api/insights');
      const patterns = Object.entries(result.patterns).map(([period,[taken,n]]) =>
        '<li>'+esc(period)+' · '+taken+' of '+n+' logged as taken</li>').join('');
      modal('Weekly report', `
        <p>${esc(result.summary)}</p>
        <img class="plot" alt="Dose counts for the last seven days" src="/api/week.png">
        <a class="textbtn" href="/api/week.png" download="SmartMeds-week.png">Download chart</a>
        <h3>Previous 56 days</h3>
        ${patterns?'<ul>'+patterns+'</ul>':'<p>No previous logs yet.</p>'}
        <h3>Next reminder</h3><p>${esc(result.estimate)}</p>
        <p class="hint">Experimental estimate from time of day and weekend patterns. Unlogged doses are excluded from training. Use only fictional data. Never use this to make medication decisions.</p>`);
    } catch { toast('Report unavailable. Refresh and try again.'); }
  }
  function assistant() {
    modal('Reminder assistant', `
      <p class="hint">Local command matching for schedules only. Try “next dose”, “weekly report”, “add a reminder” or “list medicines”.</p>
      <label>Message<input name="message" autocomplete="off" required maxlength="160" placeholder="What is due?"></label>
      <div class="answer" role="status"></div>`, 'Ask', async ({message})=>{
      const box = $('.answer');
      box.textContent = 'Checking…';
      try {
        const result = await api('/api/ask', 'POST', {message});
        box.textContent = result.text;
        if (result.action === 'add') box.insertAdjacentHTML('beforeend',action('add','Open form','plus','textbtn'));
        if (result.action === 'medicines') box.insertAdjacentHTML('beforeend',action('open-list','Open medicines','medicines','textbtn'));
      } catch { box.textContent = 'Could not reach the server.'; }
    });
  }
  function handle(act) {
    if (act === 'report') report();
    if (act === 'ask') assistant();
    if (act === 'open-list') {dialog.close();location.hash='medicines';}
    if (act === 'signout') api('/logout','POST').then(()=>location.replace('/login'))
      .catch(()=>problem('Could not sign out. Refresh and retry.'));
  }
  function init() {
    $('#mode').textContent = 'Local account';
    $('#storage').textContent = 'Saved in SQLite';
    $('#utilities').innerHTML = `<button data-act="report" aria-label="Weekly report" title="Weekly report">${icon('report',18)}<span>Weekly report</span></button>
      <button data-act="ask" aria-label="Assistant" title="Assistant">${icon('assistant',18)}<span>Assistant</span></button>`;
    async function analytics(){
      const output=$('#analysis-result');
      if(!output)return;
      output.textContent='Checking your log…';
      $('#analysis-tools').innerHTML=action('report','Weekly report','report','btn primary');
      try {
        const result=await api('/api/insights');
        output.textContent=result.estimate;
      } catch { output.textContent='Could not load the estimate. Check your connection.'; }
    }
    document.addEventListener('smartmeds:analytics',analytics);
    analytics();
    if (browserZone !== data.timeZone) {
      // Times follow the browser. Clear old snoozes only on explicit confirmation.
      modal('Time zone changed', '<p>Switch to '+esc(browserZone)+'? Scheduled clock times stay the same. Existing snoozes will be cleared. Sign out to keep the previous zone.</p>'+action('signout','Sign out','','textbtn'),
        'Switch zone',()=>{data.timeZone=browserZone;data.snoozes={};finish('Time zone updated');});
    }
    if (sessionStorage.getItem('smartmeds-conflict')) {
      sessionStorage.removeItem('smartmeds-conflict');
      toast('Newer changes loaded. Please repeat your last edit.');
    }
    poll();
    setInterval(poll, 10000);
    window.addEventListener('pageshow', e=>{if(e.persisted) location.reload();});
  }
  return {initial, saveDevice, commit, init, handle, ready:r=>due[r.k]===r.due,
    active:()=>true, busy:()=>saving, profileId:()=>device, emailPanel:()=>'',
    profileInfo:()=>action('signout','Sign out','','textbtn')};
})();

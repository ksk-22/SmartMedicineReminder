'use strict';
const ui = (() => {
  let weekly = false, weeksBack = 0, pendingDay = null;
  const themeKey = 'smartmeds-theme';
  const avatarKey = () => 'smartmeds-avatar-' + account.profileId();
  const fallback = new Map();
  const read = key => {
    if(fallback.has(key))return fallback.get(key);
    try { return localStorage.getItem(key); } catch { return null; }
  };
  const remember = (key, value) => {
    try { localStorage.setItem(key,value); fallback.delete(key); }
    catch { fallback.set(key,value); }
  };
  const system = matchMedia('(prefers-color-scheme: dark)');
  const glyphs = {
    moon:'<path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z"/>',
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>'
  };
  function applyTheme() {
    const dark = (read(themeKey) || (system.matches?'dark':'light')) === 'dark';
    document.documentElement.dataset.theme = dark?'dark':'light';
    const button=document.querySelector('#theme');
    button.title = dark?'Switch to light mode':'Switch to dark mode';
    button.setAttribute('aria-label',button.title);
    button.innerHTML='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true">'+glyphs[dark?'sun':'moon']+'</svg>';
  }
  applyTheme();
  system.addEventListener('change',applyTheme);
  window.addEventListener('storage',e=>{
    if(e.key===themeKey)applyTheme();
    if(e.key===avatarKey())drawAvatar();
  });

  // Original vector avatars keep profile images off external servers.
  const faces = {
    Initials: '',
    Bear: '<g fill="#af6a40"><circle cx="14" cy="17" r="9"/><circle cx="46" cy="17" r="9"/></g><g fill="#ffc18a"><circle cx="14" cy="17" r="5"/><circle cx="46" cy="17" r="5"/></g><ellipse cx="30" cy="34" rx="23" ry="20" fill="#d58c51"/><ellipse cx="30" cy="40" rx="11" ry="9" fill="#ffdfb5"/>',
    Cat: '<path d="M9 30L8 9Q8 5 23 17Q30 15 37 17Q52 5 52 9L51 30Q58 52 30 53Q2 52 9 30Z" fill="#ffae55"/><path d="M26 16l4 9 4-9M7 34l10 3-8 3m44-6-10 3 8 3" fill="#dd7127"/><ellipse cx="30" cy="42" rx="12" ry="9" fill="#fff2dd"/>',
    Panda: '<g fill="#30405c"><circle cx="14" cy="17" r="10"/><circle cx="46" cy="17" r="10"/></g><ellipse cx="30" cy="34" rx="24" ry="21" fill="white"/><g fill="#41506d"><ellipse cx="20" cy="33" rx="7" ry="8"/><ellipse cx="40" cy="33" rx="7" ry="8"/></g><path d="M22 33h.1M38 33h.1" stroke="white" stroke-width="8" stroke-linecap="round"/>',
    Bunny: '<ellipse cx="20" cy="17" rx="7" ry="16" fill="white"/><ellipse cx="40" cy="17" rx="7" ry="16" fill="white"/><path d="M20 8v12M40 8v12" stroke="#f399a9" stroke-width="6" stroke-linecap="round"/><ellipse cx="30" cy="36" rx="22" ry="19" fill="white"/><path d="M16 40h3m22 0h3" stroke="#ffacba" stroke-width="5" stroke-linecap="round"/>'
  };
  function avatar(choice, name) {
    if (!Object.hasOwn(faces,choice) || choice==='Initials') {
      const letters=name.trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('');
      return esc(letters.toUpperCase());
    }
    return `<svg viewBox="0 0 60 60" aria-hidden="true">${faces[choice]}
      <g fill="#202c42"><circle cx="22" cy="33" r="2.6"/><circle cx="38" cy="33" r="2.6"/><ellipse cx="30" cy="39" rx="3.2" ry="2.2"/></g>
      <path d="M26 43q2 2 4-1 2 3 4 1" fill="none" stroke="#202c42" stroke-width="1.6" stroke-linecap="round"/></svg>`;
  }
  function drawAvatar() {
    const choice=read(avatarKey())||'Initials';
    $('.avatar').dataset.face=choice;
    $('.avatar').innerHTML=avatar(choice,data.name);
  }
  function avatarForm() {
    const current=read(avatarKey())||'Initials';
    return `<fieldset class="avatars"><legend>Avatar on this device</legend><div>${Object.keys(faces).map(face=>
      `<label title="${face}"><input type="radio" name="face" aria-label="${face}" value="${face}" ${face===current?'checked':''}>
        <span class="avatar" data-face="${face}">${avatar(face,data.name)}</span></label>`).join('')}</div></fieldset>`;
  }
  const saveAvatar = choice => { if(Object.hasOwn(faces,choice))remember(avatarKey(),choice); };

  const shortDate = d => dateFrom(d).toLocaleDateString('en-US',{month:'short',day:'numeric'});
  const weekday = d => dateFrom(d).toLocaleDateString('en-US',{weekday:'short'});
  function calendar() {
    const start = shift(day,-((dateFrom(day).getDay()+6)%7));
    const days = Array.from({length:7},(_,i)=>shift(start,i));
    const arrow = (direction,label,n) => `<button class="icon" data-act="week-jump" data-key="${n}" aria-label="${label}" ${shift(day,n)<'1900-01-01'||shift(day,n)>'9999-12-31'?'disabled':''}>${icon(direction,18)}</button>`;
    return `<div class="weekstrip" role="group" aria-label="Weekly calendar">
      ${arrow('left','Previous week',-7)}
      ${days.map(d=>{
        const rows=schedule(d);
        const complete=rows.length && rows.every(r=>r.status==='Taken');
        return `<button class="daycell" data-act="select-day" data-key="${d}" aria-pressed="${day===d}"
          ${d===today()?'aria-current="date"':''} ${d<'1900-01-01'||d>'9999-12-31'?'disabled':''}
          aria-label="${longDate(d)}, ${rows.length} scheduled${complete?', all taken':''}" title="${longDate(d)}">
          <span>${weekday(d)}</span><strong>${Number(d.slice(-2))}</strong><i class="${complete?'done':rows.length?'planned':''}"></i>
        </button>`;
      }).join('')}
      ${arrow('right','Next week',7)}
    </div>`;
  }
  function progressHeader() {
    return `<div class="progressheader"><h2>${weekly?'Adherence':'Daily progress'}</h2><div class="segment" role="group" aria-label="Progress period">
      <button data-act="period" data-key="day" aria-pressed="${!weekly}">Today</button>
      <button data-act="period" data-key="week" aria-pressed="${weekly}">Week</button></div></div>`;
  }

  function chart(compact=false) {
    const end = shift(today(), compact?0:-weeksBack*7);
    const {days,total}=weekReport.weekly(end);
    const taken=days.reduce((n,d)=>n+d.taken,0);
    const skipped=days.reduce((n,d)=>n+d.skipped,0);
    const unlogged=total-taken-skipped;
    const summary=total?`<b>${Math.round(taken*100/total)}%</b> · ${taken} of ${total} taken`:'No doses due';
    const bars=days.map(d=>{
      const label=longDate(d.date)+', '+(d.total?d.taken+' taken, '+d.skipped+' skipped, '+(d.total-d.taken-d.skipped)+' unlogged':'No doses due');
      return `<button class="bar" data-act="chart-day" data-key="${d.date}" title="${label}" aria-label="${label}">
        <span>${d.total?d.taken+'/'+d.total:'–'}</span>
        <i class="${d.total?'has-logs':''}"><em style="height:${d.total?100*d.taken/d.total:0}%"></em>${!compact&&d.skipped?`<em class="skip-fill" style="height:${100*d.skipped/d.total}%"></em>`:''}</i>
        <span>${weekday(d.date)}</span></button>`;
    }).join('');
    const range=shortDate(days[0].date)+' – '+shortDate(end)+(end.slice(0,4)!==today().slice(0,4)?', '+end.slice(0,4):'');
    const chartBody=`<div class="chartstats"><span>${summary}</span><span>${range}</span></div><div class="bars">${bars}</div>`;
    if(compact)return `<div class="compactchart">${chartBody}${weekReport.button(end)}</div>`;
    return `<section class="panel chartpanel"><div class="panelhead"><h2>Weekly adherence</h2>
      <div class="dates">
      <button class="icon" data-act="chart-back" aria-label="Earlier week">${icon('left',18)}</button>
      <button class="datebtn" data-act="chart-now" ${weeksBack===0?'disabled':''}>Last 7 days</button>
      <button class="icon" data-act="chart-next" aria-label="Later week" ${weeksBack===0?'disabled':''}>${icon('right',18)}</button>
      </div></div>
      <div class="chart-legend"><span>${taken} taken</span><span>${skipped} skipped</span><span>${unlogged} unlogged</span></div>
      ${chartBody}
      <div class="week-foot"><p>Includes doses already due or logged. Select a bar to view that day’s schedule.</p>
      ${weekReport.button(end)}</div></section>`;
  }

  function center(rows) {
    const pending=rows.filter(r=>!data.logs[r.k]);
    const due=pending.filter(r=>r.due<=Date.now());
    const upcoming=pending.filter(r=>!due.includes(r));
    const recent=Object.values(data.logs).sort((a,b)=>b.at-a.at).slice(0,4);
    function group(title,items,isDue=false) {
      if(!items.length)return '';
      return `<section><h3>${title}</h3>${items.map(r=>`<div class="feeditem">
        ${medIcon(r.med)}<div><strong>${esc(r.med.name)}</strong>
        <small>${timeText(r.time)} · ${esc(r.med.dose)}${data.snoozes[r.k]?' · Snoozed':''}</small></div>
        ${isDue?`<div class="quick">
          <button data-act="take" class="icon" data-key="${esc(r.k)}" aria-label="Mark ${esc(r.med.name)} as taken" title="Mark as taken">${icon('check')}</button>
          <button data-act="snooze" class="icon" data-key="${esc(r.k)}" aria-label="Snooze ${esc(r.med.name)}" title="Snooze">${icon('snooze')}</button></div>`:''}
        </div>`).join('')}</section>`;
    }
    return `<div id="feed">
      ${due.some(r=>data.sent[r.k]!==-1)?action('read','Mark all as read','check','textbtn'):''}
      ${group('Due now',due,true)}${group('Later today',upcoming)}
      ${pending.length?'':'<p class="hint">No pending doses today.</p>'}
      ${recent.length?`<section><h3>Recent activity</h3>${recent.map(log=>`<div class="feeditem">
        ${medIcon(log.med)}<div><strong>${esc(log.med.name)}</strong><small>${shortDate(log.day)} · ${timeText(log.med.time)}</small></div>
        ${status(log.status)}</div>`).join('')}</section>`:''}
    </div>`;
  }
  function updateBadge() {
    const rows=schedule(today());
    const count=rows.filter(r=>!data.logs[r.k]&&r.due<=Date.now()&&data.sent[r.k]!==-1).length;
    const bell=$('#alerts');
    bell.dataset.count=count?String(count):'';
    bell.title=count?count+' unread reminders':'Notifications';
    if(dialog.open && $('#feed')) $('#feed').outerHTML=center(rows);
  }
  function handle(act,k) {
    switch(act) {
      case 'theme': {
        const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
        remember(themeKey,next);
        applyTheme();
        break;
      }
      case 'read':
        for(const r of schedule(today()))if(!data.logs[r.k]&&r.due<=Date.now())data.sent[r.k]=-1;
        save();renderNotices();break;
      case 'period':
        weekly=k==='week';render();$('.segment [aria-pressed=true]').focus({preventScroll:true});break;
      case 'share-week':weekReport.preview(k);break;
      case 'chart-back':weeksBack++;render();break;
      case 'chart-next':weeksBack=Math.max(0,weeksBack-1);render();break;
      case 'chart-now':weeksBack=0;render();break;
      case 'chart-day':
        if(page!=='dashboard'){pendingDay=k;location.hash='dashboard';break;}
        select(k,true);break;
      case 'week-jump':select(shift(day,Number(k)));break;
      case 'select-day':select(k);break;
      default:return false;
    }
    return true;
  }
  function select(date,scroll=false) {
    day=date;
    if(scroll)filter='All doses';
    render();
    if(scroll) $('.schedule').scrollIntoView({block:'start'});
    else document.querySelector('.daycell[aria-pressed=true]')?.focus({preventScroll:true});
  }
  function navigate() {
    weeksBack=0;
    if(pendingDay){select(pendingDay,true);pendingDay=null;}
    else {render();window.scrollTo(0,0);}
  }
  return {avatarForm,saveAvatar,drawAvatar,chart,calendar,center,updateBadge,progressHeader,weekly:()=>weekly,handle,navigate};
})();

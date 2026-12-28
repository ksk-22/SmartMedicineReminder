'use strict';
const $ = selector => document.querySelector(selector);
const shapes = {
  analytics:'<path d="M3 3v18h18M8 16v-4m5 4V5m5 11V8"/>',
  assistant:'<path d="M20 14a4 4 0 0 1-4 4H9l-6 4V7a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4zM8 9h7m-7 4h4"/>',
  settings:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  report:'<path d="M5 3h10l4 4v14H5zM9 16h6m-6-4h6m-6-4h2"/>',

  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  medicines:'<path d="m4 12 8-8a5.65 5.65 0 0 1 8 8l-8 8a5.65 5.65 0 0 1-8-8Zm4-4 8 8"/>',
  history:'<path d="M3 4v5h5M3.6 9A9 9 0 1 1 3 14m9-7v5l3 2"/>',
  bell:'<path d="M18 9a6 6 0 0 0-12 0c0 6-3 6-3 8h18c0-2-3-2-3-8m-8 11a2.5 2.5 0 0 0 4 0"/>',
  down:'<path d="m6 9 6 6 6-6"/>', left:'<path d="m15 6-6 6 6 6"/>',right:'<path d="m9 6 6 6-6 6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18"/>',
  plus:'<path d="M5 12h14M12 5v14"/>', check:'<path d="m4.5 12 5 5 10-10"/>',
  taken:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  snooze:'<circle cx="12" cy="13" r="8"/><path d="m3 5 3-2m12 0 3 2M6 19l-1 2m13-2 1 2M10 10.5h4l-4 5h4"/>',
  more:'<path d="M5 12h.1M12 12h.1M19 12h.1" stroke-width="3.6"/>',
  close:'<path d="m6 6 12 12m0-12L6 18"/>',skip:'<path d="m5 5 10 7-10 7zM19 5v14"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7"/>',
  edit:'<path d="m4 15-1 6 6-1L21 8l-5-5zM13 6l5 5"/>',
  reset:'<path d="M3 4v5h5M3.6 9A9 9 0 1 1 3 14"/>',
  filter:'<path d="M3 7h5m4 0h9M3 17h9m4 0h5"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>',
  chart:'<path d="M4 20v-6m7 6V4m7 16V9" stroke-width="3"/>',
  github:'<path d="M9 21c-5 1.5-5-2-7-2.5m13 4v-4a3.5 3.5 0 0 0-1-2.7c3.4-.4 7-1.6 7-7.2A5.6 5.6 0 0 0 19.5 5a5 5 0 0 0-.2-3.5S18 1 15 3a13 13 0 0 0-6 0C6 1 4.7 1.5 4.7 1.5A5 5 0 0 0 4.5 5 5.6 5.6 0 0 0 3 8.6c0 5.6 3.6 6.8 7 7.2A3.5 3.5 0 0 0 9 18.5v4"/>'
};
shapes.family='<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1M15 5a3.5 3.5 0 0 1 0 7m2 2a6 6 0 0 1 5 6"/>';
const icon = (name,size=20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name]}</svg>`;
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad = n => String(n).padStart(2,'0');
const iso = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
const today = () => iso(new Date());
const dateFrom = day => new Date(day+'T12:00');
function shift(day,n) {
  const d=dateFrom(day);
  d.setDate(d.getDate()+n);
  return iso(d);
}
const longDate = day => dateFrom(day).toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'});
const clock = mins => pad(Math.floor(mins/60))+':'+pad(mins%60);
const timeText = time => (Number(time.slice(0,2))%12||12)+time.slice(2)+(Number(time.slice(0,2))<12?' AM':' PM');
const key = 'smartmeds-demo-v1';
const colors = ['gold','rose','blue','purple','green','peach'];
const types = ['Tablet','Capsule','Softgel','Liquid','Injection','Other'];
const pages = {dashboard:'Dashboard',medicines:'My medicines',history:'History',analytics:'Analytics'};
const id = () => Date.now().toString(36)+Math.random().toString(36).slice(2,9);
function samples(){
  const d=new Date(), now=d.getHours()*60+d.getMinutes();
  const next=Math.min(1438,Math.ceil((now+20)/30)*30);
  const start=shift(today(),-2);
  const meds=[
    ['Vitamin D3','1 tablet','Tablet','gold',Math.min(480,30*Math.floor(now*.66/30)),'After breakfast'],
    ['Vitamin B12','1 capsule','Capsule','rose',Math.min(600,30*Math.floor(now*.85/30)),'With food'],
    ['Omega-3','1 capsule','Capsule','blue',next,'After food'],
    ['Magnesium','1 tablet','Tablet','purple',Math.min(1439,Math.max(1200,next+90)),'Before bed']
  ].map(([name,dose,type,color,m,notes])=>({id:id(),name,dose,type,color,time:clock(m),notes,start,repeat:'Daily'}));
  const logs={};
  for(let i=2;i>=0;i--){
    const day=shift(today(),-i);
    meds.slice(0,i?4:2).forEach((m,j)=>{
      logs[day+'_'+m.id]={day,med:{...m},status:i===2&&j===3?'Skipped':'Taken',at:+new Date(day+'T'+m.time)};
    });
  }
  return {meds,logs,snoozes:{},sent:{},notifications:false,name:'Alex Rao'};
}
let temporary=false;
function load(){
  if(account.initial) return account.initial();
  try {
    const saved=JSON.parse(localStorage.getItem(key));
    if(saved && Array.isArray(saved.meds) && saved.logs && saved.snoozes && saved.sent) return saved;
  } catch { temporary=true; }
  return samples();
}
let data=load(), day=today(), filter='All doses', page='dashboard', current=today(), lastHour=new Date().getHours();
function save(){
  if(account.saveDevice) return account.saveDevice(data);
  if(account.active()) {
    try {localStorage.setItem('smartmeds-alerts-'+account.profileId(),String(data.notifications));} catch {}
    return;
  }
  try { localStorage.setItem(key,JSON.stringify(data)); }
  catch {temporary=true;}
  $('#storage').textContent=temporary?'Session only · storage unavailable':'Saved in this browser';
}
save();
function schedule(date){
  const rows=[];
  for(const m of data.meds){
    const k=date+'_'+m.id;
    if(m.start>date || (m.repeat==='Once'&&m.start!==date) || data.logs[k]) continue;
    const due=data.snoozes[k]||+new Date(date+'T'+m.time);
    const d=new Date(due);
    rows.push({med:m,k,day:date,due,time:clock(d.getHours()*60+d.getMinutes()),status:'Upcoming'});
  }
  for(const [k,l] of Object.entries(data.logs)){
    if(l.day===date) rows.push({...l,k,time:l.med.time,due:+new Date(date+'T'+l.med.time)});
  }
  rows.sort((a,b)=>a.due-b.due);
  const pending=rows.filter(r=>r.status==='Upcoming');
  if(date===today() && pending.length) pending[0].status='Next up';
  if(date<today()) pending.forEach(r=>r.status='Unlogged');
  return rows;
}
function medIcon(m){
  const i=colors.indexOf(m.color);
  const shape={Capsule:'capsule',Tablet:'tablet',Softgel:'gel',Liquid:'liquid',Injection:'injection',Other:'other'}[m.type]||'other';
  return `<span class="medicon c${i}" aria-hidden="true"><i class="${shape}"></i></span>`;
}
function status(label){
  const state=label.split(' ')[0].toLowerCase();
  const glyph={Due:'clock',Taken:'taken',Skipped:'skip','Next up':'clock',Upcoming:'clock',Unlogged:'history'}[label];
  return `<span class="tag ${state}">${icon(glyph,16)}${label}</span>`;
}
function row(r,mode='schedule'){
  const m=r.med;
  const detail=mode==='medicines'?m.repeat==='Daily'?'Daily':longDate(m.start):m.notes;
  const time=mode==='history'?new Date(r.at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}):timeText(r.time);
  const menu=mode==='history'?'historic':mode==='medicines'?'manage':'dose';
  const k=r.k||m.id;
  return `<div class="row ${mode}">
    <button class="identity" data-act="${menu}" data-key="${esc(k)}">
    ${medIcon(m)}<span class="description"><strong>${esc(m.name)}</strong><small>${esc(m.dose)}${detail?' <b>·</b> '+esc(detail):''}</small></span></button>
    <div class="time">${icon('clock',17)}${esc(time)}</div>
    <div class="state">${mode==='medicines'?`<button class="textbtn" data-act="edit" data-key="${m.id}">${icon('edit',16)}Edit</button>`:status(r.status)}</div>
    <button class="icon" aria-label="Options for ${esc(m.name)}" data-act="${menu}" data-key="${esc(k)}">${icon('more',21)}</button>
    </div>`;
}
const empty = msg=>`<div class="empty">${icon('calendar',28)}${msg}</div>`;
const action=(act,label,glyph,cls='btn',k='')=>`<button type="button" class="${cls}" data-act="${act}" data-key="${esc(k)}">${glyph?icon(glyph,19):''}${label}</button>`;
function totals(rows) {
  const taken=rows.filter(r=>r.status==='Taken').length;
  const skipped=rows.filter(r=>r.status==='Skipped').length;
  return {taken,skipped,pending:rows.length-taken-skipped,total:rows.length};
}

function overview(rows) {
  const {taken,skipped,pending}=totals(rows);
  return `<section class="stats" aria-label="Filter today’s doses">${[
    ['Taken',taken],['Pending',pending],['Skipped',skipped]
  ].map(([title,n])=>`<button class="stat" data-act="overview" data-key="${title}"
    aria-pressed="${day===today() && filter===title}" title="Filter today’s schedule">
    <strong>${n}</strong><span>${title}</span></button>`).join('')}</section>`;
}

// The dial is a second representation of the scheduled reminder time.
function dial(time) {
  const [h,m]=time.split(':').map(Number);
  const ticks=Array.from({length:12},(_,i)=>`<path d="M100 31v${i%3?5:9}" transform="rotate(${i*30} 100 100)"/>`).join('');
  return `<svg class="dial" viewBox="0 0 200 200" aria-hidden="true" fill="none">
    <defs>
      <linearGradient id="ceramic" x1=".1" y1=".1" x2=".8" y2="1">
        <stop stop-color="#f7fffe"/><stop offset=".48" stop-color="#e4f8f7"/><stop offset="1" stop-color="#a1dad4"/>
      </linearGradient>
      <linearGradient id="edge" x1="0" y1="0" x2=".9" y2=".85">
        <stop stop-color="#9ce2d4"/><stop offset=".4" stop-color="#35b4a7"/><stop offset="1" stop-color="#00696e"/>
      </linearGradient>
      <linearGradient id="face" x1=".25" y1="0" x2=".6" y2=".9">
        <stop stop-color="#dff5f2"/><stop offset=".6" stop-color="#fff"/><stop offset="1" stop-color="#f7fcfb"/>
      </linearGradient>
    </defs>
    <circle cx="100" cy="106" r="92" fill="url(#edge)"/>
    <circle cx="100" cy="100" r="92" fill="url(#ceramic)" stroke="#f5fffc" stroke-width="2"/>
    <circle cx="100" cy="100" r="78" fill="url(#face)" stroke="#aadad3" stroke-width="2"/>
    <g stroke="#578b8a" stroke-linecap="round" stroke-width="4">${ticks}</g>
    <path d="M100 100V64" stroke="#12494d" stroke-width="10" stroke-linecap="round" transform="rotate(${h%12*30+m/2} 100 100)"/>
    <path d="M100 100V47" stroke="#009688" stroke-width="7" stroke-linecap="round" transform="rotate(${m*6} 100 100)"/>
    <circle cx="100" cy="100" r="8" fill="#ff9968" stroke="white" stroke-width="3"/>
  </svg>`;
}
function spotlight(rows){
  if(day!==today())return `<div class="date-context">${icon('calendar',19)}
    <span>${longDate(day)}</span>${action('today','Back to today','reset','textbtn')}</div>`;
  const r=rows.find(x=>x.status==='Next up');
  if(!r){
    const count=rows.length;
    const title=count?'All doses logged':'No doses today';
    const prompt=count?'See today’s entries and previous logs.':data.meds.length?'Check your upcoming schedule.':'Create your first reminder.';
    return `<section class="spotlight clear"><div class="spot-copy"><h2>${title}</h2><p>${prompt}</p>
      <a class="btn primary" href="#${count?'history':'medicines'}">${count?'View history':'My medicines'}${icon('right',16)}</a></div>
      <div class="dial-wrap">${icon(count?'taken':'calendar',100)}</div></section>`;
  }
  const m=r.med;
  return `<section class="spotlight priority" aria-label="Next reminder">
    <div class="spot-copy">
      <div class="next-label">${icon('bell',16)}${r.due<=Date.now()?'Due now':'Next dose'}<span>·</span>${timeText(r.time)}${data.snoozes[r.k]?' · Snoozed':''}</div>
      <h2>${esc(m.name)}</h2>
      <p>${esc(m.dose)}${m.notes?' · '+esc(m.notes):''}</p>
      <div class="spot-actions">${action('take','Mark taken','check','btn primary',r.k)}
        ${action('snooze','Snooze','snooze','btn outline',r.k)}
        <button class="icon" aria-label="More actions for next dose" data-act="dose" data-key="${esc(r.k)}">${icon('more')}</button>
      </div>
    </div>
    <div class="dial-wrap">${dial(r.time)}</div>
  </section>`;
}

function doseCard(r) {
  const m=r.med, logged=Boolean(data.logs[r.k]), pending=!logged&&r.day<=today();
  const next=r.status==='Next up';
  const label=next && r.due<=Date.now()?'Due now':r.status;
  return `<article class="row dose-card${next?' next-row':''}">
    <div class="dose-time">${timeText(r.time)}${data.snoozes[r.k]?'<small>Snoozed</small>':''}</div>
    <button class="identity" data-act="dose" data-key="${esc(r.k)}">${medIcon(m)}
      <span class="description"><strong>${esc(m.name)}</strong><small>${esc(m.dose)}${m.notes?' · '+esc(m.notes):''}</small></span></button>
    ${pending?`<div class="line-status">${status(label)}</div>
      <button class="confirm-dose" data-act="take" data-key="${esc(r.k)}" aria-label="Mark ${esc(m.name)} as taken" title="Mark taken">${icon('check',18)}</button>`:
      `<button class="line-status" data-act="details" data-key="${esc(r.k)}" aria-label="View details for ${esc(m.name)}" title="View details">${status(label)}${icon('right',15)}</button>`}
    <button class="icon" aria-label="Options for ${esc(m.name)}" data-act="dose" data-key="${esc(r.k)}">${icon('more',19)}</button>
  </article>`;
}

function doseDetails(k) {
  const r=byKey(k);
  if(!r)return;
  const m=r.med;
  modal(esc(m.name),`<p>${longDate(r.day)} · ${timeText(r.time)}</p>
    <p>${esc(m.dose)} · ${esc(m.type)} · ${esc(m.repeat)}</p>
    ${m.notes?`<p>${esc(m.notes)}</p>`:''}${status(r.status)}
    ${data.logs[k]?action('undo','Undo log','reset','btn outline',k):''}
    ${data.meds.some(item=>item.id===m.id)?action('edit','Edit medicine','edit','btn outline',m.id):''}`);
}

function trend(){
  const week=weekReport.weekly();
  return `<section class="panel trend">
    <div class="activity-head"><h2>Last 7 days</h2><a href="#analytics">Analytics ${icon('right',15)}</a></div>
    <div class="trend-days">${week.days.map(d=>{
      const label=longDate(d.date)+', '+d.taken+' of '+d.total+' taken';
      return `<button data-act="chart-day" data-key="${d.date}" aria-label="${label}" title="${label}">
        <span>${d.total?Math.round(d.taken/d.total*100)+'%':'–'}</span>
        <i><b style="height:${d.total?100*d.taken/d.total:0}%"></b></i>
        ${dateFrom(d.date).toLocaleDateString('en-US',{weekday:'short'})}</button>`;
    }).join('')}</div>
    ${weekReport.button(today())}
  </section>`;
}
function progress(rows){
  const {taken,skipped,pending,total}=totals(rows);
  const pct=total?Math.round(taken/total*100):0;
  const arc=(value,start,stroke)=>value?`<circle cx="50" cy="50" r="43" pathLength="100" stroke="${stroke}" stroke-dasharray="${100*value/total} 100" stroke-dashoffset="${-100*start/total}"/>`:'';
  return `<aside class="lower">
    <section class="panel progress">
      ${ui.progressHeader()}
      ${ui.weekly()?ui.chart(true):`
        <div class="daily">
          <div class="ring"><svg viewBox="0 0 100 100" fill="none" stroke-width="11" aria-hidden="true">
            <circle cx="50" cy="50" r="43" stroke="var(--wash)"/>
            ${arc(taken,0,'var(--track-taken)')}${arc(pending,taken,'var(--track-pending)')}${arc(skipped,taken+pending,'var(--track-skipped)')}
          </svg><strong>${total?pct+'%':'–'}</strong></div>
          <div><b>${taken} of ${total}</b><span>doses taken today</span></div>
        </div>`}
      ${overview(rows)}
    </section>
    ${ui.weekly()?'':trend()}
    <section class="panel family-overview" aria-label="Family overview">${family.preview()}</section>
  </aside>`;
}
function analyticsPage() {
  const recent=Object.values(data.logs).sort((a,b)=>b.at-a.at).slice(0,4);
  return ui.chart()+`<div class="analysis-details"><section class="panel analysis-panel">
    <h2>Skip estimate</h2>
    <p class="hint">Based on the time of day and weekend patterns of your logged doses. Missing entries are excluded.</p>
    <div id="analysis-result" aria-live="polite"></div>
    <div id="analysis-tools"></div>
    <small>Experimental demo only. Do not use for medication decisions.</small>
  </section><section class="panel activity">
    <div class="activity-head"><h2>Recent activity</h2><a href="#history">All history ${icon('right',16)}</a></div>
    ${recent.map(l=>`<div class="logline"><b>${esc(l.med.name)}</b><small>${new Date(l.at).toLocaleString('en-US',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}</small>${status(l.status)}</div>`).join('')||'<p class="hint">Your first logged dose will appear here.</p>'}
  </section></div>`;
}
function schedulePanel(){
  const rows=schedule(day).filter(r=>filter==='All doses'||r.status===filter||filter==='Pending'&&['Next up','Upcoming','Unlogged'].includes(r.status));
  return `<section class="schedule">
  <div class="panelhead"><h2>${day===today()?'Today’s schedule':dateFrom(day).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})}</h2><div class="controls">
  <div class="dates">
    ${action('previous','', 'left','icon').replace('<button','<button aria-label="Previous day"')}
    <button data-act="date" title="Choose date" aria-label="Choose date" class="datebtn">${icon('calendar',17)}${day===today()?'Today':dateFrom(day).toLocaleDateString('en-US',{day:'numeric',month:'short',year:'numeric'})}</button>
    ${action('next','', 'right','icon').replace('<button','<button aria-label="Next day"')}
  </div>
  <button class="btn outline" data-act="filter" aria-label="Filter doses">${icon('filter',17)}${filter}${icon('down',16)}</button>
  </div></div>
  ${ui.calendar()}
  <div class="cards">${rows.map(doseCard).join('')||empty(filter==='All doses'?'No doses scheduled for this day.':'No doses match this filter.')}</div>
  </section>`;
}
function historyPage(){
  const groups=new Map();
  const logs=Object.entries(data.logs).sort((a,b)=>b[1].at-a[1].at);
  for(const [k,l] of logs){
    if(!groups.has(l.day)) groups.set(l.day,[]);
    groups.get(l.day).push({...l,k});
  }
  return ui.chart()+([...groups].sort(([a],[b])=>b.localeCompare(a)).map(([d,items])=>`<section class="panel"><div class="panelhead"><h2>${d===today()?'Today':longDate(d)}</h2></div>${items.map(r=>row(r,'history')).join('')}</section>`).join('')||empty('Your dose history will appear here.'));
}
function render(){
  page=Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'dashboard';
  for(const link of document.querySelectorAll('nav a')){
    if(link.hash==='#'+page)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  $('#section-name').textContent=pages[page];
  ui.drawAvatar();
  const rows=schedule(today());
  const hour=new Date().getHours();
  const title=page==='dashboard'?`Good ${hour<12?'morning':hour<17?'afternoon':'evening'}, ${esc(data.name.trim().split(' ')[0])}`:pages[page];
  const subtitle={dashboard:longDate(today()), history:'Review your taken and skipped doses by day.',
    medicines:'Manage your medicines and reminder times.', analytics:'Explore your weekly progress and logging patterns.'}[page];
  const meds=[...data.meds].sort((a,b)=>a.time.localeCompare(b.time));
  $('#main').innerHTML=`<div class="welcome"><div><h1>${title}</h1><div class="subtitle">${subtitle}</div></div>${action('add','Add medicine','plus','btn primary add')}</div>`+
    (page==='dashboard'?`<div class="dashboard-grid"><div class="agenda">${spotlight(rows)}${schedulePanel()}</div>${progress(rows)}</div>`:page==='analytics'?analyticsPage():page==='history'?historyPage():
    `<section class="panel medicineList">${meds.map(m=>row({med:m,time:m.time},'medicines')).join('')||empty('Add a medicine to get started.')}</section>`);
  $('.add').setAttribute('aria-label','Add medicine');
  $('.add').title='Add medicine';
  if(page==='analytics')document.dispatchEvent(new Event('smartmeds:analytics'));
  renderNotices();
}

const dialog=$('dialog'), menu=$('#menu');
let toastTimer, opener;
function toast(message){
  clearTimeout(toastTimer);
  $('#toast').textContent=message;
  toastTimer=setTimeout(()=>$('#toast').textContent='',3500);
}
function closeMenu(){menu.hidden=true;}
function popup(el,html){
  opener=el;
  menu.innerHTML=html;
  menu.hidden=false;
  const r=el.getBoundingClientRect(), height=menu.offsetHeight;
  menu.style.left=Math.max(8,Math.min(innerWidth-menu.offsetWidth-8,r.right-menu.offsetWidth))+'px';
  menu.style.top=(r.bottom+height+12<=innerHeight?r.bottom+6:Math.max(8,r.top-height-6))+'px';
  menu.querySelector('button')?.focus({preventScroll:true});
}
function modal(title,body,submit,handler){
  dialog.classList.toggle('assistant-screen',title==='Reminder assistant');
  dialog.classList.toggle('family-screen',title==='Family');
  dialog.innerHTML=`<form><div class="dialoghead"><h2 id="heading">${title}</h2><button class="icon" type="button" data-act="close" aria-label="Close">${icon('close')}</button></div>
    ${body}<div id="error" role="alert"></div>
    ${submit?`<div class="formactions">${action('close','Cancel','','btn outline')}<button class="btn primary" type="submit">${submit}</button></div>`:''}</form>`;
  dialog.querySelector('form').onsubmit=e=>{
    e.preventDefault();
    if(handler)handler(Object.fromEntries(new FormData(e.target)));
  };
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
}
const problem=msg=>$('#error').textContent=msg;
const finish=message=>{dialog.close();if(account.active())return account.commit(message);save();render();toast(message);};
function medicineForm(m,draft){
  const now=new Date(Date.now()+30*60000);
  const f=m||{name:'',dose:'',start:page==='dashboard'&&day>today()?day:iso(now),time:clock(now.getHours()*60+now.getMinutes()),type:'Tablet',repeat:'Daily',notes:'',color:'blue'};
  if(draft)Object.assign(f,{name:draft.name,dose:draft.dose,time:draft.time,repeat:draft.repeat,type:draft.type,start:draft.start||today()});
  const options=(arr,value)=>arr.map(s=>`<option ${s===value?'selected':''}>${s}</option>`).join('');
  modal(m?'Edit medicine':draft?'Review reminder':'Add medicine',`
    ${draft?'<p class="hint">Verify every field against the original instructions. Fill in missing details before saving.</p>':''}
    <label>Medicine name<input name="name" maxlength="54" required placeholder="e.g. Vitamin C" value="${esc(f.name)}"></label>
    <div class="fields"><label>Dosage<input name="dose" maxlength="42" required placeholder="e.g. 1 tablet" value="${esc(f.dose)}"></label>
    <label>Form<select name="type" required>${draft?'<option value="">Choose form</option>':''}${options(types,f.type)}</select></label></div>
    <div class="fields"><label>Start date<input type="date" required min="1900-01-01" max="9999-12-31" name="start" value="${f.start}"></label>
    <label>Reminder time<input type="time" required name="time" value="${f.time}"></label></div>
    <label>Repeat<select name="repeat" required>${draft?'<option value="">Choose frequency</option>':''}${options(['Daily','Once'],f.repeat)}</select></label>
    <label>Notes (optional)<input name="notes" maxlength="95" placeholder="e.g. After breakfast" value="${esc(f.notes)}"></label>
    <fieldset><legend>Medicine color</legend><div class="swatches">${colors.map((c,i)=>`<label class="c${i}"><input type="radio" aria-label="${c}" name="color" value="${c}" ${c===f.color?'checked':''}><span></span></label>`).join('')}</div></fieldset>
    <p class="hint">Use sample data only. In-app alerts require this page to stay open.</p>`,m?'Save changes':draft?'Confirm and add':'Add medicine',v=>{
    for(const field of ['name','dose','notes'])v[field]=v[field].trim();
    if(!v.name||!v.dose)return problem('Enter a medicine name and dosage.');
    if(draft && v.repeat==='Once' && +new Date(v.start+'T'+v.time)<Date.now())return problem('Choose a future time for a one-time reminder.');
    if(!m && v.repeat==='Once' && v.start<today())return problem('Choose today or a future date for a one-time reminder.');
    const updated={...v,id:m?m.id:id()};
    if(m){
      data.meds=data.meds.map(item=>item.id===m.id?updated:item);
      clearTimers(m.id);
    }else data.meds.push(updated);
    if(page==='history'||page==='analytics') location.hash='medicines';
    day=v.start>today()||v.repeat==='Once'?v.start:today();
    filter='All doses';
    finish(m?'Medicine updated':'Medicine added');
    if(page==='dashboard' && day!==today())$('.schedule')?.scrollIntoView({block:'nearest'});
  });
}
function clearTimers(mid){
  for(const map of [data.snoozes,data.sent]){
    for(const k of Object.keys(map))if(k.endsWith('_'+mid))delete map[k];
  }
}
function confirmRemoval(med){
  modal('Delete medicine?',`<p>Remove <strong>${esc(med.name)}</strong> · ${timeText(med.time)} and its pending reminders? Logged doses will stay in History.</p>`,'Delete',()=>{
    data.meds=data.meds.filter(m=>m.id!==med.id);
    clearTimers(med.id);finish('Medicine deleted');
  });
}
function medicineMenu(el,k){
  popup(el,action('edit','Edit medicine','edit','item',k)+action('delete','Delete medicine','trash','item danger',k));
}
const byKey=k=>schedule(k.slice(0,10)).find(r=>r.k===k);
function doseMenu(el,k){
  const r=byKey(k);
  if(!r)return;
  const active=data.meds.some(m=>m.id===r.med.id);
  let html='';
  if(data.logs[k]) html+=action('undo','Undo log','reset','item',k);
  else if(r.day<=today()){
    html+=action('take','Mark as taken','check','item',k);
    if(r.day===today())html+=action('snooze','Snooze','snooze','item',k);
    html+=action('skip','Skip dose','skip','item',k);
  }
  if(active) html+=action('edit','Edit medicine','edit','item',r.med.id);
  popup(el,html);
}
function logDose(k,status){
  const r=byKey(k);
  if(!r||data.logs[k]||r.day>today())return;
  data.logs[k]={day:r.day,med:{...r.med},at:Date.now(),status};
  delete data.snoozes[k];
  delete data.sent[k];
  finish(status==='Taken'?'Marked as taken':'Dose skipped');
}
function snooze(k){
  const r=byKey(k);
  if(!r||data.logs[k]||r.day!==today())return;
  modal('Snooze reminder',`<p>Delay the reminder for <strong>${esc(r.med.name)}</strong> from ${timeText(r.time)} or the current time, whichever is later.</p>
  <label>Duration<select name="minutes">${[5,10,15,30,60].map(n=>`<option value="${n}" ${n===10?'selected':''}>${n} minutes</option>`).join('')}</select></label>`,'Snooze',v=>{
    const due=new Date(Math.max(r.due,Date.now())+Number(v.minutes)*60000);
    due.setSeconds(0,0);
    if(iso(due)!==r.day)return problem('Choose a shorter duration. A reminder can only be snoozed within its scheduled day.');
    data.snoozes[k]=+due;
    delete data.sent[k];
    finish('Snoozed until '+timeText(clock(due.getHours()*60+due.getMinutes())));
  });
}

function profile(){
  modal('Profile settings',`<label>Display name<input name="name" maxlength="32" required value="${esc(data.name)}"></label>
  ${ui.avatarForm()}
  ${account.profileInfo()}`,'Save changes',v=>{
    if(!v.name.trim())return problem('Enter a display name.');
    data.name=v.name.trim().replace(/\s+/g,' ');
    ui.saveAvatar(v.face);
    finish('Profile updated');
  });
}
const permitted=()=> 'Notification' in window && Notification.permission==='granted';
function alerts(){
  const rows=schedule(today());
  const enabled=permitted()&&data.notifications;
  modal('Notifications',`<div class="feedbody">${ui.center(rows)}</div>
  ${account.emailPanel()}
  <p class="hint">Browser alerts are ${enabled?'on':'off'}. Keep this page open for in-app and browser alerts.</p>
  <div class="choices">${action('notify',enabled?'Turn off notifications':'Enable notifications','bell','btn primary')}${action('test','Test reminder','','btn outline')}</div>`);
}
async function desktopAlert(test=false){
  if(data.notifications&&permitted()){
    const sent=await deviceApp.notify(test?'This is a test reminder.':'A scheduled reminder is due. Open your dashboard.','smartmeds');
    if(!sent)toast('This browser supports in-app reminders only.');
  }
}
async function toggleNotifications(){
  if(data.notifications&&permitted()) data.notifications=false;
  else {
    if(!('Notification' in window)||!window.isSecureContext)return problem('Browser notifications are unavailable here. In-app alerts still work.');
    try {await Notification.requestPermission();}
    catch {return problem('Notifications are unavailable. In-app alerts still work.');}
    if(!permitted())return problem('Allow notifications in your browser settings to enable them. In-app alerts still work.');
    data.notifications=true;
  }
  save();
  if(dialog.open)alerts();
}
function renderNotices(){
  ui.updateBadge();
  $('#notices').innerHTML=schedule(today()).filter(r=>data.sent[r.k]===r.due && !data.logs[r.k]).map(r=>
    `<div class="notice">${icon('bell')}<span>Reminder for <strong>${esc(r.med.name)}</strong> · ${timeText(r.time)}</span><button class="icon" data-act="dismiss" data-key="${esc(r.k)}" aria-label="Dismiss">${icon('close')}</button></div>`).join('');
}
function tick(){
  const now=Date.now(), hour=new Date(now).getHours();
  if(today()!==current || lastHour!==hour){
    if(current===day)day=today();
    current=today(); lastHour=hour; render();
  }
  let changed=false;
  for(const r of schedule(today())){
    if(account.ready && !account.ready(r))continue;
    if(data.logs[r.k]||r.due>now||data.sent[r.k]||now-r.due>=3600000)continue;
    data.sent[r.k]=r.due;
    desktopAlert();
    changed=true;
  }
  const minute=Math.floor(now/60000);
  const featured=$('.spotlight [data-act=take]');
  if(featured && tick.minute!==minute && byKey(featured.dataset.key)?.due<=now){
    const label=$('.spotlight .next-label');
    for(const n of label.childNodes)if(n.nodeType===3)n.textContent=n.textContent.replace('Next dose','Due now');
  }
  if(changed){save();render();}
  else if(tick.minute!==undefined && tick.minute!==minute && (page==='dashboard' || page==='history' || page==='analytics')){
    const chart = document.querySelector(page==='dashboard'?'.compactchart':'.chartpanel');
    if($('.trend')&&!$('.trend').contains(document.activeElement))$('.trend').outerHTML=trend();
    if(chart && !chart.contains(document.activeElement)) chart.outerHTML=ui.chart(page==='dashboard');
  }
  tick.minute=minute;
}
$('nav').innerHTML=Object.entries(pages).map(([id,name])=>
  `<a href="#${id}" title="${name}" aria-label="${name}">${icon(id,18)}<span>${name}</span></a>`).join('');
$('.sidebar-bottom').innerHTML=`<button data-act="profile" aria-label="Settings" title="Settings">${icon('settings',18)}<span>Settings</span></button>
  <small>Use fictional data only</small>`;
const mobile=matchMedia('(max-width: 800px)');
const toggle=$('#toggle');
function showNav(open){
  document.body.classList.toggle('nav-open',open);
  toggle.setAttribute('aria-expanded',String(open));
}
showNav(!mobile.matches);
mobile.addEventListener('change',()=>showNav(!mobile.matches));
toggle.onclick=()=>showNav(!document.body.classList.contains('nav-open'));
$('#backdrop').onclick=()=>showNav(false);
$('#sidebar').addEventListener('click',e=>{
  if(mobile.matches && e.target.closest('button,a')) showNav(false);
});
document.addEventListener('keydown',e=>{
  if(mobile.matches && e.key==='Escape' && document.body.classList.contains('nav-open')){
    showNav(false);toggle.focus();
  }
});
$('#alerts').innerHTML=icon('bell',20);
$('.profile').insertAdjacentHTML('beforeend',icon('down',17));
$('footer a').insertAdjacentHTML('afterbegin',icon('github',16));
document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');
  const wasOpen=!menu.hidden&&opener===el;
  closeMenu();
  if(!el||wasOpen)return;
  const {act,key:k}=el.dataset;
  if(account.busy() && act!=="close")return toast("Saving your previous change…");
  const med=data.meds.find(m=>m.id===k);
  switch(act){
    case 'family':family.open();break;
    case 'overview':
      filter=day===today()&&filter===k?'All doses':k;day=today();render();
      if(mobile.matches) $('.schedule').scrollIntoView({block:'start'});
      break;
    case 'details':doseDetails(k);break;
    case 'close':dialog.close();break;
    case 'add':medicineForm();break;
    case 'edit':if(med)medicineForm(med);break;
    case 'manage':medicineMenu(el,k);break;
    case 'delete':if(med)confirmRemoval(med);break;
    case 'dose':case 'historic':doseMenu(el,k);break;
    case 'take':logDose(k,'Taken');break;
    case 'skip':logDose(k,'Skipped');break;
    case 'undo':{
      const undo=()=>{delete data.logs[k];finish('Log removed');};
      if(!data.meds.some(m=>m.id===data.logs[k]?.med.id))modal('Remove log?', '<p>This medicine was deleted. Removing its log cannot restore the schedule.</p>', 'Remove',undo);
      else undo();
      break;
    }
    case 'snooze':snooze(k);break;
    case 'previous':case 'next':
      if((act==='next'&&day==='9999-12-31')||(act==='previous'&&day==='1900-01-01')) break;
      day=shift(day,act==='next'?1:-1);render();break;
    case 'date':
      modal('View schedule',`<label>Date<input name="date" type="date" min="1900-01-01" max="9999-12-31" required value="${day}"></label>${action('today','Go to today','calendar','textbtn')}`,'View schedule',v=>{
        day=v.date;dialog.close();render();
      });break;
    case 'today':day=today();filter='All doses';dialog.close();render();break;
    case 'filter':popup(el,['All doses','Pending','Taken','Skipped'].map(name=>action('choose',name,name===filter?'check':'','item',name)).join(''));break;
    case 'choose':filter=k;render();break;
    case 'profile':profile();break;
    case 'reset':
      modal('Reset demo data?','<p>This will replace all medicines, history and settings in this browser with fresh sample data.</p>','Reset demo',()=>{
        ui.saveAvatar('Initials');data=samples();day=today();filter='All doses';location.hash='dashboard';finish('Sample data restored');
      });break;
    case 'alerts':alerts();break;
    case 'notify':toggleNotifications();break;
    case 'test':dialog.close();desktopAlert(true);toast('Test reminder · Your in-app alerts are working.');break;
    case 'dismiss':data.sent[k]=-1;save();renderNotices();break;
    default:if(!ui.handle(act,k))account.handle(act);
  }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){closeMenu();opener?.focus();}});
document.addEventListener('focusin',e=>{if(!menu.hidden&&!menu.contains(e.target)&&!opener?.contains(e.target))closeMenu();});
window.addEventListener('scroll',closeMenu);
window.addEventListener('resize',closeMenu);
window.addEventListener('hashchange',()=>{closeMenu();day=today();filter='All doses';ui.navigate();});
window.addEventListener('storage',e=>{if(e.key===key && !account.active()){data=load();dialog.close();closeMenu();render();}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
render();
tick();
setInterval(tick,5000);

account.init();

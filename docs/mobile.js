'use strict';
const deviceApp=(()=>{
  const hosted=!document.getElementById('boot');
  let installer;
  const installed=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  if(hosted && 'serviceWorker' in navigator && location.protocol!=='file:'){
    navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>console.warn('Offline mode unavailable'));
  }
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault(); installer=event;
  });
  window.addEventListener('appinstalled',()=>{
    installer=null;
    document.querySelector('#install-app')?.remove();
    if(document.querySelector('#install-prompt'))dialog.close();
  });

  function install(){
    modal('Install SmartMeds',`<div id="install-prompt">
      <p>Add SmartMeds to your home screen or desktop.</p>
      <ul><li><b>Android</b> — Chrome menu → Add to Home screen → Install.</li>
      <li><b>iPhone or iPad</b> — Safari → Share → Add to Home Screen.</li>
      <li><b>PC</b> — Use the install icon in Chrome or Apps in the Edge menu.</li></ul>
      <p class="hint">Guest schedules work offline after the first complete visit. Keep SmartMeds open for live alerts. Device settings may suspend reminders.</p>
      </div>${installer?'<button type="button" class="btn primary" id="install-now">Install now</button>':''}`);
    if(installer)$('#install-now').onclick=async()=>{
      const prompt=installer; installer=null;
      dialog.close(); await prompt.prompt();
    };
  }

  async function notify(message,tag){
    if(!('Notification' in window)||Notification.permission!=='granted')return false;
    try{
      const options={body:message,tag,icon:'icon-192.png'};
      const registration=hosted && 'serviceWorker' in navigator && await navigator.serviceWorker.getRegistration();
      if(registration?.active)await registration.showNotification('SmartMeds',options);
      else new Notification('SmartMeds',options);
      return true;
    }catch{return false;}
  }

  document.addEventListener('DOMContentLoaded',()=>{
    const bar=document.createElement('div');
    bar.id='mobile-tabs';
    bar.setAttribute('role','navigation');
    bar.setAttribute('aria-label','Mobile shortcuts');
    const items=[['dashboard','Home'],['medicines','Medicines'],['assistant','Assistant'],['family','Family'],['analytics','Analytics']];
    shapes.install='<path d="M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5"/>';
    bar.innerHTML=items.map(([key,title])=>{
      const body=icon(key,21)+'<span>'+title+'</span>';
      return key==='assistant'||key==='family'?`<button data-shortcut="${key}">${body}</button>`:`<a href="#${key}">${body}</a>`;
    }).join('');
    document.body.append(bar);
    const mark=()=>bar.querySelectorAll('a').forEach(a=>{
      if(a.hash==='#'+page)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');
    });
    mark();window.addEventListener('hashchange',mark);
    bar.querySelector('[data-shortcut=assistant]').onclick=()=>document.querySelector('[data-tool=assistant],#utilities [data-act=ask]')?.click();
    bar.querySelector('[data-shortcut=family]').onclick=()=>family.open();
    const side=$('#utilities');
    const tool=(id,text,glyph,fn)=>{
      const b=document.createElement('button');
      b.id=id;b.title=text;b.setAttribute('aria-label',text);
      b.innerHTML=icon(glyph,18)+'<span>'+text+'</span>';
      b.onclick=fn;side.append(b);
    };
    tool('open-family','Family','family',()=>family.open());
    if(hosted&&!installed())tool('install-app','Install app','install',install);
    const assistant=side.querySelector('[data-tool=assistant],[data-act=ask]');
    const familyButton=$('#open-family');
    if(assistant)side.prepend(assistant,familyButton);
    const offline=document.createElement('div');
    offline.id='offline';offline.setAttribute('role','status');
    offline.textContent='Offline · Cloud changes and family updates require a connection.';
    $('.content').prepend(offline);
    const update=()=>{offline.hidden=navigator.onLine;};
    update();window.addEventListener('online',update);window.addEventListener('offline',update);
  });
  // Local, finite snapshot. Only event times leave SmartMeds when the file is imported.
  function calendar(){
    const now=Date.now(), start=iso(new Date(now)), end=shift(start,6);
    const pending=new Set();
    for(let i=0;i<7;i++){
      for(const row of schedule(shift(start,i))){
        if(row.due>now && !data.logs[row.k])pending.add(row.due);
      }
    }
    const times=[...pending].sort((a,b)=>a-b);
    const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z';
    const makeFile=slots=>{
      const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SmartMeds//Calendar 1.0//EN','CALSCALE:GREGORIAN'];
      for(const t of slots)lines.push('BEGIN:VEVENT','UID:check-'+stamp(t)+'@ksk-22.github.io',
        'DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(t),'DURATION:PT5M','SUMMARY:Check SmartMeds',
        'TRANSP:TRANSPARENT','BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S',
        'DESCRIPTION:Check SmartMeds','END:VALARM','END:VEVENT');
      lines.push('END:VCALENDAR','');
      return new File([lines.join('\r\n')],'SmartMeds-'+start+'.ics',{type:'text/calendar;charset=utf-8'});
    };
    modal('Calendar alerts',`
      <p>Get alerts from your calendar when SmartMeds is closed.</p>
      <div class="scan-card"><h3>${times.length} upcoming ${times.length===1?'alert':'alerts'}</h3>
      <p>${longDate(start)} through ${longDate(end)}</p>
      <small>Times use this device’s time zone. Simultaneous reminders share one alert. No medicine names or doses are included.</small></div>
      ${times.length?`<p>Import the file into a separate calendar and check that alerts are enabled at the event time. Some calendars ignore imported alarms.</p>
      <p class="hint">This is a one-time copy. Changes, snoozes and logged doses won’t update it. Remove old events before importing again.</p>
      <button type="button" class="btn primary" id="calendar-download">${icon('calendar')} Save calendar file (.ics)</button>
      <p class="hint" role="status" id="calendar-status"></p>
      <details><summary>How to import</summary><p>On iPhone, open the file with Calendar or tap the .ics attachment in Mail. For Google Calendar, use Settings → Import &amp; export on a computer, then sync that calendar to your phone.</p></details>`:
      '<p>No future reminders in this period. Add a reminder first.</p>'}
      ${action('alerts','Back to notifications','','btn outline')}`);
    if(!times.length)return;
    $('#calendar-download').onclick=()=>{
      const remaining=times.filter(t=>t>Date.now());
      if(!remaining.length)return calendar();
      const url=URL.createObjectURL(makeFile(remaining));
      const link=document.createElement('a');
      link.download='SmartMeds-'+start+'.ics';link.href=url;
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      $('#calendar-status').textContent='Open the file in your calendar to complete setup. Check the first alert before closing SmartMeds.';
    };
  }
  return {notify,calendar};
})();

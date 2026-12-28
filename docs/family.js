'use strict';
// Sharing is opt-in and per relationship. No medicine names or notes enter the feed.
const family=(()=>{
  let adapter=null, links=[], cancelWatch, generation=0, connected=false, fault=false;
  let seen=new Map(), unread=false;
  const states=['Taken on time','Taken late','Taken early','Skipped','Unlogged'];
  const grace=30*60*1000;

  function snapshot(link,now=Date.now()){
    const events=[];
    if(link.alerts){
      for(const offset of [-1,0,1]){
        for(const row of schedule(shift(today(),offset))){
          const log=data.logs[row.k];
          if(log && log.at>=link.since && log.at<=now && now-log.at<86400000){
            const due=+new Date(row.day+'T'+log.med.time);
            const delta=log.at-due;
            const state=log.status==='Skipped'?3:delta>grace?1:delta< -grace?2:0;
            events.push({at:log.at,state});
          }else if(!log && row.due>=link.since && row.due<=now+86400000 && row.due+grace>now-86400000){
            // A recipient can detect unlogged reminders even after the owner closes the app.
            events.push({at:row.due+grace,state:4});
          }
        }
      }
    }
    const week=link.reports?weekReport.weekly():null;
    const summary=week?[week.days[0].date+' – '+week.days[6].date,week.title,week.detail].join(' · '):'';
    return {events:events.sort((a,b)=>a.at-b.at),summary};
  }
  function visible(link){
    if(!link.alerts || !link.since || !Array.isArray(link.events))return [];
    const now=Date.now();
    return link.events.filter(e=>Number.isSafeInteger(e?.at)&&e.at>=link.since&&e.at<=now&&now-e.at<86400000&&
      Number.isInteger(e.state)&&states[e.state]).sort((a,b)=>b.at-a.at);
  }
  function stamp(e){
    return states[e.state]+' · '+new Date(e.at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
  }
  function badge(value){
    unread=value;
    document.querySelectorAll('#open-family,[data-shortcut=family]').forEach(b=>b.dataset.unread=String(value));
  }
  function detect(){
    const current=new Map();
    for(const link of links.filter(l=>!l.mine && l.since && l.alerts)){
      for(const event of visible(link)){
        const key=[link.id,event.at,event.state].join('/');
        const n=(current.get(key)||0)+1;
        current.set(key,n);
        if(n>(seen.get(key)||0) && (seen.size || Date.now()-event.at<60000)){
          if(!dialog.open||!$('#family-list'))badge(true);
          toast('Family update · '+states[event.state]);
          if(data.notifications)deviceApp.notify('A family dose status changed. Open Family to review.','family');
        }
      }
    }
    seen=current;
  }
  function eventLine(event){
    const label=states[event.state];
    const type=['taken','due','due','skipped','unlogged'][event.state];
    const glyph=['taken','clock','clock','skip','history'][event.state];
    const time=stamp(event).slice(label.length+3);
    return `<div class="event-line"><span class="tag ${type}">${icon(glyph,14)}${label}</span><time>${esc(time)}</time></div>`;
  }
  function row(link){
    const who=esc(link.mine?link.target||link.recipient:link.sender);
    const active=Boolean(link.since);
    const button=(verb,label)=>`<button type="button" class="btn outline" data-member="${verb}">${label}</button>`;
    const permissions=[link.alerts?'Status alerts':'',link.reports?'Weekly summary':''].filter(Boolean).join(' · ');
    const events=visible(link);
    return `<section class="family-card" data-link="${esc(link.id)}"><b>${who}</b>
      <small>${active?(link.mine?'You share':'Shared with you'):'Invitation pending'} · ${esc(permissions)}</small>
      ${!link.mine && active && link.alerts ? events.slice(0,12).map(eventLine).join('')||'<small>No updates in the last 24 hours.</small>':''}
      ${!link.mine&&active&&link.reports?`<p>${esc(link.summary||'Waiting for the first weekly summary.')}</p>`:''}
      ${!link.mine&&link.updatedAt?`<small>Last synced ${esc(new Date(link.updatedAt).toLocaleString())}</small>`:''}
      <div class="tool-line">
      ${!active&&!link.mine?button('accept','Accept'):''}
      ${link.mine?button('edit','Permissions'):''}
      ${button('remove',link.mine?(active?'Revoke access':'Cancel invite'):(active?'Leave':'Decline'))}
      </div></section>`;
  }
  function preview(){
    const incoming=links.filter(l=>!l.mine);
    const linked=links.filter(l=>l.since).length;
    const invites=incoming.filter(l=>!l.since).length;
    const latest=incoming.flatMap(visible).sort((a,b)=>b.at-a.at)[0];
    const detail=!adapter?'Invite someone to follow your dose updates.':
      fault?'Updates unavailable. Check your connection.':!connected?'Connecting…':
      invites?invites+' pending invitation'+(invites===1?'':'s'):
      latest?stamp(latest):linked?linked+' active connection'+(linked===1?'':'s'):
      links.length?'Awaiting acceptance':'No family members linked.';
    return `<button data-act="family"><i>${icon('family',23)}</i><span><b>Family</b><small>${esc(detail)}</small></span>${icon('right',19)}</button>`;
  }
  function redraw(){
    const summary=$('.family-overview');
    if(summary && !summary.contains(document.activeElement))summary.innerHTML=preview();
    const box=$('#family-list');
    if(!box||!dialog.open)return;
    $('#invite-member').disabled=!connected || fault;
    if(fault){
      box.textContent=adapter?.local?'Family sync unavailable. Check the local server.':
        'Family sync unavailable. Check your connection and confirm the project owner has published the family sharing rules. Reload to retry.';
      return;
    }
    const mine=links.filter(l=>l.mine), others=links.filter(l=>!l.mine);
    box.innerHTML=(others.length?'<h3>Shared with me</h3>'+others.map(row).join(''):'')+
      (mine.length?'<h3>My family</h3>'+mine.map(row).join(''):'')||
      (connected?'Invite a family member to start sharing. You can change their access at any time.':'Connecting…');
    box.onclick=e=>{
      const btn=e.target.closest('[data-member]');
      if(!btn)return;
      const link=links.find(l=>l.id===btn.closest('[data-link]').dataset.link);
      if(!link)return;
      const verb=btn.dataset.member;
      if(verb==='edit')return form(link);
      if(verb==='remove')return modal(btn.textContent+'?',`<p>This stops future access. Previously copied information cannot be recalled.</p>`,btn.textContent,()=>change('remove',{id:link.id}));
      modal('Accept invitation?',`<p>Connect with ${esc(link.sender)}? They will see your account identifier. Your own schedule stays private.</p>`,'Accept',()=>change('accept',{id:link.id}));
    };
  }
  function open(){
    badge(false);
    if(!adapter){
      modal('Family',`<section class="family-intro"><span>${icon('family',29)}</span><h3>Keep family in the loop</h3>
        <p>Choose who sees dose updates or weekly totals. They’ll need to accept your invitation.</p></section>
        <p class="hint">This preview uses the guest schedule. Sign in to invite someone.</p>
        <div class="family-card"><b>Guest preview</b>${visible({alerts:true,since:1,events:snapshot({alerts:true,since:1}).events}).slice(0,4).map(eventLine).join('')||'<small>No activity in the last 24 hours.</small>'}
        <small>${esc(weekReport.weekly().title)}</small></div>
        ${$('#signin').hidden?'':action('login','Sign in','','btn primary')}`);
      return;
    }
    modal('Family',`<div class="tool-line"><button class="btn primary" type="button" id="invite-member">Invite member</button>
      <button class="btn outline" type="button" id="family-alerts">Alert settings</button></div>
      <div class="family-feed" id="family-list" aria-live="polite"></div>
      <p class="hint">Keep the app open for live updates. “On time” means logged within 30 minutes of the original time. “Unlogged” means 30 minutes past the reminder, including snoozes. It does not prove a missed dose. Check the last sync time.</p>`);
    $('#invite-member').onclick=()=>form();
    $('#family-alerts').onclick=alerts;
    redraw();
  }
  function form(link){
    const local=adapter.local;
    modal(link?'Family permissions':'Invite family member',`
      ${link?'<p>'+esc(link.recipient||link.target)+'</p>':`<label>${local?'Local account username':'Verified SmartMeds email'}<input name="target" type="${local?'text':'email'}" maxlength="254" required></label>`}
      <label class="family-option"><input type="checkbox" name="alerts" ${!link||link.alerts?'checked':''}>Dose timing and status alerts</label>
      <label class="family-option"><input type="checkbox" name="reports" ${link?.reports?'checked':''}>Weekly totals including the last 7 days</label>
      <p class="hint">Share only with a trusted person. Status access includes reminder times and logged outcomes, never medicine names or notes. Both members can see each other’s account identifier. Invitations appear in Family inside the app.</p>`,
      link?'Save permissions':'Send in-app invite',v=>{
        if(!v.alerts&&!v.reports)return problem('Choose at least one permission or revoke access.');
        change(link?'permissions':'invite',{id:link?.id,target:v.target?.trim().toLowerCase(),alerts:!!v.alerts,reports:!!v.reports});
      });
  }
  async function change(verb,payload){
    const token=generation, submit=$('dialog [type=submit]');
    if(!submit||submit.disabled||!adapter)return;
    submit.disabled=true;
    try{
      await adapter.change(verb,payload);
      if(token===generation && submit.isConnected && dialog.open){open();toast(verb==='invite'?'Invitation created':'Family settings updated');}
    }catch{
      if(token===generation && submit.isConnected){
        submit.disabled=false;problem('Could not save. Check the account, existing invitations and family service.');
      }
    }
  }
  function bind(next){
    generation++;cancelWatch?.();cancelWatch=null;
    adapter=next;links=[];seen.clear();badge(false);fault=false;connected=false;
    redraw();
    if(!adapter)return;
    const token=generation;
    cancelWatch=adapter.watch(records=>{
      if(token!==generation)return;
      const invites=records.filter(l=>!l.mine&&!l.since&&!links.some(old=>old.id===l.id));
      links=records;connected=true;fault=false;
      if(invites.length&&(!dialog.open||!$('#family-list'))){badge(true);toast('New invitation in Family');}
      detect();redraw();
    },()=>{
      if(token!==generation)return;
      links=[];fault=true;connected=false;redraw();
    },snapshot);
  }
  setInterval(()=>{if(adapter&&connected){detect();if(!dialog.open||!$('#family-list')||!$('#family-list').contains(document.activeElement))redraw();}},30000);
  return {open,bind,snapshot,preview};
})();

'use strict';
// Static edition only. Flask injects its own client before features.js.
document.addEventListener('DOMContentLoaded', () => {
  const publicURL = 'https://ksk-22.github.io/SmartMedicineReminder/';
  const tools = $('#utilities');
  tools.innerHTML = `
    <button type="button" data-tool="report" aria-label="Weekly report" title="Weekly report">${icon('report',18)}<span>Weekly report</span></button>
    <button type="button" data-tool="assistant" aria-label="Assistant" title="Assistant">${icon('assistant',18)}<span>Assistant</span></button>
    <button type="button" data-tool="share" aria-label="Share demo" title="Share demo">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 13v7h16v-7"/></svg>
      <span>Share demo</span></button>`;

  function analytics(){
    const output=$('#analysis-result');
    if(!output)return;
    let example=false;
    output.textContent=modelText(false);
    $('#analysis-tools').innerHTML='<button class="btn outline" id="run-example">Try 56 fictional logs</button><button class="btn primary" id="export-week">Weekly report</button>';
    $('#run-example').onclick=e=>{
      example=!example;
      output.textContent=modelText(example);
      e.currentTarget.textContent=example?'Back to this schedule':'Try 56 fictional logs';
    };
    $('#export-week').onclick=report;
  }
  document.addEventListener('smartmeds:analytics',analytics);
  analytics();

  // Fit an L2-regularized logistic regression with an unpenalized intercept.
  function features(dt) {
    const a = 2*Math.PI*(dt.getHours()*60+dt.getMinutes())/1440;
    return [1, Math.sin(a), Math.cos(a), Number([0,6].includes(dt.getDay()))];
  }
  function estimate(history, target) {
    const weights=[0,0,0,0];
    const rows=history.map(r=>({x:features(r.dt), y:Number(r.skipped)}));
    function predict(x) {
      const z=x.reduce((sum,v,i)=>sum+v*weights[i],0);
      return 1/(1+Math.exp(-z));
    }
    for(let step=0;step<180;step++){
      const gradient=[0,...weights.slice(1)];
      for(const {x,y} of rows){
        const error=predict(x)-y;
        for(let j=0;j<4;j++) gradient[j]+=error*x[j];
      }
      for(let j=0;j<4;j++) weights[j]-=gradient[j]/rows.length;
    }
    return Math.round(100*predict(features(target)));
  }

  function modelText(example) {
    const start=shift(today(),-56);
    const history=[];
    if(example) {
      for(let i=1;i<=28;i++){
        const date=shift(today(),-i);
        history.push({dt:new Date(date+'T08:00'),skipped:i%11===0},
                     {dt:new Date(date+'T20:00'),skipped:i%4===0});
      }
    } else {
      for(const log of Object.values(data.logs)){
        if(log.day>=start && log.day<today())
          history.push({dt:new Date(log.day+'T'+log.med.time),skipped:log.status==='Skipped'});
      }
    }
    const skips=history.filter(r=>r.skipped).length;
    if(history.length<20 || Math.min(skips,history.length-skips)<3)
      return 'Needs 20 logs from the previous 56 days, with at least three taken and three skipped. Try a separate fictional example below.';
    const upcoming=[...schedule(today()),...schedule(shift(today(),1))]
      .find(r=>!data.logs[r.k] && r.due>Date.now());
    if(!example && !upcoming) return 'No upcoming reminders today or tomorrow.';
    const target=example?new Date(shift(today(),1)+'T20:00'):new Date(upcoming.due);
    const label=example?'Fictional example · Tomorrow at 8 PM':
      upcoming.med.name+' · '+(upcoming.day===today()?'Today':'Tomorrow')+' at '+timeText(upcoming.time);
    const morning=history.filter(r=>r.dt.getHours()<12);
    const am=morning.filter(r=>r.skipped).length;
    return label+'\nEstimated chance of a skipped log: '+estimate(history,target)+'%.'+
      '\n'+history.length+' logs · Skipped before noon: '+am+' of '+morning.length+
      ' · Later: '+(skips-am)+' of '+(history.length-morning.length)+'.';
  }

  function report() {
    const week=weekReport.weekly();
    modal('Weekly report', `
      <canvas class="weekly-png" width="840" height="444" role="img" aria-label="${week.title}, ${week.detail}"></canvas>
      <div class="report-actions">${weekReport.button(week.days[6].date)}
        <a class="textbtn export-png" download="SmartMeds-${today()}.png">Download chart (PNG)</a></div>
      <strong>Skip estimate</strong>
      <p id="estimate" aria-live="polite"></p>
      <button class="textbtn" type="button" id="example">Try 56 fictional logs</button>
      <p class="hint">Experimental model based on time of day and weekend patterns. Missing logs are excluded. Use only for this demo.</p>`);
    const canvas=$('.weekly-png');
    weekReport.draw(canvas,week);
    $('.export-png').href=canvas.toDataURL();
    let example=false;
    $('#estimate').textContent=modelText(false);
    $('#example').onclick=e=>{
      example=!example;
      $('#estimate').textContent=modelText(example);
      e.currentTarget.textContent=example?'Back to this schedule':'Try 56 fictional logs';
    };
  }

  function respond(message) {
    const text=message.toLowerCase().trim();
    if(/\b(weekly|week|report|progress|adherence)\b/.test(text)){
      const w=weekReport.weekly();
      return [w.title+' · '+w.detail,'report','Open weekly report'];
    }
    if(/\b(add|new|create|set up)\b/.test(text))
      return ['Review the details in the form before saving.','add','Add medicine'];
    if(/\b(list|show|all|my)\b/.test(text) && !/\b(next|due|upcoming)\b/.test(text))
      return [data.meds.length+' medicines in this schedule.','list','View medicines'];
    if(/\b(next|due|upcoming|pending)\b/.test(text)){
      const row=schedule(today()).find(r=>!data.logs[r.k]);
      return [row?'First pending today: '+row.med.name+' at '+timeText(row.time)+'.':'No pending reminders today.'];
    }
    return ['I can help with reminders only. Try “next dose” or “weekly report”.'];
  }

  function assistant(){ reminderAssistant.open(respond, report); }

  async function share(){
    try {
      await navigator.clipboard.writeText(publicURL);
      toast('Demo link copied · No personal data included');
    } catch {
      modal('Share demo','<label>Public link<input readonly value="'+publicURL+'"></label><p class="hint">The link opens the app without sharing your schedule.</p>');
      $('dialog input').select();
    }
  }
  tools.onclick=event=>{
    const cmd=event.target.closest('[data-tool]')?.dataset.tool;
    if(!cmd || account.busy())return;
    if(cmd==='report')report();
    if(cmd==='assistant')assistant();
    if(cmd==='share')share();
  };
});

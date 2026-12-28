'use strict';
// Only aggregate counts and dates cross the sharing boundary.
const weekReport = (() => {
  function weekly(end=today()) {
    const now = Date.now();
    const days = Array.from({length:7}, (_, i) => {
      const date = shift(end, i-6);
      const rows = schedule(date).filter(r=>r.due<=now || data.logs[r.k]);
      const taken = rows.filter(r=>r.status==='Taken').length;
      const skipped = rows.filter(r=>r.status==='Skipped').length;
      return {date, taken, skipped, total:rows.length};
    });
    const sum = key=>days.reduce((n,d)=>n+d[key],0);
    const total=sum('total'), taken=sum('taken'), skipped=sum('skipped');
    const title=total ? `${taken} of ${total} taken (${Math.round(100*taken/total)}%)` : 'No doses due or logged';
    const detail=`${skipped} skipped · ${total-taken-skipped} unlogged`;
    return {days,title,detail,total};
  }

  function draw(canvas, week) {
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#f2f8f9';
    ctx.fillRect(0,0,840,444);
    ctx.fillStyle='#1e3940';
    ctx.font='bold 26px Arial';
    ctx.fillText('SmartMeds   /   '+week.days[0].date+' to '+week.days[6].date,32,46);
    ctx.font='bold 36px Arial';
    ctx.fillText(week.title,32,100);
    ctx.font='24px Arial';
    ctx.fillText(week.detail,32,138);
    ctx.textAlign='center';
    const max=Math.max(1,...week.days.map(d=>d.total));
    week.days.forEach(({date,taken,total,skipped},i)=>{
      const x=90+110*i;
      let y=330;
      [taken,skipped,total-taken-skipped].forEach((n,j)=>{
        const height=n*132/max;
        ctx.fillStyle=['#00788a','#db6a43','#aab6ca'][j];
        ctx.fillRect(x-25,y-height,50,height);
        y-=height;
      });
      ctx.fillStyle='#1e3940';
      ctx.fillText(total?taken+'/'+total:'–',x,y-10);
      ctx.fillText(dateFrom(date).toLocaleDateString('en-US',{weekday:'short'}),x,362);
    });
    ctx.textAlign='left';
    ['Taken','Skipped','Unlogged'].forEach((label,i)=>{
      ctx.fillStyle=['#00788a','#db6a43','#aab6ca'][i];
      ctx.fillRect(114+i*224,399,19,19);
      ctx.fillStyle='#1e3940';
      ctx.fillText(label,146+i*224,417);
    });
  }

  function button(end) {
    return `<button class="btn outline share-week" data-act="share-week" data-key="${esc(end)}" type="button">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 13v7h16v-7"/></svg>
      Share weekly analysis</button>`;
  }

  function preview(end) {
    // Freeze the visible date range and the counts before enabling any action.
    const week=weekly(end);
    const {days,title,detail,total}=week;
    const range=days[0].date+' to '+days[6].date;
    if(!total){
      modal('Weekly analysis',`<p>${esc(range)}</p><p>No doses due or logged in this period. Choose a week with activity to share.</p>`);
      return;
    }
    const active=days.filter(d=>d.total>0);
    const complete=active.filter(d=>d.taken===d.total).length;
    const message=['SmartMeds · Weekly analysis',range,title,detail,
      'All due doses marked taken on '+complete+' of '+active.length+' days with activity.'].join('\n');
    modal('Share weekly analysis',`
      <canvas id="week-preview" width="840" height="444" role="img" aria-label="Seven days of taken, skipped and unlogged dose counts"></canvas>
      <textarea id="week-message" readonly aria-label="Summary to share" rows="6"></textarea>
      <p class="hint">Only dates and dose counts are included. Names, medicines, notes and predictions stay private. Choose a trusted recipient.</p>
      <label class="include-chart" hidden><input type="checkbox" checked> Attach the daily chart</label>
      <button class="btn primary" id="send-week" type="button" hidden>Choose sharing app</button>
      <div class="share-options">
        <button class="btn outline" type="button" id="copy-week">Copy summary</button>
        <a class="btn outline" id="download-week">Save chart (PNG)</a>
      </div>
      <p class="hint" role="status" id="share-result"></p>`);
    dialog.scrollTop=0;
    const canvas=$('#week-preview'), field=$('#week-message'), send=$('#send-week');
    const include=$('.include-chart'), toggle=include.querySelector('input');
    const feedback=$('#share-result'), download=$('#download-week');
    field.value=message;
    draw(canvas,week);
    download.href=canvas.toDataURL('image/png');
    download.download='SmartMeds-week-'+end+'.png';

    const plain={title:'SmartMeds weekly analysis',text:message};
    const supported=payload=>{
      try {return typeof navigator.share==='function' &&
        (navigator.canShare ? navigator.canShare(payload) : !payload.files);}
      catch {return false;}
    };
    const fallback='Copy the summary or save the chart, then attach it in your messaging app.';
    let withFile=null;
    send.hidden=!supported(plain);
    if(send.hidden)feedback.textContent=fallback;

    // Prepare the PNG before the click, preserving native user activation.
    if(!send.hidden && navigator.canShare && typeof File==='function'){
      canvas.toBlob(blob=>{
        if(!blob || !canvas.isConnected || !dialog.open || send.disabled)return;
        const file=new File([blob],download.download,{type:'image/png'});
        const candidate={...plain,files:[file]};
        if(supported(candidate)){
          withFile=candidate;
          include.hidden=false;
        }
      },'image/png');
    }
    send.onclick=async()=>{
      const payload=withFile && toggle.checked ? withFile : plain;
      send.disabled=true;
      toggle.disabled=true;
      feedback.textContent='';
      try {
        await navigator.share(payload);
      } catch(error) {
        if(error.name==='AbortError')feedback.textContent='Sharing cancelled.';
        else if(payload.files){
          toggle.checked=false;
          feedback.textContent='Could not share the chart. Try the summary alone or save the PNG.';
        } else feedback.textContent=fallback;
      } finally {
        send.disabled=false;
        toggle.disabled=false;
      }
    };
    $('#copy-week').onclick=async()=>{
      try {
        await navigator.clipboard.writeText(message);
        feedback.textContent='Summary copied.';
      } catch {
        field.focus();
        field.select();
        field.setSelectionRange(0,message.length);
        feedback.textContent='Summary selected. Use Copy on your device.';
      }
    };
  }

  return {weekly,draw,preview,button};
})();

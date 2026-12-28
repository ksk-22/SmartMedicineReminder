'use strict';
// Shared by the web and Flask editions. Parsing never writes to the schedule.
const reminderAssistant=(()=>{
  const clean=s=>s.trim().replace(/\s+/g,' ');
  const norm=s=>clean(s).toLowerCase().replace(/[.?!]+$/,'');
  const number='(?:[0-9]+(?:[.][0-9]+)?|one|two|three|half)';
  const quantity=new RegExp('\\b'+number+'\\s*(?:tablets?|capsules?|puffs?|drops?|softgels?|ml)\\b','ig');
  const timing=/\b(?:[01]?\d|2[0-3]):[0-5]\d\s*(?:[ap]\.?m\.?)?|\b(?:1[0-2]|0?[1-9])\s*[ap]\.?m\.?/ig;
  function parse(text,scan=false){
    const lines=text.split(/[\n;]+/).map(clean).filter(Boolean);
    const phrase=clean(text);
    const times=phrase.match(timing)||[];
    const frequency=/\b(?:twice|thrice|every \d+|times (a |per )?day|weekly|alternate|as needed)\b/i.test(phrase);
    const doses=phrase.match(quantity)||[];
    const many=times.length>1||doses.length>1||frequency;
    let time='';
    if(!many && times.length===1){
      const parts=times[0].toLowerCase().replace(/[.\s]/g,'').match(/^(\d+)(?::(\d\d))?([ap]m)?$/);
      if(parts){
        let h=Number(parts[1]);
        if(!parts[3] || (h>=1 && h<=12)){
          if(parts[3])h=h%12+(parts[3]==='pm'?12:0);
          time=String(h).padStart(2,'0')+':'+(parts[2]||'00');
        }
      }
    }
    const named=lines.find(l=>/^(medicine|medication|drug|name)\s*[:=-]/i.test(l));
    const first=(named||lines[0]||'').replace(/^(medicine|medication|drug|name)\s*[:=-]\s*/i,'');
    let name=first.replace(/^(?:please )?(?:add|create|set up|new|schedule)\s+(?:a |an )?(?:medicine |medication |reminder (?:for )?)?/i,'')
      .replace(/^(?:take|for)\s+/i,'').replace(quantity,'').trim().replace(/^of /i,'')
      .split(/\s+(?:at|daily|once|every|time|take|dose|dosage|tomorrow|today)\b|[,;]|\s+[-–]\s+/i)[0].replace(timing,'');
    name=clean(name);
    if(!/[a-z]/i.test(name)||/^(a|add|new|reminder|medicine|medication|a reminder|prescription|rx|tablets?|capsules?)$/i.test(name)||name.length>54||many)name='';
    const dose=many||/(?:\d\s*[-–/]\s*\d|[¼½¾]|\b\d+\s+(?:and )?(?:a )?half\b|(?:^|\s)\.\d+)/i.test(phrase)?'':doses[0]||'';
    const type=/tablet/i.test(dose)?'Tablet':/capsule/i.test(dose)?'Capsule':/softgel/i.test(dose)?'Softgel':'';
    const repeat=many?'':/\b(daily|every day|each day)\b/i.test(phrase)?'Daily':/\b(once|one[- ]time)\b/i.test(phrase)?'Once':'';
    const start=/\btomorrow\b/i.test(phrase)?shift(today(),1):/\btoday\b/i.test(phrase)?today():'';
    return {name,dose,time,type,repeat,start,source:scan?'scan':'command'};
  }

  let loading;
  const cdn='https://cdn.jsdelivr.net/npm/';
  function library(){
    if(!loading)loading=new Promise((resolve,reject)=>{
      const tag=document.createElement('script');
      tag.crossOrigin='anonymous';
      tag.integrity='sha384-r1ru3tcf6FhnCFR4B7pIFG+BhFF9LlFtz/P1y4pblWn3AGs9y3lBx5SKLNf4+rED';
      tag.src=cdn+'tesseract.js@6.0.1/dist/tesseract.min.js';
      tag.onload=()=>resolve(window.Tesseract);
      tag.onerror=()=>{loading=null;reject(new Error('OCR unavailable'));};
      document.head.append(tag);
    });
    return loading;
  }
  async function readLabel(canvas){
    const engine=await library();
    let worker;
    try{
      worker=await engine.createWorker('eng',1,{
        workerPath:cdn+'tesseract.js@6.0.1/dist/worker.min.js',
        corePath:cdn+'tesseract.js-core@6.1.2/tesseract-core-lstm.wasm.js',
        langPath:cdn+'@tesseract.js-data/eng@1.0.0/4.0.0_best_int',
        cacheMethod:'none',errorHandler:()=>{}
      });
      const result=await worker.recognize(canvas);
      return result.data.text.trim().slice(0,1500);
    }finally{if(worker)await worker.terminate();}
  }
  function open(respond,report){
    const speech=window.SpeechRecognition||window.webkitSpeechRecognition;
    const mic='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v4"/></svg>';
    const camera='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M2 6h5l2-3h6l2 3h5v15H2Z"/><circle cx="12" cy="13" r="4"/></svg>';
    modal('Reminder assistant',`
      <div class="assistant-intro"><span>${icon('assistant',28)}</span>
        <h3>How can I help?</h3>
        <p>Ask about your schedule or set a reminder.</p></div>
      <div class="quick-commands">${['Next dose','Weekly report','List medicines','Add a reminder','Edit medicine','Remove medicine'].map((t,i)=>'<button type="button">'+icon(['clock','report','medicines','plus','edit','trash'][i],17)+t+'</button>').join('')}</div>
      <section class="scan-card">
        <h3>Scan a label</h3>
        <p class="hint">Use one printed English label. Check the details before you save.</p>
        <div class="tool-line"><button type="button" class="btn primary" id="photo">${camera}Camera</button>
        <button type="button" class="btn outline" id="upload">Choose photo</button></div>
      </section>
      <input type="file" hidden id="picture" accept="image/jpeg,image/png,image/webp">
      <input type="file" hidden id="capture" accept="image/*" capture="environment">
      <div id="camera-area" hidden><video id="camera-view" playsinline muted autoplay></video>
        <div class="tool-line"><button class="btn primary" type="button" id="take-photo">Capture</button>
        <button type="button" class="btn outline" id="stop-photo">Cancel camera</button></div></div>
      <div id="scan-area" hidden><label>Check the text for one medicine<textarea rows="5" id="scan-text" maxlength="1500"></textarea></label>
        <button type="button" id="draft" class="btn outline">Review reminder</button></div>
      <p class="hint privacy-note">Use fictional data only. Photos stay on this device. Your browser may process speech online.</p>
      <div class="assistant-result demo-answer answer" role="status"></div>
      <section class="composer">
        <label class="voice-output"><input type="checkbox" id="spoken">Read replies aloud</label>
        <div class="voice-input"><input name="message" aria-label="Message" required autocomplete="off" maxlength="250" placeholder="Add Sample A at 8 AM">
          <button type="button" class="btn outline" id="mic" aria-label="Voice input" aria-pressed="false">${mic}</button>
          <button type="submit" class="btn primary" aria-label="Ask" title="Ask">${icon('right',21)}</button>
        </div>
      </section>`,null,({message})=>answer(message));
    const box=$('.assistant-result'), input=$('dialog [name=message]'), spoken=$('#spoken'), listen=$('#mic');
    const video=$('#camera-view'), scan=$('#scan-text'), panel=$('#scan-area');
    const live=()=>dialog.open && box.isConnected;
    let recognition, stream, generation=0;
    function stopCamera(){
      stream?.getTracks().forEach(track=>track.stop());
      stream=null;video.srcObject=null;
      video.parentElement.hidden=true;
    }
    function stopVoice(){
      const old=recognition;recognition=null;old?.abort();
      listen.setAttribute('aria-pressed','false');
      if(spoken.checked)window.speechSynthesis?.cancel();
    }
    function leave(){
      stopCamera();stopVoice();generation++;
      observer.disconnect();dialog.removeEventListener('close',leave);
    }
    const observer=new MutationObserver(()=>{if(!live())leave();});
    observer.observe(dialog,{childList:true});
    dialog.addEventListener('close',leave);
    if(!window.speechSynthesis)spoken.parentElement.hidden=true;
    spoken.onchange=()=>{if(!spoken.checked)window.speechSynthesis?.cancel();};
    function say(text){
      if(!live())return;
      box.textContent=text;
      requestAnimationFrame(()=>{
        if(live() && panel.hidden)dialog.scrollTop=dialog.scrollHeight;
      });
      if(spoken.checked&&window.speechSynthesis){
        speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(text));
      }
    }
    function option(label,run,act){
      const b=document.createElement('button');
      b.type='button';b.className='btn outline';b.textContent=label;
      if(act)b.dataset.act=act;
      else b.onclick=()=>{if(!account.busy()&&live())run();};
      box.append(b);
    }
    function review(text,isScan=false){
      const draft=parse(text,isScan);
      if(isScan){draft.source='scan';}
      medicineForm(null,draft);
    }
    async function answer(message){
      if(!live())return;
      const q=clean(message), key=norm(q);
      if(!key)return;
      const token=++generation;
      stopCamera();panel.hidden=true;
      const match=key.match(/^(?:please )?(remove|delete|edit|update|change)\b\s*(.*)$/);
      if(match){
        const remove=['remove','delete'].includes(match[1]);
        const query=match[2].replace(/^(?:my |the )?(?:medicine|medication|reminder)(?: for)?\s*/,'').split(/\s+(?:to|at)\s+/)[0];
        const exact=data.meds.filter(m=>norm(m.name)===query);
        const choices=exact.length?exact:data.meds.filter(m=>norm(m.name).includes(query));
        if(!choices.length)return say('No matching reminder. Try the saved medicine name.');
        say((remove?'Choose the reminder to remove.':'Choose the reminder to edit.')+' You will review it first.');
        for(const m of choices){
          option(m.name+' · '+timeText(m.time)+' · '+m.dose,()=>{
            const item=data.meds.find(x=>x.id===m.id);
            if(!item)return say('That reminder has changed. Please ask again.');
            if(!remove)return medicineForm(item);
            confirmRemoval(item);
          });
        }
        return;
      }
      if(/^(?:please )?(?:add|create|set up|new|schedule)\b/.test(key)){
        say('Review the name, dose, time and frequency before saving.');
        if(/^(?:add|add a reminder|add medicine|new medicine|create reminder)$/.test(key))
          option('Open form',null,'add');
        else option('Review reminder',()=>review(q));
        return;
      }
      try{
        const [text,cmd,label]=await respond(q);
        if(token!==generation||!live())return;
        say(text);
        if(cmd==='report')option(label||'Open weekly report',report);
        if(cmd==='add')option('Open form',null,'add');
        if(cmd==='list'||cmd==='medicines')option('View medicines',()=>{dialog.close();location.hash='medicines';});
      }catch{say('Could not read the schedule. Try again.');}
    }
    for(const b of document.querySelectorAll('.quick-commands button'))b.onclick=()=>{
      stopVoice();input.value=b.textContent;answer(input.value);
    };
    listen.onclick=()=>{
      if(!speech)return say('Voice input is unavailable here. Try keyboard dictation.');
      if(recognition){stopVoice();say('Listening stopped.');return;}
      stopCamera();window.speechSynthesis?.cancel();
      const rec=recognition=new speech();
      rec.lang='en-IN';rec.interimResults=false;rec.continuous=false;
      rec.onresult=e=>{
        if(!live()||rec!==recognition)return;
        input.value=e.results[0][0].transcript;
        answer(input.value);
      };
      rec.onerror=()=>{if(live()&&rec===recognition)say('No speech captured. Check microphone access or type your request.');};
      rec.onend=()=>{if(rec===recognition){recognition=null;listen.setAttribute('aria-pressed','false');}};
      try{rec.start();listen.setAttribute('aria-pressed','true');box.textContent='Listening…';}
      catch{stopVoice();say('Voice recognition could not start.');}
    };
    async function scanImage(source){
      const token=++generation;
      stopVoice();panel.hidden=true;
      box.textContent='Reading the label on this device…';
      let bitmap,timeout;
      try{
        if(source instanceof File){
          if(source.size>12000000||!source.type.startsWith('image/'))throw Error('Image size');
          bitmap=await createImageBitmap(source);
          source=bitmap;
        }
        const w=source.videoWidth||source.width,h=source.videoHeight||source.height;
        if(!w||!h)throw Error('Missing image');
        const scale=Math.min(2,2000/Math.max(w,h));
        const canvas=document.createElement('canvas');
        canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
        const ctx=canvas.getContext('2d');
        ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.drawImage(source,0,0,canvas.width,canvas.height);stopCamera();
        const text=await Promise.race([readLabel(canvas),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Timeout')),45000);})]);
        if(!live()||generation!==token)return;
        panel.hidden=false;scan.value=text;
        panel.scrollIntoView({block:'center'});
        say(text?'Correct any scan errors, then review one reminder.':'No clear text detected. Type the instructions or take another photo.');
      }catch{
        if(live()&&generation===token){
          panel.hidden=false;scan.value='';panel.scrollIntoView({block:'center'});
          say('Unable to read this photo. Check your connection, use a clear JPG or PNG under 12 MB, or enter the text.');
        }
      }finally{clearTimeout(timeout);bitmap?.close();if(token===generation)stopCamera();}
    }
    $('#photo').onclick=async()=>{
      stopVoice();stopCamera();
      if(!navigator.mediaDevices?.getUserMedia)return $('#capture').click();
      const token=++generation;
      try{
        const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
        if(!live()||generation!==token){media.getTracks().forEach(t=>t.stop());return;}
        stream=media;video.srcObject=media;video.parentElement.hidden=false;video.parentElement.scrollIntoView({block:'center'});
        panel.hidden=true;box.textContent='Center a single fictional label in the frame.';
      }catch{if(live())say('Camera access unavailable. Use Choose photo or enter the details.');}
    };
    $('#stop-photo').onclick=()=>{stopCamera();box.textContent='';};
    $('#take-photo').onclick=()=>scanImage(video);
    $('#upload').onclick=()=>{stopCamera();stopVoice();$('#picture').click();};
    for(const file of [$('#picture'),$('#capture')])file.onchange=()=>{
      if(file.files[0])scanImage(file.files[0]);file.value='';
    };
    $('#draft').onclick=()=>{if(scan.value.trim())review(scan.value,true);else say('Enter text for one medicine first.');};
  }
  return {open,parse};
})();

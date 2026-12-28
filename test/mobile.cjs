// Run from the repository root. Optional OCR_MODULES points to pinned npm dependencies.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {createServer}=require('node:http');
const {readFileSync}=require('node:fs');
const {extname,join}=require('node:path');
const root='/SmartMedicineReminder/';
const modules=process.env.OCR_MODULES;
const vendor=new Map([
  ['tesseract.js@6.0.1/dist/tesseract.min.js','tesseract.js/dist/tesseract.min.js'],
  ['tesseract.js@6.0.1/dist/worker.min.js','tesseract.js/dist/worker.min.js'],
  ['tesseract.js-core@6.1.2/tesseract-core-lstm.wasm.js','tesseract.js-core/tesseract-core-lstm.wasm.js'],
  ['@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz','@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz']
]);
const server=createServer((req,res)=>{
  try{
    const key=req.url.slice(root.length)||'index.html';
    const file=vendor.get(req.url.slice(8));
    let value;
    if(modules && req.url.startsWith('/vendor/') && file)value=readFileSync(join(modules,file));
    else if(!req.url.startsWith(root)||!/^[\w.-]+$/.test(key))throw Error();
    else if(key==='firebase-config.js')value='window.SMARTMEDS_CONFIG={};';
    else {
      value=readFileSync(join('docs',key));
      if(modules&&key==='assistant.js')value=value.toString().replace("'https://cdn.jsdelivr.net/npm/'","location.origin+'/vendor/'");
    }
    res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png'})[extname(key)]||'application/octet-stream');
    res.end(value);
  }catch{res.writeHead(404).end();}
});
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
  try{
    await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
    const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'Asia/Kolkata'});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      navigator.share=async p=>window.sent=[p.text,p.files?.[0]?.type];
      navigator.canShare=()=>true;
      window.SpeechRecognition=class{
        start(){setTimeout(()=>{this.onresult({results:[[{transcript:'Add Sample A 1 tablet at 8 AM daily'}]]});this.onend();},10);}
        abort(){}
      };
      const canvas=document.createElement('canvas');
      canvas.width=800;canvas.height=380;
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,800,380);
      ctx.fillStyle='black';ctx.font='bold 54px sans-serif';
      ['Sample A','1 tablet','08:00 AM daily'].forEach((s,i)=>ctx.fillText(s,60,90+i*100));
      navigator.mediaDevices.getUserMedia=async()=>{setTimeout(()=>ctx.fillRect(0,0,1,1),150);return window.camera=canvas.captureStream(5);};
    });
    await page.goto('http://127.0.0.1:'+server.address().port+root);
    const close=()=>page.keyboard.press('Escape');
    const assistant=()=>page.click('[data-shortcut=assistant]');
    const submit=()=>page.click('dialog [type=submit]');
    const hasSample=()=>page.evaluate(()=>data.meds.some(m=>m.name==='Sample A'));
    const fields=()=>page.evaluate(()=>['name','dose','time','repeat'].map(n=>document.querySelector('dialog [name='+n+']').value));
    const expected=['Sample A','1 tablet','08:00','Daily'];
    await page.waitForSelector('#mobile-tabs');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
    if(process.env.PREVIEW)await page.waitForTimeout(400);if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+'home.png'});
    const next=page.locator('.spotlight [data-act=take]');
    const id=await next.getAttribute('data-key');
    assert.equal(id,await page.locator('.next-row [data-act=take]').getAttribute('data-key'));
    assert.equal(await page.locator('.dial').count(),1);
    assert.equal(await next.evaluate(el=>el.getBoundingClientRect().bottom<innerHeight),true);
    await page.locator('.trend-days button').first().click();
    assert.equal(await next.count(),0);
    await page.click('.date-context [data-act=today]');
    assert.equal(await next.getAttribute('data-key'),id);
    await page.click('.family-overview button');
    assert.match(await page.innerText('dialog'),/Guest preview/);
    await close();
    await page.click('[data-shortcut=family]');
    assert.match(await page.innerText('dialog'),/Guest preview/);
    await close();
    await assistant();
    if(process.env.PREVIEW)await page.waitForTimeout(400);if(process.env.PREVIEW)await page.screenshot({path:process.env.PREVIEW+'assistant.png'});
    assert.equal(await page.locator('dialog').evaluate(d=>d.clientWidth===innerWidth&&d.scrollWidth===innerWidth),true);
    await page.click('#mic');
    await page.click('.assistant-result button');
    assert.deepEqual(await fields(),expected);
    assert.equal(await hasSample(),false);
    await submit();
    assert.equal(await hasSample(),true);
    await assistant();
    await page.fill('[name=message]','Remove Sample A');
    await submit();await page.click('.assistant-result button');
    assert.equal(await hasSample(),true);
    await submit();
    assert.equal(await hasSample(),false);
    assert.equal(await page.evaluate(()=>reminderAssistant.parse('Add Sample A 1/2 tablet 8 AM').dose),'');
    assert.equal(await page.evaluate(()=>reminderAssistant.parse('Sample A 8 AM and 10 PM').time),'');
    await assistant();
    await page.click('#photo');
    await page.waitForFunction(()=>document.querySelector('#camera-view').videoWidth>0);
    if(modules){
      await page.click('#take-photo');
      await page.waitForSelector('#scan-text',{timeout:50000});
      const label=await page.inputValue('#scan-text');
      console.log('OCR result',label);
      assert.match(label,/Sample A/);
      await page.click('#draft');
      assert.deepEqual(await fields(),expected);
      assert.equal(await hasSample(),false);
    }
    await close();
    await page.waitForFunction(()=>camera.getTracks()[0].readyState==='ended');
    await page.click('#mobile-tabs a[href="#analytics"]');
    await page.waitForSelector('.chart-legend');
    assert.equal(await page.locator('.chart-legend span').count(),3);
    assert.equal(await page.locator('.chartpanel .skip-fill').count(),1);
    await page.locator('.share-week').first().click();
    await page.waitForSelector('.include-chart');
    await page.click('#send-week');
    const [msg,mime]=await page.evaluate(()=>window.sent);
    assert.equal(mime,'image/png');
    assert.match(msg,/taken/);
    assert.equal(await page.evaluate(()=>data.meds.some(m=>sent[0].includes(m.name))),false);
    await close();
    await page.waitForFunction(()=>navigator.serviceWorker.controller);
    await page.context().setOffline(true);
    await page.reload();
    await page.waitForSelector('#offline');
    await assistant();
    assert.deepEqual(errors,[]);
    console.log('Passed mobile navigation, simulated voice/camera, add/delete confirmations, weekly sharing and offline launch.');
  }finally{server.close();await browser.close();}
}
run().catch(error=>{console.error(error);process.exitCode=1;});

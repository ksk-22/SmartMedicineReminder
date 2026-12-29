// Browser profiles only. System alarm delivery requires a real phone.
const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createServer}=require('node:http');
const server=createServer((req,res)=>{
  try {
    const file=req.url==='/'?'index.html':req.url.slice(1);
    if(!/^[\w-]+\.[a-z0-9]+$/.test(file))throw Error();
    const contents=file==='firebase-config.js'?'window.SMARTMEDS_CONFIG={};':readFileSync('docs/'+file);
    res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'})[file.split('.').pop()]||'application/octet-stream');
    res.end(contents);
  } catch {res.writeHead(404).end();}
});
async function test(engine,name){
  const profile=await engine.launchPersistentContext('',{executablePath:engine===chromium?process.env.CHROMIUM_PATH:undefined,...devices[name],timezoneId:'Asia/Kolkata',reducedMotion:'reduce'});
  try{

    const page=await profile.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.clock.setFixedTime(new Date('2026-12-29T07:30:00Z'));
    await page.goto('http://127.0.0.1:'+server.address().port+'/');
    const tap=sel=>page.locator(sel).first().tap();
    const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth)));
    await fit();
    await tap('.spotlight [data-act=take]');
    await page.reload();
    assert.equal(await page.locator('.stat strong').first().innerText(),'3');
    await tap('[data-shortcut=family]');await fit();await tap('dialog [data-act=close]');
    await tap('[data-shortcut=assistant]');await fit();await tap('dialog [data-act=close]');
    await tap('#mobile-tabs [href="#analytics"]');await page.waitForSelector('.chartpanel');await fit();
    await tap('#mobile-tabs [href="#dashboard"]');await page.waitForSelector('.spotlight');
    await page.evaluate(()=>{
      const base={name:'Private',dose:'Secret',time:'16:00',repeat:'Daily',start:today(),type:'Tablet',color:'blue'};
      data.meds=[{...base,id:'a'},{...base,id:'b'},{...base,id:'c',repeat:'Once',time:'18:00'},
        {...base,id:'d',repeat:'Once',time:'11:00'},{...base,id:'e',start:shift(today(),7)}];
      data.logs={[today()+'_a']:{med:data.meds[0],day:today(),status:'Skipped'}};
      data.snoozes={[today()+'_b']:+new Date(today()+'T16:15')};
      render();
    });
    await tap('#alerts');await fit();await tap('[data-act=calendar-alerts]');await fit();
    const [download]=await Promise.all([page.waitForEvent('download'),tap('#calendar-download')]);
    const contents=readFileSync(await download.path(),'utf8');
    assert.equal(contents.match(/BEGIN:VEVENT/g).length,8);
    assert.equal(contents.match(/TRIGGER:PT0S/g).length,8);
    assert.match(contents,/DTSTART:20261229T104500Z\r\n/);
    assert.match(contents,/DTSTART:20261229T123000Z/);
    assert.doesNotMatch(contents,/Private|Secret|DTSTART:20261229T103000Z|DTSTART:20270105/);
    await tap('dialog [data-act=close]');
    await page.evaluate(()=>{data.meds=[];data.logs={};render()});
    await tap('#alerts');await tap('[data-act=calendar-alerts]');
    assert.equal(await page.locator('#calendar-download').count(),0);
    assert.deepEqual(errors,[]);
    if(engine===chromium){
      const ctx=page.context();
      await ctx.grantPermissions(['notifications'],{origin:new URL(page.url()).origin});
      await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
      const worker=ctx.serviceWorkers()[0];
      // Dispatch a synthetic push event to a real worker with no open tabs.
      await page.close();
      const result=await worker.evaluate(async()=>{
        const calls=[];
        const reg=self.registration;
        const show=reg.showNotification.bind(reg);
        reg.showNotification=async(title,options)=>{
          calls.push([title,options.body]);
          if(Notification.permission==='granted')await show(title,options);
        };
        const event=new PushEvent('push',{data:JSON.stringify({data:{kind:'smartmeds-due',text:'Private'}})});
        let task;
        event.waitUntil=p=>{task=p;};
        self.dispatchEvent(event);
        await task;
        if(Notification.permission!=='granted')return {calls,displayed:false};
        const alerts=await self.registration.getNotifications();
        const result=alerts.map(n=>[n.title,n.body]);alerts.forEach(n=>n.close());return result;
      });
      assert.deepEqual(result.calls,[['SmartMeds','A scheduled reminder is due. Open your dashboard.']]);
      console.log('Closed-tab synthetic push handler passed. Browser display verified:',result.displayed);
    }
    console.log(name,engine.name(),'passed touch, layout, persistence and calendar checks.');
  }finally{await profile.close();}
}
(async()=>{
  await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
  try{await test(chromium,'Pixel 7');await test(webkit,'iPhone 15');}
  finally{server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

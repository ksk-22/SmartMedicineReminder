// Test the GitHub Pages edition without a live Firebase account.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');
async function run(){
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    const page=await browser.newPage({timezoneId:'Asia/Kolkata'});
    page.setDefaultTimeout(5000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/firebase-config.js',r=>r.fulfill({contentType:'application/javascript',body:'window.SMARTMEDS_CONFIG={firebase:null};'}));
    await page.goto(pathToFileURL(resolve('docs/index.html')).href);
    const state=()=>page.evaluate(()=>localStorage.getItem('smartmeds-demo-v1'));
    const initial=await state();
    await page.click('[data-tool=report]');
    assert.match(await page.innerText('#estimate'),/Needs 20/);
    await page.click('#example');
    assert.match(await page.innerText('#estimate'),/\d+%.*\n56 logs/);
    const [download]=await Promise.all([page.waitForEvent('download'),page.click('.export-png')]);
    assert.equal(await download.failure(),null);
    assert.match(download.suggestedFilename(),/\.png$/);
    await page.keyboard.press('Escape');
    await page.click('[data-tool=assistant]');
    await page.fill('dialog input[name=message]','what is due?');
    await page.click('dialog [type=submit]');
    assert.match(await page.innerText('.demo-answer'),/pending today/);
    await page.getByText('Weekly report',{exact:true}).last().click();
    await page.click('.demo-answer button');
    await page.waitForSelector('.weekly-png');
    await page.keyboard.press('Escape');
    await page.click('[data-tool=assistant]');
    await page.getByText('Add a reminder',{exact:true}).click();
    await page.click('.demo-answer button');
    await page.waitForSelector('dialog input[name=dose]');
    await page.keyboard.press('Escape');
    assert.equal(await state(),initial);
    await page.click('nav a[href="#analytics"]');
    await page.click('#run-example');
    assert.match(await page.innerText('#analysis-result'),/56 logs/);
    await page.click('nav a[href="#dashboard"]');
    await page.click('[data-act=overview][data-key=Pending]');
    assert.equal(await page.locator('.dose-card').count(),2);
    await page.click('[data-act=overview][data-key=Pending]');
    await page.click('#toggle');
    assert.equal(await page.getAttribute('#toggle','aria-expanded'),'false');
    await page.click('#toggle');
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:850});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      const tops=await page.locator('.stat').evaluateAll(cards=>cards.map(c=>c.offsetTop));
      assert.equal(new Set(tops).size,1);
      if(width<=800)await page.click('#toggle');
      await page.click('[data-tool=report]');
      assert(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth));
      await page.keyboard.press('Escape');
    }
    await page.click('.priority [data-act=take]');
    assert.equal(await page.locator('.stat strong').first().innerText(),'3');
    await page.locator('[data-act=details]').nth(2).click();
    await page.click('dialog [data-act=undo]');
    assert.equal(await page.locator('.stat strong').first().innerText(),'2');
    await page.click('[data-act=theme]');
    await page.click('nav a[href="#analytics"]');
    await page.click('#export-week');
    await page.waitForSelector('.weekly-png');
    await page.keyboard.press('Escape');
    for(const width of [320,390,768,1024,1280]){
      await page.setViewportSize({width,height:820});
      for(const hash of ['medicines','history','analytics','dashboard']){
        await page.evaluate(id=>{location.hash=id;},hash);
        await page.locator('nav a[aria-current][href="#'+hash+'"]').waitFor({state:'attached'});
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Passed report, PNG, model example, assistant, data preservation and layout checks.');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

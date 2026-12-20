// Run from the repository root with Playwright and Chromium installed.
// The local page uses guest mode, fixed times, and no external services.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {resolve}=require('node:path');

async function run() {
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined, args:['--disable-gpu']});
  try {
    const page=await browser.newPage({timezoneId:'Asia/Kolkata',colorScheme:'light'});
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    page.setDefaultTimeout(6000);
    await page.clock.install({time:new Date('2026-12-20T08:00:00Z')});
    await page.route('**/firebase-config.js',r=>r.fulfill({
      contentType:'application/javascript',body:'window.SMARTMEDS_CONFIG={firebase:null,emailService:false};'
    }));
    await page.goto(pathToFileURL(resolve('docs/index.html')).href);
    const act=(name,root=page)=>root.locator('[data-act="'+name+'"]:visible').first().click();
    const text=sel=>page.locator(sel).first().innerText();
    const selected=()=>page.locator('.daycell[aria-pressed=true]').getAttribute('data-key');
    assert.equal(await selected(),'2026-12-20');
    assert.equal(await text('.ring strong'),'50%');
    await act('theme');
    await act('profile');
    await page.locator('input[value=Cat]').check();
    await page.locator('dialog [type=submit]').click();
    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    assert.equal(await page.locator('.profile .avatar').getAttribute('data-face'),'Cat');
    await page.locator('[data-key=week]').click();
    assert.equal(await text('.chartstats b'),'90%');
    assert.equal(await page.locator('.bar').count(),7);
    await page.locator('.bar').nth(4).click();
    assert.equal(await selected(),'2026-12-18');
    await act('week-jump');
    assert.equal(await selected(),'2026-12-11');
    await page.locator('nav [href="#history"]').click();
    await act('chart-back');
    assert.match(await text('.chartstats'),/No doses due/);
    await act('chart-now');
    await page.locator('.bar').last().click();
    await page.locator('.daycell[aria-pressed=true]').waitFor();
    assert.equal(await selected(),'2026-12-20');
    await page.clock.fastForward(31*60000);
    await page.locator('#alerts[data-count="1"]').waitFor();
    await act('alerts');
    await act('read');
    assert.equal(await page.locator('#alerts').getAttribute('data-count'),'');
    await act('take',page.locator('#feed'));
    assert.equal(await text('.chartstats b'),'91%');
    await page.emulateMedia({reducedMotion:'reduce'});
    await act('profile');
    assert.equal(await page.locator('dialog').evaluate(el=>getComputedStyle(el).animationName),'none');
    await act('close');
    for(const width of [320,375,768,1024,1360]){
      await page.setViewportSize({width,height:820});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
    }
    assert.deepEqual(errors,[]);
    console.log('Passed theme, avatar, calendar, adherence, notification, motion and layout checks.');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});

// Run against a disposable, local python -m smartmeds server.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');

async function run(){
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    const page = await browser.newPage({timezoneId:'Asia/Kolkata',viewport:{width:1440,height:1400}});
    const errors = [];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(5000);
    const username = 'test'+randomUUID().slice(0,8);
    const password = randomUUID();
    const act = name => page.locator('[data-act="'+name+'"]:visible').first().click();
    const credentials = async ()=>{
      await page.fill('[name=username]',username);
      await page.fill('[name=password]',password);
    };
    await page.goto('http://127.0.0.1:5000/');
    await credentials();
    await page.check('[name=sample]');
    await page.click('[value=register]');
    await act('report');
    await page.waitForFunction(()=>document.querySelector('.plot')?.naturalWidth>0);
    assert.match(await page.innerText('dialog'),/56 logged doses/);
    await page.keyboard.press('Escape');
    await act('ask');
    await page.fill('[name=message]','add a reminder');
    await page.click('dialog [type=submit]');
    await page.click('.answer [data-act=add]');
    await page.fill('dialog [name=name]','My example');
    await page.fill('dialog [name=dose]','Sample');
    await page.fill('dialog [name=start]',await page.locator('.daycell[aria-pressed=true]').getAttribute('data-key'));
    const time = await page.evaluate(()=>clock(new Date().getHours()*60+new Date().getMinutes()));
    await page.fill('dialog [name=time]',time);
    const save = page.waitForResponse(r=>r.url().endsWith('/api/state'));
    await page.click('dialog [type=submit]');
    assert.equal((await save).status(),200);
    await page.reload();
    await page.getByText('My example',{exact:true}).first().waitFor();
    await page.locator('#notices').getByText('My example').waitFor({timeout:35000});
    await page.locator('.row button.identity').filter({hasText:'My example'}).first().click();
    const [logged] = await Promise.all([page.waitForResponse(r=>r.url().endsWith('/api/state'),{timeout:10000}),act('skip')]);
    assert.equal((await logged).status(),200);
    await page.locator('#notices').getByText('My example').waitFor({state:'hidden'});
    for(const width of [360,768,1440]){
      await page.setViewportSize({width,height:850});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await act('profile');
    await act('signout');
    await credentials();
    await page.click('[value=login]');
    await page.getByText('My example',{exact:true}).first().waitFor();
    assert.deepEqual(errors,[]);
    console.log('Passed signup, report, assistant, save, layout, logout and login.');
  } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});

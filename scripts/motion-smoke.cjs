/* Browser regression checks against a separate, disposable test instance. */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const base = process.env.E2E_TEST_BASE_URL;
if (!base || process.env.E2E_ALLOW_TEST_DATA !== '1') throw new Error('Use a disposable test database; set E2E_TEST_BASE_URL and E2E_ALLOW_TEST_DATA=1.');
const output = 'target/motion-checks'; fs.mkdirSync(output, {recursive:true});
const results = [], errors = [];
const password = 'MotionDemo2026!';
const stamp = Date.now();
let browser;
async function step(name, fn) { await fn(); results.push(name); console.log('PASS', name); }
async function capture(page,name) { await page.evaluate(() => Promise.allSettled(document.getAnimations().filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished))); await page.screenshot({path:`${output}/${name}.png`,fullPage:true}); }
async function overflow(page) { assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow'); }
async function api(page,path,options) { return page.evaluate(({path,options})=>App.api(path,options),{path,options}); }
async function login(page,email) {
    await page.goto(base+'/login'); await page.locator('#email').fill(email); await page.locator('#password').fill(password);
    await page.locator('[type=submit]').click(); await page.waitForURL('**/home');
}
async function account(page,i) {
    const email=`motion-${stamp}-${i}@example.test`;
    await page.goto(base+'/register'); await page.locator('#email').fill(email); await page.locator('#password').fill(password);
    await page.locator('#passwordConfirmation').fill(password); await page.locator('[type=submit]').click(); await page.waitForURL('**/login?registered=1');
    await login(page,email); return email;
}
async function profile(page,name) {
    await page.goto(base+'/profile/edit');
    await page.locator('#fullName').fill(name); await page.locator('#birthday').fill('2000-06-15');
    await page.locator('#gender').selectOption('FEMALE'); await page.locator('#lookingFor').selectOption('ANY');
    await page.locator('#currentCity').fill('Đà Nẵng'); await page.locator('#bio').fill('Hồ sơ giả lập dành cho kiểm tra giao diện.');
    await page.locator('[data-save-profile]').click(); await page.locator('[data-page-success]').waitFor({state:'visible'});
    await page.locator('[data-upload-image] input').setInputFiles(`${output}/avatar.png`);
    await page.locator('[data-upload-image] button').click(); await page.locator('[data-edit-images] img').waitFor();
}
(async()=>{
    browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
    const ctx=await browser.newContext({viewport:{width:1440,height:1000},colorScheme:'light'});
    await ctx.addInitScript(() => { addEventListener('pagereveal', event => { window.__nativeTransitionSeen = Boolean(event.viewTransition); }); });
    const a=await ctx.newPage(); a.on('pageerror',e=>errors.push(e.message));
    await a.setContent('<body style="background:#f5d7c3;width:400px;height:500px"><h1>Hẹn Gặp</h1></body>');
    await a.screenshot({path:`${output}/avatar.png`});
    await step('Login artwork, pointer depth and responsive layout',async()=>{
        await a.goto(base+'/login'); await a.locator('[data-connection-scene]').waitFor();
        await capture(a,'login-desktop'); await overflow(a);
        const scene=a.locator('[data-connection-scene]');const rect=await scene.boundingBox();
        await a.mouse.move(rect.x+rect.width*.85,rect.y+rect.height*.7);
        await a.waitForFunction(()=>document.querySelector('.scene-sun').style.transform && !document.querySelector('.scene-sun').style.transform.includes('(0.00px, 0.00px'));
        await a.setViewportSize({width:390,height:844}); await overflow(a); await capture(a,'login-mobile');
        await a.setViewportSize({width:1440,height:1000});
    });
    let email;
    await step('Register/login, once-only welcome and profile setup',async()=>{
        email=await account(a,'a'); await a.locator('[data-welcome-note]:not([hidden])').waitFor();
        await a.reload(); assert(await a.locator('[data-welcome-note]').isHidden());
        await profile(a,'An (Kiểm thử giao diện)'); await login(a,email);
        await a.locator('[data-welcome-name]').filter({hasText:'An (Kiểm thử giao diện)'}).waitFor();
        await capture(a,'home-desktop'); await overflow(a);
    });
    await step('Native navigation, Back and realtime reconnect',async()=>{
        await a.locator('.app-navbar a[href="/random-match"]').click(); await a.waitForURL('**/random-match');
        await a.waitForFunction(() => window.__nativeTransitionSeen === true);
        await a.waitForFunction(async()=>Boolean((await App.connectRealtime())?.connected));
        await a.goBack(); await a.waitForURL('**/home');
        await a.waitForFunction(async()=>Boolean((await App.connectRealtime())?.connected));
        await a.reload(); assert(await a.locator('[data-welcome-note]').isHidden());
    });
    await step('Dark theme, mobile pages and reduced motion',async()=>{
        await a.locator('[data-theme-toggle]').click(); assert.equal(await a.locator('html').getAttribute('data-theme'),'dark');
        await capture(a,'home-dark');
        await a.setViewportSize({width:390,height:844}); await capture(a,'home-mobile'); await overflow(a);
        for (const path of ['/discovery','/matches','/notifications','/profile','/settings','/random-match']) {
            await a.goto(base+path); await a.locator('main').waitFor(); await overflow(a);
            assert.equal(await a.locator('main').getAttribute('id'),'main-content');
        }
        await a.emulateMedia({reducedMotion:'reduce'}); await a.goto(base+'/home');
        assert.equal(await a.evaluate(()=>document.getAnimations().filter(x=>x.playState==='running').length),0);
        await a.emulateMedia({reducedMotion:'no-preference'}); await a.setViewportSize({width:1440,height:1000});
    });
    await step('Love ambience pauses offscreen and reduced motion cancels particles', async()=>{
        await a.goto(base+'/home');
        await a.locator('.connection-scene.scene-in-view').waitFor();
        assert.equal(await a.locator('.scene-heart-glyph').evaluate(el=>getComputedStyle(el).animationPlayState),'running');
        await a.evaluate(()=>HGMotion.loveBurst(document.querySelector('.scene-heart'),12));
        await a.locator('.love-particles').waitFor();
        assert(await a.locator('.love-particle').count() <= 24);
        await a.emulateMedia({reducedMotion:'reduce'});
        await a.waitForFunction(()=>!document.querySelector('.love-particles'));
        assert.equal(await a.locator('.scene-heart-glyph').evaluate(el=>getComputedStyle(el).animationName),'none');
        await a.emulateMedia({reducedMotion:'no-preference'});
        await a.setViewportSize({width:390,height:600});
        await a.evaluate(()=>scrollTo(0,document.body.scrollHeight));
        await a.waitForFunction(()=>!document.querySelector('.connection-scene').classList.contains('scene-in-view'));
        assert.equal(await a.locator('.scene-heart-glyph').evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
        await a.setViewportSize({width:1440,height:1000});
    });
    const other=await browser.newContext({viewport:{width:1200,height:900}});const b=await other.newPage();b.on('pageerror',e=>errors.push(e.message));
    await step('Matching starts, cancels and celebrates only confirmed match',async()=>{
        await account(b,'b'); await profile(b,'Bình (Kiểm thử giao diện)');
        await a.goto(base+'/discovery'); await a.locator('[data-swipe-like]').waitFor({state:'visible'});
        await a.route('**/api/likes/*', route=>route.fulfill({status:400,contentType:'application/json',body:JSON.stringify({detail:'Lỗi thử nghiệm lượt thích'})}));
        await a.locator('[data-swipe-like]').click();await a.locator('[data-page-error]').filter({hasText:'Lỗi thử nghiệm'}).waitFor();
        assert.equal(await a.locator('.love-particles').count(),0);
        await a.unroute('**/api/likes/*');
        await a.locator('[data-swipe-like]').click();await a.locator('.love-particles').waitFor();
        await a.waitForFunction(()=>!document.querySelector('.love-particles'));

        await a.goto(base+'/random-match');await a.locator('[data-match-start]').click();
        await a.locator('.match-orbit.searching').waitFor();await capture(a,'matching-search');
        await a.locator('[data-match-cancel]').click();await a.waitForFunction(()=>!document.querySelector('.match-orbit').classList.contains('searching'));
        await a.locator('[data-match-start]').click(); await a.locator('.match-orbit.searching').waitFor();
        await b.goto(base+'/random-match');await b.locator('[data-match-start]').click();
        await a.locator('.matching-stage.is-matched').waitFor();await b.locator('.matching-stage.is-matched').waitFor();
        assert.equal(await a.locator('.match-orbit.searching').count(),0); await capture(a,'matching-success');
    });
    await step('Realtime chat and no history entrance animation',async()=>{
        await Promise.all([a.locator('[data-match-result] a').click(),b.locator('[data-match-result] a').click()]);
        for(const page of [a,b]) await page.waitForFunction(async()=>Boolean((await App.connectRealtime())?.connected));
        await a.locator('#chat-text').fill('Xin chào, kiểm thử chuyển động.');await a.locator('[data-chat-form] button').click();
        await b.locator('[data-chat-messages]').getByText('Xin chào, kiểm thử chuyển động.',{exact:true}).waitFor();
        await a.reload();await a.locator('[data-chat-messages] article').waitFor();
        assert.equal(await a.locator('[data-chat-messages] article').first().evaluate(el=>el.getAnimations().length),0);
        await capture(a,'chat-desktop');
    });
    await step('No-JavaScript and blocked-storage fallbacks',async()=>{
        const nojs=await browser.newContext({javaScriptEnabled:false,viewport:{width:390,height:844}});const p=await nojs.newPage();
        await p.goto(base+'/login');assert(await p.locator('#email').isVisible());assert(await p.locator('[data-connection-scene]').isVisible());await overflow(p);await nojs.close();
        const blocked=await browser.newContext();await blocked.addInitScript(()=>{Storage.prototype.getItem=()=>{throw new Error('Storage unavailable')};Storage.prototype.setItem=()=>{throw new Error('Storage unavailable')};});
        const q=await blocked.newPage();q.on('pageerror',e=>errors.push(e.message));await login(q,email);await q.locator('main').waitFor();await blocked.close();
    });
    assert.deepEqual(errors,[]);if (fs.existsSync(`${output}/failure.json`)) fs.unlinkSync(`${output}/failure.json`);fs.writeFileSync(`${output}/results.json`,JSON.stringify({results,errors},null,2));
})().catch(e=>{console.error(e);process.exitCode=1;fs.writeFileSync(`${output}/failure.json`,JSON.stringify({error:e.stack,results,errors},null,2));}).finally(async()=>{await browser?.close();});

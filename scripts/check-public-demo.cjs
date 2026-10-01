/* Checks a deployed demo through HTTPS using two existing demo accounts.
 * Creates a mutual Like/Match and a clearly labeled demo message for pair 05. */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const base = process.env.PUBLIC_TEST_URL;
if (!base?.startsWith('https://') || process.env.VERIFY_PUBLIC_DEMO !== '1') throw new Error('Set PUBLIC_TEST_URL and VERIFY_PUBLIC_DEMO=1. Uses demo account pair 05.');
const out=path.resolve('target/public-checks'); fs.mkdirSync(out,{recursive:true});
const errors=[]; const results=[];
const pages=[]; const failedRequests=[];
let browser;
async function step(name,work) { await work(); results.push(name); console.log('PASS',name); }
async function api(page,url,options) { return page.evaluate(async ({url,options})=>App.api(url,options),{url,options}); }
async function login(page,email) {
    await page.goto(base+'/login'); await page.locator('#email').fill(email);
    await page.locator('#password').fill(process.env.DEMO_PASSWORD || 'DemoMatch2026!');
    await page.locator('button[type=submit]').click(); await page.waitForURL('**/home');
    await page.waitForFunction(async()=> (await App.connectRealtime())?.connected);
    return api(page,'/api/auth/me');
}
(async()=>{
    browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
    const desktop=await browser.newContext({viewport:{width:1440,height:1000}});
    const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    const [a,b]=await Promise.all([desktop.newPage(),mobile.newPage()]);
    pages.push(a,b);
    for(const page of [a,b]) {
        page.setDefaultTimeout(30000); page.on('pageerror',e=>errors.push(e.message));
        page.on('response',response=>{if(response.status()>=400) failedRequests.push({url:response.url(),status:response.status()});});
    }
    let ua,ub;
    await step('HTTPS login, secure session cookies and WSS on desktop/mobile',async()=>{
        ua=await login(a,'demo.nam05@example.test'); ub=await login(b,'demo.nu05@example.test');
        for(const page of [a,b]) {
            assert.ok(await page.evaluate(()=>isSecureContext && !!navigator.mediaDevices?.getUserMedia));
            const cookies=await page.context().cookies();
            assert.ok(cookies.find(c=>c.name==='JSESSIONID' && c.secure && c.httpOnly));
            assert.ok(cookies.find(c=>c.name==='XSRF-TOKEN' && c.secure));
        }
    });
    await step('Public profile photos load and discovery fits mobile viewport',async()=>{
        await b.goto(base+'/discovery'); await b.locator('.discovery-card img').first().waitFor();
        await b.waitForFunction(()=>[...document.querySelectorAll('.discovery-card img')].some(img=>img.complete && img.naturalWidth>0));
        assert.ok(await b.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        await b.screenshot({path:path.join(out,'discovery-mobile.png'),fullPage:true});
        const own=await api(b,'/api/profile/me');
        assert.ok(own.images.length);
        const image=await b.request.get(base+own.images[0].url); assert.equal(image.status(),200);
    });
    let match;
    await step('Mutual Like creates a Match through public HTTPS',async()=>{
        await api(a,`/api/likes/${ub.userId}`,{method:'POST'});
        await api(b,`/api/likes/${ua.userId}`,{method:'POST'});
        match=(await api(a,'/api/matches')).find(m=>m.otherUserId===ub.userId); assert.ok(match);
    });
    await step('Realtime message and seen receipt pass through the public tunnel',async()=>{
        await Promise.all([a.goto(base+`/chat/${match.id}`),b.goto(base+`/chat/${match.id}`)]);
        for(const page of [a,b]) await page.waitForFunction(async()=> (await App.connectRealtime())?.connected);
        const text=`Tin nhắn demo qua HTTPS ${new Date().toISOString()}`;
        await a.locator('#chat-text').fill(text); await a.locator('[data-chat-form] button[type=submit]').click();
        await b.getByText(text,{exact:true}).waitFor();
        await a.locator('article').filter({hasText:text}).getByText(/Đã xem/).waitFor();
        await b.screenshot({path:path.join(out,'chat-mobile.png'),fullPage:true});
    });
    await step('Incoming call and rejection travel through public WSS',async()=>{
        await a.locator('[data-start-call="VOICE"]').click();
        await b.locator('[data-call-reject]').waitFor({state:'visible'});
        await b.locator('[data-call-reject]').click();
        await a.locator('[data-call-status]').filter({hasText:'bị từ chối'}).waitFor();
        assert.deepEqual(await api(a,'/api/calls/active'),[]);
    });
    await step('No uncaught browser errors',async()=>assert.deepEqual(errors,[]));
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({base,checkedAt:new Date().toISOString(),results,errors,matchId:match.id},null,2));
    await Promise.all([a,b].map(page=>api(page,'/api/auth/logout',{method:'POST'})));
})().catch(async error=>{
    console.error(error);
    const diagnostics=[];
    for(const [index,page] of pages.entries()) {
        diagnostics.push({url:page.url().split('?')[0],authError:await page.locator('[data-auth-error]').textContent({timeout:1000}).catch(()=>null)});
        await page.screenshot({path:path.join(out,`failure-${index}.png`),fullPage:true}).catch(()=>{});
    }
    console.log(JSON.stringify({failedRequests,diagnostics}));
    fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({results,errors,failedRequests,diagnostics,error:error.stack},null,2));process.exitCode=1;
})
.finally(async()=>{await browser?.close();});

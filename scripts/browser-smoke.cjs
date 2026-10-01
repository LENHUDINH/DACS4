/* Optional browser checks. npm install playwright-core in a separate tools directory.
   Requires a running app on a disposable test database; creates synthetic users. */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const base = process.env.E2E_TEST_BASE_URL;
if (!base || process.env.E2E_ALLOW_TEST_DATA !== '1') throw new Error('Set E2E_TEST_BASE_URL to your test instance and E2E_ALLOW_TEST_DATA=1. Synthetic accounts will be created.');
const out = path.resolve('target/ui-checks'); fs.mkdirSync(out, {recursive:true});
const results = []; const errors = [];
const stamp = Date.now(); const password = 'DemoPassword42!';
let browser;
async function step(label, work) { await work(); results.push(label); console.log('PASS', label); }
async function screenshot(page, name) { await page.screenshot({path:path.join(out, name + '.png'), fullPage:true}); }
async function api(page, url, options) { return page.evaluate(async ({url,options}) => App.api(url,options), {url,options}); }
async function connected(page) { await page.waitForFunction(async () => (await App.connectRealtime())?.connected); }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'Page has horizontal overflow'); }
async function createUser(page, index) {
    const email = `ui-${stamp}-${index}@example.test`;
    const name = `${({a:'An', b:'Bình', c:'Chi', d:'Dũng'})[index]} Demo ${stamp}`;
    await page.goto(base + '/register');
    await page.locator('#email').fill(email); await page.locator('#password').fill(password); await page.locator('#passwordConfirmation').fill(password);
    await page.locator('[type=submit]').click(); await page.waitForURL('**/login?registered=1');
    await page.locator('#email').fill(email); await page.locator('#password').fill(password); await page.locator('[type=submit]').click(); await page.waitForURL('**/home');
    await page.goto(base + '/profile/edit');
    await page.locator('#fullName').fill(name); await page.locator('#birthday').fill('2000-06-15');
    await page.locator('#gender').selectOption(index === 'a' ? 'FEMALE' : 'MALE'); await page.locator('#lookingFor').selectOption('ANY');
    await page.locator('#currentCity').fill('Đà Nẵng'); await page.locator('#hometown').fill('Huế'); await page.locator('#heightCm').fill('170');
    await page.locator('#bio').fill('Hồ sơ giả dành cho kiểm thử. Thích đọc sách và đi dạo.');
    await page.locator('[data-save-profile]').click(); await page.locator('[data-page-success]').waitFor({state:'visible'});
    await page.locator('[data-upload-image] input').setInputFiles(path.join(out, 'avatar.png'));
    await page.locator('[data-upload-image] button').click(); await page.locator('[data-edit-images] img').waitFor();
    const me = await api(page, '/api/auth/me'); return {email,name,id:me.userId};
}
(async () => {
    browser = await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true,
        args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required']});
    const contexts = await Promise.all([1,2].map(() => browser.newContext({viewport:{width:1440,height:1000}, permissions:['camera','microphone','geolocation'], geolocation:{latitude:16.0544,longitude:108.2022}})));
    for (const context of contexts) await context.addInitScript(() => {
        const Original = window.RTCPeerConnection; window.__testPeers = [];
        window.RTCPeerConnection = class extends Original { constructor(config) { super(config); window.__testPeers.push(this); } };
    });
    const [a,b] = await Promise.all(contexts.map(context => context.newPage()));
    for (const page of [a,b]) { page.setDefaultTimeout(20000); page.on('pageerror', error => errors.push(error.message)); page.on('dialog', dialog => dialog.accept()); }
    await a.setContent('<body style="margin:0;background:#f0e8dd;display:grid;place-items:center;height:500px;width:400px;font:140px Georgia;color:#922e46">♡</body>');
    await a.screenshot({path:path.join(out,'avatar.png'),clip:{x:0,y:0,width:400,height:500}});
    await step('Login desktop and mobile layout', async () => {
        await a.goto(base + '/login'); await screenshot(a,'login-desktop'); await noOverflow(a);
        await a.setViewportSize({width:390,height:844}); await screenshot(a,'login-mobile'); await noOverflow(a); await a.setViewportSize({width:1440,height:1000});
    });
    let ua,ub;
    await step('Two users register, login, save profile, upload avatar', async () => { ua=await createUser(a,'a'); ub=await createUser(b,'b'); });
    await step('Home desktop/mobile and profile completion', async () => {
        await a.goto(base+'/home'); await a.locator('[data-home-greeting]').filter({hasText:ua.name}).waitFor(); await connected(a); await screenshot(a,'home-desktop');
        await a.setViewportSize({width:390,height:844}); await noOverflow(a); await screenshot(a,'home-mobile'); await a.setViewportSize({width:1440,height:1000});
    });
    await step('Discovery, mutual Like and unique Match', async () => {
        await a.goto(base+'/discovery'); const cardA=a.locator('article').filter({hasText:ub.name}); await cardA.waitFor(); await screenshot(a,'discovery-desktop');
        await a.setViewportSize({width:390,height:844}); await noOverflow(a); await screenshot(a,'discovery-mobile'); await a.setViewportSize({width:1440,height:1000});
        await cardA.getByRole('button',{name:'Thích',exact:true}).click(); await cardA.getByRole('button',{name:'Đã thích',exact:true}).waitFor();
        await b.goto(base+'/discovery'); const cardB=b.locator('article').filter({hasText:ua.name}); await cardB.getByRole('button',{name:'Thích',exact:true}).click(); await cardB.getByRole('button',{name:'Đã ghép đôi'}).waitFor();
    });
    const matches=await api(a,'/api/matches'); const match=matches.find(m=>m.otherUserId===ub.id); assert.ok(match);
    await step('Chat text reaches counterpart via WebSocket', async () => {
        await Promise.all([a.goto(base+`/chat/${match.id}`),b.goto(base+`/chat/${match.id}`)]); await Promise.all([connected(a),connected(b)]);
        await a.locator('#chat-text').fill('Xin chào Bình, tin nhắn realtime.'); await a.locator('[data-chat-form] button').click();
        await b.locator('[data-chat-messages]').getByText('Xin chào Bình, tin nhắn realtime.',{exact:true}).waitFor();
        await a.locator('[data-message-meta]').filter({hasText:'Đã xem'}).first().waitFor();
        await b.locator('#chat-text').pressSequentially('Chào An', {delay:80});
        await a.locator('[data-chat-hint]').filter({hasText:'Đang nhập'}).waitFor();
        await b.locator('#chat-text').fill('Chào An, mình đã nhận được!'); await b.locator('[data-chat-form] button').click(); await a.getByText('Chào An, mình đã nhận được!',{exact:true}).waitFor();
    });
    await step('Image, recorded voice and explicit location sharing', async () => {
        await a.locator('[data-chat-image]').setInputFiles(path.join(out,'avatar.png')); await b.locator('.chat-image').waitFor();
        await a.locator('[data-record-voice]').click(); await a.getByRole('button',{name:'Dừng và gửi'}).waitFor(); await a.waitForTimeout(1500); await a.locator('[data-record-voice]').click(); await b.locator('.message-bubble audio').waitFor();
        await a.locator('[data-share-location]').click(); await b.getByRole('link',{name:'Mở bản đồ'}).waitFor();
        await screenshot(a,'chat-desktop'); await a.setViewportSize({width:390,height:844}); await noOverflow(a); await screenshot(a,'chat-mobile'); await a.setViewportSize({width:1440,height:1000});
    });
    await step('Reconnect resubscribes and receives new chat', async () => {
        await contexts[1].setOffline(true); await b.waitForTimeout(800); await contexts[1].setOffline(false); await connected(b);
        await a.locator('#chat-text').fill('Tin nhắn sau khi kết nối lại.'); await a.locator('[data-chat-form] button').click(); await b.getByText('Tin nhắn sau khi kết nối lại.',{exact:true}).waitFor();
    });
    await step('Video call connects both peers using synthetic media', async () => {
        await a.locator('[data-start-call="VIDEO"]').click(); await b.locator('[data-call-accept]').waitFor({state:'visible'}); await b.locator('[data-call-accept]').click();
        await Promise.all([a,b].map(page=>page.waitForFunction(()=>window.__testPeers.some(p=>p.connectionState==='connected'),null,{timeout:30000})));
        await a.waitForFunction(async()=> (await App.api('/api/calls/active')).some(c=>c.status==='ACTIVE'));
        const stats=await a.evaluate(async()=> {
            const peer=window.__testPeers.find(p=>p.connectionState==='connected'); const all=await peer.getStats();
            const transport=[...all.values()].find(s=>s.type==='transport'&&s.selectedCandidatePairId);
            const pair=all.get(transport?.selectedCandidatePairId); return {state:peer.connectionState,local:all.get(pair?.localCandidateId)?.candidateType,remote:all.get(pair?.remoteCandidateId)?.candidateType,bytesReceived:pair?.bytesReceived};
        });
        fs.writeFileSync(path.join(out,'webrtc.json'),JSON.stringify(stats,null,2)); assert.ok(stats.local && stats.remote); assert.notEqual(stats.local,'relay');
        await a.locator('[data-call-mute]').click(); await a.getByRole('button',{name:'Bật mic',exact:true}).waitFor(); await a.locator('[data-call-camera]').click(); await screenshot(a,'video-call');
        await a.locator('[data-call-end]').click(); await b.locator('[data-call-status]').filter({hasText:'đã kết thúc'}).waitFor();
    });
    await step('Voice call connects without a camera and releases media on end', async () => {
        await a.locator('[data-start-call="VOICE"]').click();
        await b.locator('[data-call-accept]').waitFor({state:'visible'}); await b.locator('[data-call-accept]').click();
        await Promise.all([a,b].map(page=>page.waitForFunction(()=>window.__testPeers.some(p=>p.connectionState==='connected'),null,{timeout:30000})));
        assert.equal(await a.evaluate(()=>window.__testPeers.find(p=>p.connectionState==='connected').getSenders().filter(s=>s.track).map(s=>s.track.kind).join(',')),'audio');
        await b.locator('[data-call-end]').click(); await a.locator('[data-call-status]').filter({hasText:'đã kết thúc'}).waitFor();
        await Promise.all([a,b].map(page=>page.waitForFunction(()=>window.__testPeers.every(p=>p.connectionState==='closed'))));
    });
    await step('Rejected call ends without leaving an active call', async () => {
        await a.locator('[data-start-call="VOICE"]').click();
        await b.locator('[data-call-reject]').waitFor({state:'visible'}); await b.locator('[data-call-reject]').click();
        await a.locator('[data-call-status]').filter({hasText:'bị từ chối'}).waitFor();
        assert.deepEqual(await api(a,'/api/calls/active'),[]);
    });
    await step('Mobile pages at 360 px remain within viewport', async () => {
        await a.setViewportSize({width:360,height:800});
        for (const route of ['/home','/profile','/profile/edit','/discovery','/settings','/matches','/notifications','/random-match']) {
            await a.goto(base+route); await a.waitForLoadState('networkidle'); await noOverflow(a);
        }
        await screenshot(a,'random-mobile'); await a.setViewportSize({width:1440,height:1000});
    });
    await step('Random matching finds two new users; outsider cannot read old chat', async () => {
        await Promise.all([a,b].map(page=>api(page,'/api/auth/logout',{method:'POST'})));
        const uc=await createUser(a,'c'); const ud=await createUser(b,'d');
        assert.equal(await a.evaluate(async id=>(await fetch(`/api/messages/${id}`)).status,match.id),404);
        await Promise.all([a.goto(base+'/random-match'),b.goto(base+'/random-match')]);
        await connected(a);
        await a.evaluate(async id=> (await App.connectRealtime()).publish({destination:'/app/chat.send',body:JSON.stringify({matchId:id,clientMessageId:crypto.randomUUID(),content:'Unauthorized test'})}),match.id);
        await a.locator('[data-page-error]').waitFor({state:'visible'});
        await a.locator('[data-match-start]').click(); await a.locator('[data-match-cancel]').waitFor({state:'visible'});
        await b.locator('[data-match-start]').click();
        await a.locator('[data-match-result]').getByText(`Bạn đã được ghép với ${ud.name}`,{exact:true}).waitFor();
        await b.locator('[data-match-result]').getByText(`Bạn đã được ghép với ${uc.name}`,{exact:true}).waitFor();
        await screenshot(a,'random-found');
        const randomMatch=(await api(a,'/api/matches')).find(m=>m.otherUserId===ud.id); assert.ok(randomMatch);
        await a.goto(base+`/profiles/${ud.id}`); await a.locator('[data-public-name]').filter({hasText:ud.name}).waitFor();
        await a.locator('[data-block]').click(); await a.waitForURL('**/discovery');
        assert.equal(await b.evaluate(async id=>(await fetch(`/api/messages/${id}`)).status,randomMatch.id),409);
        assert.equal((await api(a,'/api/matches')).some(m=>m.otherUserId===ud.id),false);
    });
    await step('No uncaught browser JavaScript errors', async()=>assert.deepEqual(errors,[]));
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,errors,syntheticAccounts:[ua.email,ub.email]},null,2));
})().catch(error=> {console.error(error); fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({results,errors,error:error.stack},null,2)); process.exitCode=1; })
.finally(async()=>{await browser?.close();});

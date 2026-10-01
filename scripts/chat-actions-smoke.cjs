/* Run only against an app connected to the disposable dating_app_test database. */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const base = process.env.E2E_TEST_BASE_URL;
if (!base || process.env.E2E_ALLOW_TEST_DATA !== '1') throw new Error('Set E2E_TEST_BASE_URL and E2E_ALLOW_TEST_DATA=1 for a test database.');
const output = path.resolve('target/chat-actions-checks'); fs.mkdirSync(output, {recursive:true});
const stamp = Date.now(), results = [], errors = [];
const password = 'DemoPassword42!';
let browser, a, b;
const api = (page, url, options) => page.evaluate(({url, options}) => App.api(url, options), {url, options});
const post = (body) => ({method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)});
const row = (page, id) => page.locator(`[data-message-id="${id}"]`);
async function step(label, work) { await work(); results.push(label); console.log('PASS', label); }
async function connected(page) { await page.waitForFunction(async () => (await App.connectRealtime())?.connected); }
async function noOverflow(page) { assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true); }
async function createUser(page, index) {
    await page.goto(base + '/register');
    await page.locator('#email').fill(`chat-actions-${stamp}-${index}@example.test`);
    await page.locator('#password').fill(password); await page.locator('#passwordConfirmation').fill(password);
    await page.locator('[type=submit]').click(); await page.waitForURL('**/login?registered=1');
    await page.locator('#email').fill(`chat-actions-${stamp}-${index}@example.test`);
    await page.locator('#password').fill(password); await page.locator('[type=submit]').click(); await page.waitForURL('**/home');
    await api(page, '/api/profiles/me', {method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({
        fullName:`Bạn thử nghiệm ${index}`, birthday:'2000-06-15', gender:index === 'a' ? 'FEMALE' : 'MALE', lookingFor:'ANY', currentCity:'Đà Nẵng', bio:'Thích đọc sách và đi dạo', interestIds:[]
    })});
    await page.goto(base + '/profile/edit');
    await page.locator('[data-upload-image] input').setInputFiles(path.join(output, 'avatar.png'));
    await page.locator('[data-upload-image] button').click(); await page.locator('[data-edit-images] img').waitFor();
    return api(page, '/api/auth/me');
}
(async () => {
    browser = await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless:true});
    const ca = await browser.newContext({viewport:{width:1440,height:1000}}), cb = await browser.newContext({viewport:{width:390,height:844}});
    a = await ca.newPage(); b = await cb.newPage();
    for (const page of [a,b]) { page.setDefaultTimeout(15000); page.on('pageerror', e => errors.push(e.message)); }
    await a.setContent('<body style="background:#ecd5cd;width:300px;height:300px;font-size:100px">♡</body>');
    await a.screenshot({path:path.join(output,'avatar.png'),clip:{x:0,y:0,width:300,height:300}});
    const ua = await createUser(a, 'a'), ub = await createUser(b, 'b');
    await step('Personal keyword settings persist without changing search preferences', async () => {
        await b.goto(base + '/settings');
        await b.getByRole('tab',{name:'An toàn',exact:true}).click();
        await b.locator('[data-keywords-save]').waitFor();
        await b.locator('#blockedKeywords').fill('cà phê');
        const before = await api(b,'/api/preferences/me');
        await b.locator('[data-keywords-save]').click();
        await b.locator('[data-page-success]').filter({hasText:'Đã lưu từ khóa'}).waitFor();
        assert.deepEqual(await api(b,'/api/preferences/me/blocked-keywords'),['cà phê']);
        assert.deepEqual(await api(b,'/api/preferences/me'), before);
        await noOverflow(b); await b.screenshot({path:path.join(output,'settings-mobile.png'),fullPage:true});
    });
    await api(a, `/api/likes/${ub.userId}`, {method:'POST'});
    const match = await api(b, `/api/likes/${ua.userId}`, {method:'POST'}); assert.ok(match.matchId);
    const matchId = match.matchId;
    await Promise.all([a.goto(base + `/chat/${matchId}`), b.goto(base + `/chat/${matchId}`)]);
    await Promise.all([connected(a),connected(b)]);
    await step('Blocked keyword rejects a new message and preserves the draft', async () => {
        await a.locator('#chat-text').fill('Mình thích CA PHE'); await a.locator('[data-chat-form] button').click();
        await a.locator('[data-page-error]').filter({hasText:'tùy chọn nhận tin'}).waitFor();
        assert.equal(await a.locator('#chat-text').inputValue(),'Mình thích CA PHE');
        const history = await api(b,`/api/messages/${matchId}`); assert.equal(history.items.length,0);
    });
    let original;
    await step('Text delivery, reply and accent-insensitive search', async () => {
        await a.locator('#chat-text').fill('Hẹn bạn vào ngày mai.'); await a.locator('[data-chat-form] button').click();
        await b.getByText('Hẹn bạn vào ngày mai.',{exact:true}).waitFor();
        original = (await api(a,`/api/messages/${matchId}`)).items[0];
        await row(b,original.id).getByRole('button',{name:'Trả lời',exact:true}).click();
        await b.locator('#chat-text').fill('Mình đồng ý nhé.'); await b.locator('[data-chat-form] button').click();
        await a.locator('.chat-reply-quote').filter({hasText:'Hẹn bạn vào ngày mai.'}).waitFor();
        await a.locator('#chat-search').fill('ngay mai');
        await a.locator('[data-chat-search-count]').filter({hasText:'1 kết quả'}).waitFor();
        await a.locator('#chat-search').fill('không thấy từ này');
        await a.locator('[data-chat-search-count]').filter({hasText:'0 kết quả'}).waitFor();
        await a.locator('#chat-search').fill('');
    });
    await step('Pin is shared in realtime and survives reload', async () => {
        await row(b,original.id).getByRole('button',{name:'Ghim',exact:true}).click();
        await a.locator('[data-pinned-count]').filter({hasText:'1'}).waitFor();
        await b.reload(); await connected(b);
        await b.locator('[data-pinned-count]').filter({hasText:'1'}).waitFor();
        for (const [page,name] of [[a,'desktop'],[b,'mobile']]) { await noOverflow(page); await page.screenshot({path:path.join(output,`chat-${name}.png`),fullPage:true}); }
    });
    await step('Recipient cannot recall the sender message', async () => {
        const result = await b.evaluate(async ({matchId,id}) => { try { await App.api(`/api/messages/${matchId}/${id}/recall`,{method:'POST'}); return 200; } catch(e) { return e.status; } },{matchId,id:original.id});
        assert.equal(result,400);
    });
    await step('Recall redacts the quote and removes pins on both sides', async () => {
        await row(a,original.id).getByRole('button',{name:'Thu hồi',exact:true}).click();
        for (const page of [a,b]) {
            await row(page,original.id).getByText('Tin nhắn đã thu hồi',{exact:true}).waitFor();
            await page.locator('.chat-reply-quote').filter({hasText:'Tin nhắn đã thu hồi'}).waitFor();
            await page.locator('[data-pinned-count]').filter({hasText:'0'}).waitFor();
        }
        const history = await api(b,`/api/messages/${matchId}`);
        assert.equal(history.items[0].content,null); assert.equal(history.items[1].replyTo.recalled,true);
        await b.reload(); await b.locator('.chat-reply-quote').filter({hasText:'Tin nhắn đã thu hồi'}).waitFor();
    });
    await step('Recalled image cannot be loaded from its original media URL', async () => {
        await a.locator('[data-chat-image]').setInputFiles(path.join(output,'avatar.png')); await b.locator('.chat-image').waitFor();
        const image = (await api(a,`/api/messages/${matchId}`)).items.find(m=>m.messageType==='IMAGE');
        assert.ok(image.mediaUrl);
        await row(a,image.id).getByRole('button',{name:'Thu hồi',exact:true}).click();
        await row(b,image.id).getByText('Tin nhắn đã thu hồi',{exact:true}).waitFor();
        assert.equal(await b.evaluate(async url => (await fetch(url)).status, image.mediaUrl),404);
    });
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(output,'results.json'),JSON.stringify({results,errors},null,2));
})().catch(async error => {
    console.error(error);
    fs.writeFileSync(path.join(output,'failure.json'),JSON.stringify({error:error.stack,results,errors},null,2));
    await a?.screenshot({path:path.join(output,'failure.png'),fullPage:true}).catch(()=>{});
    process.exitCode=1;
}).finally(async()=>{ await browser?.close(); });

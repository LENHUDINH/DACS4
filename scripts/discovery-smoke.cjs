/* Browser regression tests with deterministic API fixtures; no database or user data changes. */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const out = path.join(root,'target/discovery-checks'); fs.mkdirSync(out,{recursive:true});
const staticDir = path.join(root,'src/main/resources/static');
const layout = fs.readFileSync(path.join(root,'src/main/resources/templates/fragments/layout.html'),'utf8');
const head = layout.match(/<head[^>]*>[\s\S]*?<\/head>/)[0].replace(/<script src="\/js\/call[^>]+><\/script>/g,'');
const navigation = layout.slice(layout.indexOf('<div th:fragment="navigation">'),layout.lastIndexOf('</body>'));
const html = fs.readFileSync(path.join(root,'src/main/resources/templates/discovery.html'),'utf8')
    .replace(/<head[^>]*><\/head>/,head).replace(/<nav th:replace[^>]*><\/nav>/,navigation)
    .replace('<script src="/vendor/stompjs/stomp.umd.min.js"></script>','');
const results=[], errors=[], requests=[];
let browser,page,mode='pagination',releaseOld,oldArrived;
const card = (id, likedByMe=false) => ({likedByMe,profile:{userId:id,fullName:`Hồ sơ ${id}`,age:25,gender:'FEMALE',currentCity:'Đà Nẵng',bio:'Thích đọc sách, đi dạo và trò chuyện.',interests:[{id:1,name:'Đọc sách'}],images:[]}});
const visible = id => page.locator(`.swipe-card[data-user-id="${id}"]`).waitFor();
const apply = () => page.locator('[data-discovery-filters] [type=submit]').click();
async function step(label, work) { await work(); results.push(label); console.log('PASS',label); }
async function refresh(nextMode) { mode=nextMode; await page.goto('http://discovery.test/discovery'); await visible(101); }
(async()=>{
    browser=await chromium.launch({executablePath:process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',headless:true});
    page=await browser.newPage({viewport:{width:1440,height:1000}}); page.setDefaultTimeout(12000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async route=>{
        const url=new URL(route.request().url());
        const json=(body,status=200,headers={})=>route.fulfill({status,contentType:'application/json',headers,body:JSON.stringify(body)});
        if(url.pathname==='/discovery') return route.fulfill({contentType:'text/html',body:html});
        if(url.pathname==='/api/discovery') {
            requests.push(url.searchParams.toString());
            const index=Number(url.searchParams.get('page'));
            if(url.searchParams.get('city')==='older') {
                await new Promise(resolve=>{ releaseOld=resolve; oldArrived?.(); });
                return json({items:[card(111)],page:index,hasNext:false});
            }
            if(url.searchParams.get('city')==='newer') return json({items:[card(222)],page:index,hasNext:false});
            if(mode==='pagination' && index===0) return json({items:[card(100,true)],page:0,hasNext:true});
            if(mode==='snapshot') return json({items:[card(index===0?101:102)],page:index,hasNext:index===0});
            return json({items:[card(101),card(102)],page:index,hasNext:false});
        }
        if(url.pathname==='/api/interests') return json(Array.from({length:12},(_,i)=>({id:i+1,name:`Sở thích ${i+1}`})));
        if(url.pathname==='/api/preferences/me') return json({minAge:18,maxAge:99,maxDistanceKm:null,cityFilter:''});
        if(url.pathname==='/api/auth/me') return json({userId:1,role:'USER'});
        if(url.pathname==='/api/auth/csrf') return json({},200,{'Set-Cookie':'XSRF-TOKEN=fixture; Path=/'});
        if(url.pathname==='/api/notifications') return json({unreadCount:0});
        if(url.pathname.startsWith('/api/likes/')) return mode==='like-error'?json({detail:'Lỗi thử nghiệm'},503):json({state:'PENDING'});
        const file=path.join(staticDir,url.pathname);
        if(!file.startsWith(staticDir+path.sep)||!fs.existsSync(file)) return route.fulfill({status:404,body:''});
        const ext=path.extname(file),type={'.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2'}[ext]||'application/octet-stream';
        return route.fulfill({contentType:type,body:fs.readFileSync(file)});
    });
    await step('Skips an all-liked page and reaches the next usable profile',async()=>{
        await refresh('pagination'); assert.ok(requests.some(q=>new URLSearchParams(q).get('page')==='1'));
    });
    await step('Undo restores passed profiles, including the last card, without duplicates',async()=>{
        await page.locator('[data-swipe-pass]').click(); await visible(102);
        await page.locator('[data-swipe-undo]').click(); await visible(101);
        await page.locator('[data-swipe-pass]').click(); await visible(102);
        await page.locator('[data-swipe-pass]').click(); await page.getByRole('heading',{name:'Bạn đã xem hết danh sách.'}).waitFor();
        await page.locator('[data-swipe-undo]').click(); await visible(102);
        await page.locator('[data-swipe-pass]').click(); await page.getByRole('heading',{name:'Bạn đã xem hết danh sách.'}).waitFor();
    });
    await step('Failed like restores only one copy and preserves the remaining queue',async()=>{
        await refresh('like-error'); await page.locator('[data-swipe-like]').click();
        await page.locator('[data-page-error]').filter({hasText:'Lỗi thử nghiệm'}).waitFor(); await visible(101);
        await page.locator('[data-swipe-pass]').click(); await visible(102);
        await page.locator('[data-swipe-pass]').click(); await page.getByRole('heading',{name:'Bạn đã xem hết danh sách.'}).waitFor();
    });
    await step('Interest and activity selections reach the API; selection is capped at 10',async()=>{
        await refresh('normal');
        const checks=page.locator('[data-interest-filters] input');
        for(let i=0;i<10;i++) await checks.nth(i).check();
        await checks.nth(10).click(); assert.equal(await checks.nth(10).isChecked(),false);
        await page.locator('#activityFilter').selectOption('72'); await apply(); await visible(101);
        const sent=new URLSearchParams(requests.at(-1)); assert.equal(sent.get('activeWithinHours'),'72'); assert.equal(sent.getAll('interestIds').length,10);
        assert.equal(await page.locator('[data-swipe-undo]').isDisabled(),true);
    });
    await step('Old in-flight filter response cannot replace newer results',async()=>{
        await page.locator('#cityFilter').fill('older');
        const arrived=new Promise(resolve=>{oldArrived=resolve;}); await apply(); await arrived;
        await page.locator('#cityFilter').fill('newer'); await apply(); await visible(222);
        const done=page.waitForResponse(r=>r.url().includes('city=older')); releaseOld(); await (await done).finished();
        await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
        assert.equal(await page.locator('.swipe-card').getAttribute('data-user-id'),'222');
    });
    await step('Pagination uses applied filters even if the form is edited without submitting',async()=>{
        await refresh('snapshot'); await page.locator('#cityFilter').fill('unsaved');
        await page.locator('[data-swipe-pass]').click(); await visible(102);
        const sent=new URLSearchParams(requests.at(-1)); assert.equal(sent.get('page'),'1'); assert.equal(sent.has('city'),false);
    });
    await step('Mobile and desktop discovery have no horizontal overflow',async()=>{
        await refresh('normal');
        for(const [width,height,label] of [[1440,1000,'desktop'],[390,844,'mobile']]) {
            await page.setViewportSize({width,height});
            if(width<992) await page.locator('[data-toggle-filters]').click();
            assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
            await page.screenshot({path:path.join(out,`discovery-${label}.png`),fullPage:true});
        }
    });
    assert.deepEqual(errors,[]);
    fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({results,errors,mode:'API fixtures'},null,2));
})().catch(async error=>{
    console.error(error); process.exitCode=1;
    fs.writeFileSync(path.join(out,'failure.json'),JSON.stringify({error:error.stack,results,errors},null,2));
    await page?.screenshot({path:path.join(out,'failure.png'),fullPage:true}).catch(()=>{});
}).finally(async()=>{await browser?.close();});

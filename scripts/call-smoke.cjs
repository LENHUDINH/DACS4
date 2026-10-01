/* Isolated call UI/signaling fixture; real browser WebRTC with synthetic devices.
 * No accounts, database, or external signaling/STUN services are used.
 * PLAYWRIGHT_MODULE=/tmp/dacs4-browser-tools/node_modules/playwright-core node scripts/call-smoke.cjs
 */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || process.argv[2] || 'playwright-core');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const output = 'target/call-checks';
fs.mkdirSync(output, {recursive: true});
const errors = [], passed = [], pages = new Map(), callHistory = new Map();
const chatMessages = [{id: 1, matchId: 10, senderId: 2, messageType: "TEXT", content: "Mình gọi một chút nhé?", createdAt: "2026-01-01T00:00:00Z"}];
let browser, current = null, sequence = 100, rejectRequest = false;
const active = () => current && !['ENDED', 'REJECTED', 'CANCELLED', 'MISSED', 'FAILED'].includes(current.status);
const snapshot = () => ({...current});
async function deliver(id, event) {
    for (const p of pages.get(id) || []) if (!p.isClosed()) await p.evaluate(event => window.__deliver('/user/queue/calls', event), event);
}
async function both(type) {
    if (!active()) { current.endedAt ||= new Date().toISOString(); callHistory.set(current.callId, snapshot()); }
    const event = {...snapshot(), eventType: type, summary: snapshot()};
    await Promise.all([deliver(1, event), deliver(2, event)]);
}
async function step(name, fn) { await fn(); passed.push(name); console.log('PASS', name); }
async function state(p, value) { await p.waitForFunction(value => document.querySelector('[data-call-panel]')?.dataset.state === value, value); }
async function capture(p, name) { await p.screenshot({path: `${output}/${name}.png`, fullPage: true, animations: 'disabled'}); }
async function noOverflow(p) { assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); }
async function makePage(id, path = '/chat/10') {
    const ctx = await browser.newContext({viewport: {width: 1280, height: 900}, permissions: ['microphone', 'camera']});
    const p = await ctx.newPage();
    pages.set(id, [...(pages.get(id) || []), p]);
    p.on('pageerror', error => errors.push(error.message));
    await p.exposeBinding('__signal', async (_, action, body) => {
        if (!['offer', 'answer', 'ice', 'connected'].includes(action) || !active() || current.callId !== body.callId) return;
        if (action === 'connected') {
            current.connected ||= [];
            if (!current.connected.includes(id)) current.connected.push(id);
            if (current.connected.length === 2) { current.status = 'ACTIVE'; current.connectedAt ||= new Date().toISOString(); await both('CALL_CONNECTED'); }
        } else {
            await deliver(id === 1 ? 2 : 1, {...snapshot(), ...body, eventType: {offer: 'WEBRTC_OFFER', answer: 'WEBRTC_ANSWER', ice: 'ICE_CANDIDATE'}[action]});
        }
    });
    await p.addInitScript(() => {
        const subscriptions = new Map();
        window.__deliver = (dest, event) => { if (window.__client?.connected) for (const fn of subscriptions.get(dest) || []) fn({body: JSON.stringify(event)}); };
        window.StompJs = {Client: class {
            connected = false;
            activate() { window.__client = this; this.connected = true; queueMicrotask(() => this.onConnect()); }
            reconnect() { subscriptions.clear(); this.connected = true; this.onConnect(); }
            deactivate() { this.connected = false; }
            subscribe(dest, fn) { subscriptions.set(dest, [...(subscriptions.get(dest) || []), fn]); return {unsubscribe() {}}; }
            publish({destination, body}) { window.__signal(destination.split('.')[1], JSON.parse(body)); }
        }};
        window.__streams = [];
        const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = async constraints => {
            const stream = await original(constraints);
            window.__streams.push(stream);
            if (window.__delayMedia) await new Promise(resolve => { window.__releaseMedia = resolve; });
            if (window.__denyMedia) { stream.getTracks().forEach(t => t.stop()); throw new DOMException('Denied', 'NotAllowedError'); }
            return stream;
        };
    });
    await p.route('**/*', async route => {
        const req = route.request(), url = new URL(req.url()), pathname = url.pathname;
        const json = (body, status = 200) => route.fulfill({status, contentType: 'application/json', body: JSON.stringify(body)});
        if (pathname.startsWith('/api/')) {
            if (pathname === '/api/auth/me') return json({userId: id, role: 'USER'});
            if (pathname === '/api/auth/csrf') return route.fulfill({contentType: 'application/json', headers: {'Set-Cookie': 'XSRF-TOKEN=test; Path=/'}, body: '{}'});
            if (pathname.startsWith('/api/notifications')) return json({unreadCount: 0, content: []});
            if (pathname === '/api/matches') return json([{id: 10, otherUserId: id === 1 ? 2 : 1}]);
            if (pathname.startsWith('/api/profiles/')) return json({fullName: pathname.endsWith('/2') ? 'Minh Anh' : 'Hoàng Nam', images: []});
            if (pathname === '/api/messages/10/timeline') {
                const page = Number(url.searchParams.get('page') || 0), size = Number(url.searchParams.get('size') || 40);
                const entries = [...chatMessages.map(value => ({type: 'message', value, time: value.createdAt})),
                    ...[...callHistory.values()].map(value => ({type: 'call', value, time: value.endedAt || value.createdAt}))]
                    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
                const selected = entries.slice(page * size, (page + 1) * size);
                return json({items: selected.filter(x => x.type === 'message').map(x => x.value), calls: selected.filter(x => x.type === 'call').map(x => x.value), hasNext: entries.length > (page + 1) * size});
            }
            if (pathname === '/api/webrtc/ice-config') return json({iceServers: []});
            if (pathname === '/api/calls/active') return json(active() ? [snapshot()] : []);
            if (pathname === '/api/calls' && req.method() === 'POST') {
                if (rejectRequest || active()) return json({detail: 'Người kia đang bận cuộc gọi khác.'}, 409);
                const body = req.postDataJSON();
                current = {callId: ++sequence, matchId: 10, callerId: id, calleeId: id === 1 ? 2 : 1, callType: body.callType, status: 'RINGING', createdAt: new Date().toISOString()};
                const result = snapshot();
                await deliver(current.callerId, {...result, eventType: 'CALL_OUTGOING'});
                await deliver(current.calleeId, {...result, eventType: 'CALL_REQUEST'});
                return json(result);
            }
            const found = pathname.match(/^\/api\/calls\/(\d+)(?:\/(accept|reject|cancel|end))?$/);
            if (found) {
                if (!current || current.callId !== Number(found[1])) return json({detail: 'Không tìm thấy cuộc gọi.'}, 404);
                const action = found[2];
                if (action) {
                    current.status = {accept: 'CONNECTING', reject: 'REJECTED', cancel: 'CANCELLED', end: 'ENDED'}[action];
                    await both({accept: 'CALL_ACCEPT', reject: 'CALL_REJECT', cancel: 'CALL_CANCEL', end: 'CALL_END'}[action]);
                }
                return json(snapshot());
            }
            return json({});
        }
        if (/^\/(css|js|vendor|images)\//.test(pathname)) {
            if (pathname.includes('stomp.umd')) return route.fulfill({contentType: 'text/javascript', body: ''});
            const file = `src/main/resources/static${pathname}`;
            return route.fulfill({path: file});
        }
        let html = fs.readFileSync(`src/main/resources/templates/${path.startsWith('/call/') ? 'call' : 'chat'}.html`, 'utf8');
        html = html.replace(/<head[^>]*><\/head>/, '<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/motion.css"><link rel="stylesheet" href="/css/call.css"><script src="/js/call-details.js" defer></script><script src="/js/call.js" defer></script></head>');
        html = html.replace(/<nav[^>]*><\/nav>/, '<nav class="app-navbar"><div class="container"><strong class="navbar-brand">♥ Hẹn Gặp</strong><button data-logout hidden>Đăng xuất</button></div></nav>');
        html = html.replace('th:attr="data-match-id=${matchId}"', path.startsWith('/chat') ? 'data-match-id="10"' : '');
        html = html.replace('th:attr="data-call-id=${callId}"', `data-call-id="${path.split('/').pop()}"`);
        html = html.replace('<script src="/js/chat.js"></script>', path.startsWith('/chat') ? '<script src="/js/chat.js"></script>' : '').replace('Đang tải…', id === 1 ? 'Minh Anh' : 'Hoàng Nam').replace('Đang tải tin nhắn…', 'Bắt đầu một cuộc trò chuyện thật gần gũi.');
        return route.fulfill({contentType: 'text/html', body: html});
    });
    await p.goto(`http://localhost:4199${path}`);
    await p.waitForFunction(async () => Boolean((await App.connectRealtime()).connected));
    // Ensure the call controller has resolved auth + its initial synchronization.
    await p.waitForFunction(() => !document.querySelector('[data-start-call]')?.disabled);
    return p;
}
async function stopped(p) {
    await p.waitForFunction(() => window.__streams.every(stream => stream.getTracks().every(track => track.readyState === 'ended')));
}
(async () => {
    browser = await chromium.launch({executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
        args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream']});
    const a = await makePage(1), b = await makePage(2, '/home');
    await step('Outgoing cancellation clears both panels and releases microphone', async () => {
        await a.locator('[data-start-call="VOICE"]').click(); await state(a, 'outgoing'); await state(b, 'incoming');
        await capture(a, 'outgoing-desktop'); await capture(b, 'incoming-desktop');
        await a.locator('[data-call-end]').click(); await state(a, 'ended'); await state(b, 'ended'); await stopped(a);
        assert(await b.evaluate(() => window.__streams.length === 0));
    });
    await step('Incoming rejection updates both participants', async () => {
        await a.locator('[data-start-call="VOICE"]').click(); await state(b, 'incoming');
        await b.locator('[data-call-reject]').click(); await state(a, 'ended'); await state(b, 'ended'); await stopped(a);
    });
    await step('Busy response resets the panel and permits another attempt', async () => {
        rejectRequest = true;
        await a.locator('[data-start-call="VOICE"]').click(); await state(a, 'ended');
        await a.locator('[data-call-error]').filter({hasText: 'đang bận'}).waitFor();
        await stopped(a); assert(await a.locator('[data-start-call="VOICE"]').isEnabled()); rejectRequest = false;
    });
    await step('Real voice WebRTC, mute, playback controls, minimize and hangup', async () => {
        await a.locator('[data-start-call="VOICE"]').click(); await state(b, 'incoming');
        await b.locator('[data-call-accept]').click(); await state(a, 'active'); await state(b, 'active');
        await a.locator('[data-call-mute]').click(); assert.equal(await a.locator('[data-call-mute]').getAttribute('aria-pressed'), 'true');
        assert(await a.evaluate(() => !window.__streams.at(-1).getAudioTracks()[0].enabled));
        await a.locator('[data-call-speaker]').click(); assert(await a.locator('[data-remote-audio]').evaluate(el => el.muted));
        await a.locator('[data-call-minimize]').click(); assert.equal(await a.locator('[data-call-minimize]').getAttribute('aria-expanded'), 'false');
        await capture(a, 'voice-minimized'); await a.locator('[data-call-end]').click(); await state(b, 'ended'); await stopped(a); await stopped(b);
    });
    await step('Video WebRTC, camera toggle, mobile, dark mode and reduced motion', async () => {
        await a.locator('[data-start-call="VIDEO"]').click(); await state(b, 'incoming');
        await b.setViewportSize({width: 390, height: 844}); await noOverflow(b); await capture(b, 'incoming-mobile');
        await b.locator('[data-call-accept]').click(); await state(a, 'active'); await state(b, 'active');
        assert(await b.locator('[data-remote-video]').isVisible()); await capture(b, 'video-mobile');
        await a.locator('[data-call-camera]').click(); assert(await a.evaluate(() => !window.__streams.at(-1).getVideoTracks()[0].enabled));
        await b.evaluate(() => document.documentElement.dataset.theme = 'dark'); await capture(b, 'video-dark-mobile');
        await b.emulateMedia({reducedMotion: 'reduce'});
        assert.equal(await b.locator('[data-call-panel]').evaluate(el => el.getAnimations({subtree: true}).filter(a => a.playState === 'running').length), 0);
        await b.locator('[data-call-end]').click(); await state(a, 'ended'); await stopped(a); await stopped(b);
    });
    await step('Cancel while permission is pending cannot reactivate hardware', async () => {
        await a.evaluate(() => window.__delayMedia = true);
        await a.locator('[data-start-call="VOICE"]').click(); await a.waitForFunction(() => Boolean(window.__releaseMedia));
        await a.locator('[data-call-end]').click(); await state(a, 'ended');
        await a.evaluate(() => { window.__delayMedia = false; window.__releaseMedia(); window.__releaseMedia = null; });
        await stopped(a); await a.waitForFunction(() => !document.querySelector('[data-start-call]').disabled);
        assert(!active());
    });
    await step('Remote hangup during incoming permission stops late tracks', async () => {
        await a.locator('[data-start-call="VOICE"]').click(); await state(b, 'incoming');
        await b.evaluate(() => window.__delayMedia = true); await b.locator('[data-call-accept]').click();
        await b.waitForFunction(() => Boolean(window.__releaseMedia)); await a.locator('[data-call-end]').click(); await state(b, 'ended');
        await b.evaluate(() => { window.__delayMedia = false; window.__releaseMedia(); window.__releaseMedia = null; });
        await stopped(a); await stopped(b); assert(!active());
    });
    await step('Permission denial produces a useful error and releases devices', async () => {
        await a.evaluate(() => window.__denyMedia = true); await a.locator('[data-start-call="VOICE"]').click();
        await state(a, 'ended'); await a.locator('[data-call-error]').filter({hasText: 'cho phép'}).waitFor(); await stopped(a);
        await a.evaluate(() => window.__denyMedia = false);
    });
    await step('Other tabs observe active calls without acquiring microphone', async () => {
        await a.locator('[data-start-call="VOICE"]').click(); await state(b, 'incoming');
        const c = await makePage(2, `/call/${current.callId}`); await state(c, 'incoming');
        await b.locator('[data-call-accept]').click(); await state(a, 'active'); await state(b, 'active'); await state(c, 'elsewhere');
        assert.equal(await c.evaluate(() => window.__streams.length), 0);
        await capture(c, 'call-page-other-tab');
        await a.locator('[data-call-end]').click(); await state(c, 'ended'); await c.close();
    });
    await step('Another tab may answer while permission is pending without being hung up', async () => {
        await a.locator('[data-start-call="VOICE"]').click(); await state(b, 'incoming');
        const c = await makePage(2, `/call/${current.callId}`); await state(c, 'incoming');
        await c.evaluate(() => window.__delayMedia = true); await c.locator('[data-call-accept]').click();
        await c.waitForFunction(() => Boolean(window.__releaseMedia));
        await b.locator('[data-call-accept]').click(); await state(a, 'active'); await state(b, 'active'); await state(c, 'elsewhere');
        await c.evaluate(() => window.__releaseMedia()); await stopped(c);
        assert.equal(current.status, 'ACTIVE');
        await a.locator('[data-call-end]').click(); await state(c, 'ended'); await c.close();
    });
    await step('Signaling reconnect reconciles a missed hangup and releases hardware', async () => {
        await a.locator('[data-start-call="VOICE"]').click(); await state(b, 'incoming');
        await b.locator('[data-call-accept]').click(); await state(a, 'active'); await state(b, 'active');
        await a.evaluate(() => { window.__client.connected = false; window.__client.onWebSocketClose(); });
        await b.locator('[data-call-end]').click(); await state(b, 'ended');
        await a.evaluate(() => window.__client.reconnect()); await state(a, 'ended'); await stopped(a); await stopped(b);
    });
    await step('Missed call appears in chat, survives reload and can be called back', async () => {
        current = {callId: ++sequence, matchId: 10, callerId: 2, calleeId: 1, callType: 'VIDEO',
            status: 'MISSED', createdAt: new Date().toISOString(), endedAt: new Date().toISOString()};
        await both('CALL_MISSED');
        const id = current.callId, row = a.locator(`[data-chat-call-id="${id}"]`);
        await row.getByText('Cuộc gọi nhỡ', {exact: true}).waitFor();
        await both('CALL_MISSED'); assert.equal(await row.count(), 1);
        await a.reload(); await row.getByText('Cuộc gọi nhỡ', {exact: true}).waitFor();
        await a.locator('[data-call-panel]').evaluate(el => el.hidden = true);
        await capture(a, 'chat-call-history-desktop');
        await row.locator('[data-call-back]').click(); await state(a, 'outgoing'); await state(b, 'incoming');
        assert.equal(current.callType, 'VIDEO');
        assert(await a.locator('[data-call-progress]').isVisible());
        await capture(a, 'outgoing-progress');
        assert(await row.locator('[data-call-back]').isDisabled());
        await a.locator('[data-call-end]').click(); await state(b, 'ended');
    });
    await step('Chat shows actual connected duration, including hours, after reload', async () => {
        const ended = Date.now();
        current = {callId: ++sequence, matchId: 10, callerId: 1, calleeId: 2, callType: 'VOICE', status: 'ENDED',
            createdAt: new Date(ended - 200000).toISOString(), connectedAt: new Date(ended - 155000).toISOString(), endedAt: new Date(ended).toISOString()};
        await both('CALL_END');
        await a.locator(`[data-chat-call-id="${current.callId}"]`).getByText('Đã trò chuyện · 02:35', {exact: true}).waitFor();
        await a.reload();
        await a.locator(`[data-chat-call-id="${current.callId}"]`).getByText('Đã trò chuyện · 02:35', {exact: true}).waitFor();
        assert.equal(await a.evaluate(() => CallDetails.duration(3665)), '1:01:05');
        await a.setViewportSize({width: 390, height: 844}); await noOverflow(a);
        await a.locator('[data-chat-messages]').evaluate(el => el.scrollTop = el.scrollHeight);
        await capture(a, 'chat-call-history-mobile');
        await a.evaluate(() => document.documentElement.dataset.theme = 'dark'); await capture(a, 'chat-call-history-dark');
        const times = await a.locator('[data-timeline-time]').evaluateAll(rows => rows.map(row => Number(row.dataset.timelineTime)));
        assert.deepEqual(times, [...times].sort((a, b) => a - b));
    });
    await step('Mixed history pagination includes call-only pages without duplicates', async () => {
        for (let i = 0; i < 48; i++) {
            const time = new Date(Date.parse('2026-01-02T00:00:00Z') + i * 1000).toISOString();
            callHistory.set(1000 + i, {callId: 1000 + i, matchId: 10, callerId: 2, calleeId: 1,
                callType: 'VOICE', status: 'MISSED', createdAt: time, endedAt: time});
        }
        await a.reload(); await a.waitForFunction(() => document.querySelectorAll('[data-chat-call-id]').length === 40);
        assert.equal(await a.locator('[data-message-id]').count(), 0);
        await a.locator('[data-chat-older]').click();
        await a.waitForFunction(total => document.querySelectorAll('[data-chat-call-id]').length === total, callHistory.size);
        assert.equal(await a.locator('[data-message-id="1"]').count(), 1);
        assert(await a.locator('[data-chat-older]').isHidden());
    });
    assert.deepEqual(errors, []);
    if (fs.existsSync(`${output}/failure.json`)) fs.unlinkSync(`${output}/failure.json`);
    fs.writeFileSync(`${output}/results.json`, JSON.stringify({passed, errors}, null, 2));
})().catch(error => {
    console.error(error); process.exitCode = 1;
    fs.writeFileSync(`${output}/failure.json`, JSON.stringify({error: error.stack, passed, errors}, null, 2));
}).finally(async () => { await browser?.close(); });

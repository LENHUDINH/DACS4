/* Isolated launcher regression tests. No server, accounts or real media devices. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const tick = () => new Promise(resolve => setTimeout(resolve, 20));

async function scenario(type, failure) {
    const dom = new JSDOM(`<button data-logout></button><main data-match-id="10">
        <button data-start-call="VOICE">Gọi thoại</button>
        <button data-start-call="VIDEO">Gọi video</button></main>`,
        {url: 'https://example.test/chat/10', runScripts: 'outside-only'});
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    const requests = [], media = [], tracks = [];
    let failAuth = failure === 'auth', offline = failure === 'offline', deny = failure === 'media';
    w.HTMLMediaElement.prototype.pause = () => {};
    w.StompJs = {};
    w.App = {
        requestId: () => '11111111-1111-4111-8111-111111111111',
        connectRealtime: async () => ({connected: !offline}),
        api: async (url, options) => {
            if (url === '/api/auth/me') {
                if (failAuth) { failAuth = false; throw new Error('Temporary session failure'); }
                return {userId: 1};
            }
            if (url === '/api/calls/active') return [];
            if (url === '/api/matches') return [{id: 10, otherUserId: 2}];
            if (url === '/api/profiles/2') return {fullName: 'Bạn thử nghiệm'};
            if (url === '/api/calls') {
                const body = JSON.parse(options.body); requests.push(body);
                return {callId: 20, matchId: 10, callerId: 1, calleeId: 2, callType: body.callType,
                    status: 'RINGING', createdAt: new Date().toISOString()};
            }
            if (url === '/api/calls/20/cancel') return {callId: 20, status: 'CANCELLED'};
            throw new Error(`Unexpected API ${url}`);
        }
    };
    Object.defineProperty(w.navigator, 'mediaDevices', {value: {getUserMedia: async constraints => {
        media.push(constraints);
        if (deny) throw new w.DOMException('Denied', 'NotAllowedError');
        const track = {stopped: false, stop() {this.stopped = true;}}; tracks.push(track);
        return {getTracks: () => [track]};
    }}});
    w.eval(fs.readFileSync('src/main/resources/static/js/call-details.js', 'utf8'));
    w.eval(fs.readFileSync('src/main/resources/static/js/call.js', 'utf8'));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    await tick();
    const button = w.document.querySelector(`[data-start-call="${type}"]`);
    const panel = w.document.querySelector('[data-call-panel]');
    try {
        assert.equal(button.disabled, false, 'Startup failure must not permanently disable calling');
        button.click(); button.click();
        await tick();
        if (offline || deny) {
            assert.equal(panel.hidden, false);
            assert.equal(w.document.querySelector('[data-call-error]').hidden, false);
            assert.equal(requests.length, 0, 'Failed readiness/media must not ring the recipient');
            assert.equal(button.disabled, false, 'Failure must allow retry');
            offline = false; deny = false;
            button.click(); await tick();
        }
        assert.equal(requests.length, 1, 'Double click must create only one call');
        assert.equal(requests[0].callType, type);
        assert.equal(panel.dataset.state, 'outgoing');
        assert.equal(Boolean(media.at(-1).video), type === 'VIDEO');
        w.document.querySelector('[data-call-end]').click(); await tick();
        assert(tracks.every(track => track.stopped), 'Ending must release all acquired tracks');
        assert.equal(button.disabled, false);
        console.log(`PASS ${type}: recovery from ${failure}, single request, media selection and cleanup`);
    } finally { dom.window.close(); }
}

async function cancelPendingMedia(type) {
    const dom = new JSDOM(`<button data-logout></button><main data-match-id="10"><button data-start-call="${type}">Gọi</button></main>`,
        {url: 'https://example.test/chat/10', runScripts: 'outside-only'});
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    const requests = [], tracks = [];
    let grantFirst;
    const firstPermission = new Promise(resolve => {grantFirst = resolve;});
    let mediaRequests = 0;
    const media = () => {
        const track = {stopped: false, stop() {this.stopped = true;}}; tracks.push(track);
        return {getTracks: () => [track]};
    };
    w.StompJs = {};
    w.App = {
        requestId: () => '11111111-1111-4111-8111-111111111111',
        connectRealtime: async () => ({connected: true}),
        api: async (url, options) => {
            if (url === '/api/auth/me') return {userId: 1};
            if (url === '/api/calls/active') return [];
            if (url === '/api/matches') return [{id: 10, otherUserId: 2}];
            if (url === '/api/profiles/2') return {fullName: 'Bạn thử nghiệm'};
            if (url === '/api/calls') {
                requests.push(JSON.parse(options.body));
                return {callId: 20, matchId: 10, callerId: 1, calleeId: 2, callType: type, status: 'RINGING'};
            }
            if (url === '/api/calls/20/cancel') return {callId: 20, status: 'CANCELLED'};
            throw new Error(`Unexpected API ${url}`);
        }
    };
    Object.defineProperty(w.navigator, 'mediaDevices', {value: {getUserMedia: () => ++mediaRequests === 1 ? firstPermission : Promise.resolve(media())}});
    w.eval(fs.readFileSync('src/main/resources/static/js/call-details.js', 'utf8'));
    w.eval(fs.readFileSync('src/main/resources/static/js/call.js', 'utf8'));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    await tick();
    try {
        const launch = w.document.querySelector('[data-start-call]');
        launch.click(); await tick();
        assert.equal(mediaRequests, 1);
        w.document.querySelector('[data-call-end]').click(); await tick();
        assert.equal(launch.disabled, false);
        launch.click(); await tick();
        assert.equal(requests.length, 1);
        const liveTrack = tracks[0], lateStream = media(), lateTrack = tracks[1];
        grantFirst(lateStream); await tick();
        assert.equal(lateTrack.stopped, true, 'Cancelled permission result must release hardware');
        assert.equal(liveTrack.stopped, false, 'Old permission result must not stop the new call');
        assert.equal(requests.length, 1, 'Cancelled preparation must not ring the recipient later');
        assert.equal(w.document.querySelector('[data-call-panel]').dataset.state, 'outgoing');
        w.document.querySelector('[data-call-end]').click(); await tick();
        assert.equal(liveTrack.stopped, true);
        console.log(`PASS ${type}: cancel during permission, retry, late stream cleanup without interrupting new call`);
    } finally {w.close();}
}

(async () => {
    for (const type of ['VOICE', 'VIDEO']) {
        for (const failure of ['auth', 'offline', 'media']) await scenario(type, failure);
        await cancelPendingMedia(type);
    }
})().catch(error => {console.error(error); process.exitCode = 1;});

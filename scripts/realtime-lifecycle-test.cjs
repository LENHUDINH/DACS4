/* Offline regression checks: no accounts, server or real microphone are used. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const source = name => fs.readFileSync(`src/main/resources/static/js/${name}.js`, 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 10));
const deferred = () => { let resolve; const promise = new Promise(done => {resolve = done;}); return {promise, resolve}; };
const pass = label => console.log(`PASS ${label}`);

async function realtime() {
    const dom = new JSDOM('<span data-realtime-status></span>', {url: 'https://example.test/chat/1', runScripts: 'outside-only'});
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    const clients = [], timers = new Map();
    let timerId = 0;
    w.setTimeout = (callback, delay) => { const id = ++timerId; timers.set(id, {callback, delay}); return id; };
    w.clearTimeout = id => timers.delete(id);
    w.document.cookie = 'XSRF-TOKEN=test';
    w.StompJs = {Client: class {
        constructor() { this.connected = false; this.subscriptions = []; clients.push(this); }
        activate() { this.active = true; }
        deactivate() { this.active = this.connected = false; }
        subscribe(destination, handler) { const entry = {destination, handler, unsubscribe() {this.closed = true;}}; this.subscriptions.push(entry); return entry; }
        connect() { this.connected = true; this.onConnect(); }
        close() { this.connected = false; this.onWebSocketClose(); }
    }};
    w.eval(source('app'));
    try {
        const subscription = w.App.subscribe('/chat', () => {});
        const first = w.App.connectRealtime(), shared = w.App.connectRealtime();
        assert.equal(first, shared);
        await tick(); assert.equal(clients.length, 1);
        clients[0].connect(); assert.equal(await first, clients[0]);
        assert.equal(clients[0].subscriptions.length, 1);
        pass('concurrent realtime callers share one connection and subscription');

        clients[0].close();
        let resolved = false;
        const recovery = w.App.connectRealtime().then(client => {resolved = true; return client;});
        await tick(); assert.equal(resolved, false, 'A disconnected client must not satisfy readiness');
        clients[0].connect(); assert.equal(await recovery, clients[0]);
        assert.equal(clients.length, 1);
        assert.equal(clients[0].subscriptions.length, 2);
        pass('reconnect waits for readiness and restores subscriptions on the same client');

        clients[0].close();
        const timeout = w.App.connectRealtime().catch(error => error);
        const alarm = [...timers.values()].find(value => value.delay === 10000);
        assert.ok(alarm); alarm.callback();
        assert.match((await timeout).message, /quá thời gian/);
        const retry = w.App.connectRealtime(); clients[0].connect();
        assert.equal(await retry, clients[0]); assert.equal(clients.length, 1);
        pass('a timed out caller can retry without orphaning or duplicating the socket');

        w.dispatchEvent(new w.PageTransitionEvent('pagehide', {persisted: true}));
        assert.equal(clients[0].active, false);
        w.dispatchEvent(new w.PageTransitionEvent('pageshow', {persisted: true}));
        await tick(); assert.equal(clients.length, 2);
        clients[1].connect();
        assert.equal(clients[1].subscriptions.length, 1);
        subscription.unsubscribe();
        assert.equal(clients[1].subscriptions[0].closed, true);
        clients[1].close(); clients[1].connect();
        assert.equal(clients[1].subscriptions.length, 1);
        pass('back navigation restores realtime; removed subscriptions stay removed');
    } finally { w.close(); }
}

async function chat() {
    const dom = new JSDOM(`<main data-match-id="1"><div data-page-error></div><div class="chat-shell">
        <h1 data-chat-name></h1><img data-chat-avatar><span data-chat-presence></span><span data-chat-presence-dot></span>
        <div data-chat-messages></div><input id="chat-search"><span data-chat-search-count></span>
        <div data-reply-draft><span data-reply-label></span><button data-reply-cancel></button></div>
        <div data-pinned-list></div><span data-pinned-count></span><span data-chat-hint></span>
        <form data-chat-form><input id="chat-text"><button type="submit">Gửi</button></form>
        <button data-emoji-compose>Emoji</button><input type="file" data-chat-image>
        <button data-record-voice>Ghi âm</button><button data-share-location></button><button data-unmatch></button>
        </div></main>`, {url: 'https://example.test/chat/1', runScripts: 'outside-only'});
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    w.CSS = {escape: value => value};
    w.eval(source('app'));
    const node = w.App.node, subscriptions = new Map(), requests = [], uploads = [];
    const message = id => ({id, matchId: 1, senderId: 1, clientMessageId: `message-${id}`, messageType: 'TEXT', content: `Tin nhắn ${id}`, revision: 0, createdAt: new Date(1000 * id).toISOString()});
    let historyGate = null, sendGate = null, mediaGate = null, uploadGate = null, latest = [message(4), message(3)];
    const client = {connected: true, publish() {}};
    w.App = {node, requestId: () => 'draft-1', clearProblem: target => {target.textContent = '';},
        renderProblem: (target, error) => {target.textContent = error.message;},
        connectRealtime: async () => client,
        subscribe: (destination, callback) => subscriptions.set(destination, callback),
        api: async (url, options) => {
            if (url === '/api/auth/me') return {userId: 1};
            if (url === '/api/matches') return [{id: 1, otherUserId: 2}];
            if (url === '/api/profiles/2') return {fullName: 'Nguyễn An', images: []};
            if (url === '/api/presence/matches') return {onlineUserIds: []};
            if (url.endsWith('/pinned')) return [];
            if (url.includes('/timeline')) {
                if (historyGate) {const pending = historyGate; historyGate = null; return pending.promise;}
                return {items: url.includes('page=1') ? [message(2), message(1)] : latest, calls: [], hasNext: !url.includes('page=1')};
            }
            if (url === '/api/messages/1' && options?.method === 'POST') {
                requests.push(JSON.parse(options.body)); return sendGate.promise;
            }
            if (url.includes('/voice?')) {uploads.push(url); return uploadGate.promise;}
            throw new Error(`Unexpected API: ${url}`);
        }};
    const tracks = [], recorders = [];
    Object.defineProperty(w.navigator, 'mediaDevices', {value: {getUserMedia: () => mediaGate.promise}});
    w.MediaRecorder = class {
        static isTypeSupported(type) { return type === 'audio/mp4'; }
        constructor(stream, options) { this.stream = stream; this.mimeType = options.mimeType; this.state = 'inactive'; recorders.push(this); }
        start() { this.state = 'recording'; }
        stop() { this.state = 'inactive'; this.ondataavailable({data: new w.Blob(['audio'], {type: this.mimeType})}); this.onstop(); }
    };
    const media = () => {const track = {stopped: false, stop() {this.stopped = true;}}; tracks.push(track); return {getTracks: () => [track]};};
    w.CallDetails = {terminal: []};
    w.eval(source('chat'));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    await tick(); await tick();
    const root = w.document.querySelector('[data-chat-messages]');
    Object.defineProperty(root, 'scrollHeight', {get: () => root.querySelectorAll('[data-message-id]').length * 100});
    Object.defineProperty(root, 'clientHeight', {get: () => 100});
    const emit = (queue, value) => subscriptions.get(`/user/queue/${queue}`)({body: JSON.stringify(value)});
    const ids = () => [...root.querySelectorAll('[data-message-id]')].map(row => Number(row.dataset.messageId));
    try {
        root.querySelector('[data-chat-older]').click(); await tick();
        assert.deepEqual(ids(), [1, 2, 3, 4]); root.scrollTop = 100;
        const refresh = deferred(); historyGate = refresh;
        w.document.dispatchEvent(new w.CustomEvent('app:realtime-ready', {detail: {reconnected: true}}));
        await tick(); emit('chat', message(6));
        refresh.resolve({items: [message(5), message(4), message(3)], calls: [], hasNext: true});
        await tick();
        assert.deepEqual(ids(), [1, 2, 3, 4, 5, 6]);
        assert.equal(root.scrollTop, 100);
        assert.equal(root.querySelector('[data-chat-older]').classList.contains('d-none'), true);
        pass('chat reconnect retains older pages, reading position and buffered messages');

        const form = w.document.querySelector('[data-chat-form]'), input = w.document.getElementById('chat-text');
        sendGate = deferred(); input.value = 'Xin chào';
        form.dispatchEvent(new w.Event('submit', {cancelable: true}));
        form.dispatchEvent(new w.Event('submit', {cancelable: true}));
        await tick(); assert.equal(requests.length, 1);
        const sent = {...message(7), clientMessageId: requests[0].clientMessageId, content: requests[0].content};
        emit('chat', sent); input.value = 'Bản nháp tiếp theo'; sendGate.resolve(sent); await tick();
        assert.equal(root.querySelectorAll('[data-message-id="7"]').length, 1);
        assert.equal(input.value, 'Bản nháp tiếp theo');
        assert.equal(form.querySelector('button').disabled, false);
        pass('rapid submit creates one message and preserves the next draft after server echo');

        emit('chat-seen', {matchId: 1, messageId: 7});
        emit('chat-updated', {...sent, revision: 1, pinned: true});
        assert.match(root.querySelector('[data-message-id="7"] [data-message-meta]').textContent, /Đã xem/);
        emit('chat', {...message(6), seenAt: new Date().toISOString()});
        assert.match(root.querySelector('[data-message-id="6"] [data-message-meta]').textContent, /Đã xem/);
        pass('seen receipts survive message edits and same-revision history updates');

        const record = w.document.querySelector('[data-record-voice]');
        mediaGate = deferred(); record.click(); await tick();
        w.dispatchEvent(new w.PageTransitionEvent('pagehide', {persisted: true}));
        w.dispatchEvent(new w.PageTransitionEvent('pageshow', {persisted: true}));
        mediaGate.resolve(media()); await tick();
        assert.equal(tracks.at(-1).stopped, true); assert.equal(recorders.length, 0);
        assert.equal(record.disabled, false);
        pass('late microphone permission after navigation immediately releases tracks');

        mediaGate = deferred(); record.click(); await tick(); mediaGate.resolve(media()); await tick();
        assert.equal(recorders.at(-1).mimeType, 'audio/mp4');
        w.dispatchEvent(new w.PageTransitionEvent('pagehide', {persisted: true}));
        await tick(); assert.equal(uploads.length, 0); assert.equal(tracks.at(-1).stopped, true);
        w.dispatchEvent(new w.PageTransitionEvent('pageshow', {persisted: true}));
        pass('leaving chat discards active recording without sending it');

        mediaGate = deferred(); uploadGate = deferred(); record.click(); await tick(); mediaGate.resolve(media()); await tick();
        record.click(); await tick();
        assert.equal(uploads.length, 1); assert.equal(record.disabled, true);
        assert.equal(tracks.at(-1).stopped, true);
        uploadGate.resolve({...message(8), messageType: 'VOICE', mediaUrl: '/voice.mp4'}); await tick();
        assert.equal(record.disabled, false); assert.equal(record.textContent, 'Ghi âm');
        pass('voice recording supports MP4 and stays busy until upload finishes');
    } finally { w.close(); }
}

(async () => {await realtime(); await chat();})().catch(error => {console.error(error); process.exitCode = 1;});

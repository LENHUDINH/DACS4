/* Run with JSDOM_MODULE pointing to an external jsdom installation. No database writes. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const {webcrypto} = require('node:crypto');
const read = name => fs.readFileSync(`src/main/resources/static/js/${name}.js`, 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 10));

async function main() {
    const dom = new JSDOM(`<main data-match-id="1"><div data-page-error></div><div class="chat-shell">
      <h1 data-chat-name></h1><img data-chat-avatar><span data-chat-presence></span><span data-chat-presence-dot></span>
      <div data-chat-messages></div><input id="chat-search"><span data-chat-search-count></span>
      <div data-reply-draft><span data-reply-label></span><button data-reply-cancel></button></div>
      <div data-pinned-list></div><span data-pinned-count></span><span data-chat-hint></span>
      <form data-chat-form><input id="chat-text"><button type="submit">Gửi</button></form>
      <button data-emoji-compose>Emoji</button><input type="file" data-chat-image>
      <button data-record-voice>Ghi âm</button><button data-share-location></button><button data-unmatch></button>
      </div></main><button class="btn" id="outside">Ngoài chat</button>`, {url: 'http://192.168.1.2/chat/1', runScripts: 'outside-only'});
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    Object.defineProperty(w.crypto, 'getRandomValues', {value: bytes => webcrypto.getRandomValues(bytes)});
    Object.defineProperty(w.crypto, 'randomUUID', {value: undefined});
    w.eval(read('app'));
    const ids = new Set(Array.from({length: 100}, () => w.App.requestId()));
    assert.equal(ids.size, 100);
    for (const id of ids) assert.match(id, /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/);
    console.log('PASS request IDs on HTTP without randomUUID');

    let failSend = false;
    let failBoot = true;
    const messages = [];
    const realNode = w.App.node;
    w.App = {requestId: w.App.requestId, node: realNode,
        clearProblem: target => {target.textContent = '';},
        renderProblem: (target, error) => {target.textContent = error.message;},
        connectRealtime: async () => {throw new Error('offline');}, subscribe: () => {},
        api: async (url, options) => {
            if (url === '/api/auth/me') {
                if (failBoot) {failBoot = false; throw new Error('Lỗi tải phiên tạm thời');}
                return {userId: 1};
            }
            if (url === '/api/matches') return [{id: 1, otherUserId: 2}];
            if (url === '/api/profiles/2') return {fullName: 'Nguyễn An', images: []};
            if (url === '/api/presence/matches') return {onlineUserIds: []};
            if (url.includes('/timeline')) return {items: [], calls: [], hasNext: false};
            if (url.endsWith('/pinned')) throw new Error('Không tải được ghim');
            if (url === '/api/messages/1' && options?.method === 'POST') {
                if (failSend) throw new Error('Mất mạng');
                const request = JSON.parse(options.body);
                const message = {...request, id: messages.length + 1, senderId: 1, messageType: 'TEXT', createdAt: new Date().toISOString()};
                messages.push(message); return message;
            }
            throw new Error(`Unexpected API: ${url}`);
        }};
    w.CallDetails = {terminal: []};
    w.eval(read('chat'));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    await tick();
    const form = w.document.querySelector('[data-chat-form]'), input = w.document.getElementById('chat-text');
    input.value = 'Xin chào'; form.dispatchEvent(new w.Event('submit', {cancelable: true})); await tick();
    assert.equal(messages.length, 1); assert.equal(input.value, '');
    assert.equal(form.querySelector('button').disabled, false);
    console.log('PASS send retries failed initialization and works without realtime/pins');
    failSend = true; input.value = 'Giữ bản nháp';
    form.dispatchEvent(new w.Event('submit', {cancelable: true})); await tick();
    assert.equal(input.value, 'Giữ bản nháp'); assert.equal(form.querySelector('button').disabled, false);
    console.log('PASS failed send preserves draft and restores button');
    w.document.querySelector('[data-emoji-compose]').click();
    w.document.querySelector('[data-emoji-pop] button').click();
    assert.ok(input.value.endsWith('❤️'));
    assert.equal(w.document.querySelector('[data-emoji-pop]'), null);
    console.log('PASS emoji picker inserts and closes');

    w.matchMedia = query => ({matches: query.includes('pointer: fine'), addEventListener() {}});
    w.eval(read('motion')); w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    let animations = 0;
    const outside = w.document.getElementById('outside');
    outside.animate = () => {animations++; return {finished: Promise.resolve(), cancel() {}};};
    w.document.documentElement.dataset.motion = 'reduced';
    w.HGMotion.reveal(outside); w.HGMotion.loveBurst(outside);
    assert.equal(animations, 0);
    const send = form.querySelector('button'); send.className = 'btn';
    send.dispatchEvent(new w.MouseEvent('pointerover', {bubbles: true}));
    assert.equal(w.document.querySelectorAll('.hover-heart').length, 0);
    console.log('PASS reduced motion respected and chat hover remains quiet');
    dom.window.close();
}
main().catch(error => {console.error(error); process.exitCode = 1;});

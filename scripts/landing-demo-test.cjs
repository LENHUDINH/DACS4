/* Browser-only public demo regressions. No server, user account or database. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const markup = fs.readFileSync('src/main/resources/templates/landing.html', 'utf8');
const script = fs.readFileSync('src/main/resources/static/js/landing.js', 'utf8');

async function fixture({reduced = false} = {}) {
    const dom = new JSDOM(markup, {url: 'https://example.test/', runScripts: 'outside-only', pretendToBeVisual: true});
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    let requests = 0;
    w.fetch = w.WebSocket = w.XMLHttpRequest = () => { requests++; throw new Error('Public demo must not use a transport'); };
    Object.defineProperty(w, 'App', {get() { throw new Error('Public demo must not depend on authenticated App'); }});
    const preference = new w.EventTarget(); preference.matches = reduced;
    w.matchMedia = () => preference;
    const frames = new Map(); let next = 0;
    w.requestAnimationFrame = callback => { frames.set(++next, callback); return next; };
    w.cancelAnimationFrame = id => frames.delete(id);
    const find = selector => w.document.querySelector(selector);
    w.eval(script);
    const pointer = (type, x, y = 0) => {
        const event = new w.MouseEvent(type, {bubbles: true, clientX: x, clientY: y, button: 0});
        Object.defineProperty(event, 'pointerId', {value: 1});
        find('[data-demo-profile]').dispatchEvent(event);
    };
    return {dom, w, find, pointer, frames, requests: () => requests};
}

async function main() {
    const test = await fixture();
    const {w, find} = test;
    assert.equal(find('[data-demo-like]').disabled, false);
    find('[data-demo-like]').click();
    assert.equal(find('[data-demo-deck]').hidden, true);
    assert.equal(find('[data-demo-chat]').hidden, false);
    assert.equal(w.document.activeElement.id, 'demo-chat-title');
    assert.match(find('[data-demo-status]').textContent, /bản minh họa/);
    console.log('PASS liking a fictional profile opens local chat and moves focus');

    const input = find('#demo-message');
    input.value = '<img src=x onerror=alert(1)> Xin chào';
    find('[data-demo-form]').dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
    assert.equal(find('[data-demo-messages] img'), null);
    assert.equal(find('.demo-message-own').textContent, '<img src=x onerror=alert(1)> Xin chào');
    assert.equal(input.value, '');
    assert.equal(test.requests(), 0);
    console.log('PASS messages are escaped text and never use App or transport');

    const count = find('[data-demo-messages]').childElementCount;
    input.value = '   ';
    find('[data-demo-form]').dispatchEvent(new w.Event('submit', {cancelable: true}));
    assert.equal(find('[data-demo-messages]').childElementCount, count);
    input.value = 'a'.repeat(201);
    find('[data-demo-form]').dispatchEvent(new w.Event('submit', {cancelable: true}));
    assert.equal(find('[data-demo-messages]').childElementCount, count);
    console.log('PASS blank and overlong messages are rejected');

    for (let i = 0; i < 30; i++) {
        input.value = `Lời chào ${i}`;
        find('[data-demo-form]').dispatchEvent(new w.Event('submit', {cancelable: true}));
    }
    assert.ok(find('[data-demo-messages]').childElementCount <= 14);
    console.log('PASS long demo sessions keep a bounded chat DOM');

    find('[data-demo-next]').click();
    assert.match(find('[data-demo-name]').textContent, /Linh/);
    find('[data-demo-profile]').dispatchEvent(new w.KeyboardEvent('keydown', {key: 'ArrowLeft', cancelable: true}));
    assert.match(find('[data-demo-name]').textContent, /An/);
    find('[data-demo-pass]').click();
    assert.equal(find('[data-demo-finish]').hidden, false);
    assert.equal(w.document.activeElement.getAttribute('href'), '/register');
    find('[data-demo-reset]').click();
    assert.match(find('[data-demo-name]').textContent, /Mai/);
    assert.equal(find('[data-demo-messages]').childElementCount, 0);
    assert.equal(find('[data-demo-chat]').hidden, true);
    console.log('PASS keyboard/pass/next exhaust profiles and reset restores the initial demo');

    test.pointer('pointerdown', 0);
    test.pointer('pointermove', 90);
    assert.equal(test.frames.size, 1);
    test.pointer('pointercancel', 90);
    assert.equal(test.frames.size, 0);
    test.pointer('pointerup', 90);
    assert.equal(find('[data-demo-chat]').hidden, true);
    test.pointer('pointerdown', 0);
    test.pointer('pointermove', 10, 80);
    test.pointer('pointerup', 10, 80);
    assert.match(find('[data-demo-name]').textContent, /Mai/);
    console.log('PASS canceled and vertical gestures never create a match');

    test.pointer('pointerdown', 0);
    test.pointer('pointermove', 90);
    w.dispatchEvent(new w.Event('pagehide'));
    assert.equal(test.frames.size, 0);
    test.pointer('pointerup', 90);
    assert.equal(find('[data-demo-chat]').hidden, true);
    test.pointer('pointerdown', 0);
    test.pointer('pointerup', 90);
    assert.equal(find('[data-demo-chat]').hidden, false);
    console.log('PASS pagehide cancels drag and a later fresh swipe still works');
    w.close();

    const quiet = await fixture({reduced: true});
    quiet.pointer('pointerdown', 0); quiet.pointer('pointermove', 90);
    assert.equal(quiet.frames.size, 0);
    assert.equal(quiet.find('[data-demo-profile]').style.transform, '');
    quiet.pointer('pointerup', 90);
    assert.equal(quiet.find('[data-demo-chat]').hidden, false);
    quiet.w.close();
    console.log('PASS reduced motion avoids animation work while keeping swipe usable');

    const staticDom = new JSDOM(markup);
    assert.match(staticDom.window.document.querySelector('h1').textContent, /Một lời chào/);
    assert.equal(staticDom.window.document.querySelector('[data-demo-like]').disabled, true);
    assert.ok(staticDom.window.document.querySelector('a[href="/register"]'));
    staticDom.window.close();
    console.log('PASS without JavaScript the landing content and signup link remain accessible');
}
main().catch(error => {console.error(error); process.exitCode = 1;});

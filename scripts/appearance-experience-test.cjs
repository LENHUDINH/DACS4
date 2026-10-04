/* Device preferences and reading aids: no requests, database, or dependency installation. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const source = name => fs.readFileSync(`src/main/resources/static/js/${name}.js`, 'utf8');

async function fixture({path = '/settings', blockedStorage = false, saved = {}} = {}) {
    const dom = new JSDOM(`<main><button data-theme-choice="light">Sáng</button><button data-theme-choice="dark">Tối</button>
        <button data-theme-choice="system">Hệ thống</button><button data-font-choice="normal">Vừa</button>
        <button data-font-choice="large">Lớn</button><input id="reduceMotion" type="checkbox">
        <input id="decorativeEffects" type="checkbox"><span data-motion-status></span>
        <span data-motion-preview-heart></span><button data-motion-preview-trigger>Thử</button></main>`, {
        url: `https://example.test${path}`, runScripts: 'outside-only', pretendToBeVisual: true
    });
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    const media = new Map();
    w.matchMedia = query => {
        if (!media.has(query)) { const event = new w.EventTarget(); event.matches = false; media.set(query, event); }
        return media.get(query);
    };
    for (const [key, value] of Object.entries(saved)) w.localStorage.setItem(key, value);
    if (blockedStorage) Object.defineProperty(w, 'localStorage', {get() { throw new Error('Storage unavailable'); }});
    const frames = new Map(); let id = 0, position = 0, hidden = false;
    Object.defineProperty(w.document, 'hidden', {get: () => hidden});
    Object.defineProperty(w.document.documentElement, 'scrollHeight', {value: 2600});
    Object.defineProperty(w, 'innerHeight', {value: 600});
    Object.defineProperty(w, 'scrollY', {get: () => position});
    w.requestAnimationFrame = callback => {frames.set(++id, callback); return id;};
    w.cancelAnimationFrame = frame => frames.delete(frame);
    const scrolls = [];
    w.scrollTo = options => {scrolls.push(options); position = options.top; w.dispatchEvent(new w.Event('scroll'));};
    w.eval(source('theme-boot'));
    return {dom, w, media, frames, scrolls,
        flush() {const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback());},
        scroll(y) {position = y; w.dispatchEvent(new w.Event('scroll'));},
        hide(value) {hidden = value; w.document.dispatchEvent(new w.Event('visibilitychange'));}
    };
}

async function main() {
    const first = await fixture({saved: {'hg-decorative-effects': 'off'}});
    const {w} = first;
    const effectsButton = w.document.querySelector('[data-effects-toggle]');
    assert.equal(w.document.documentElement.dataset.effects, 'off');
    assert.equal(effectsButton.getAttribute('aria-pressed'), 'false');
    let changes = 0;
    w.document.addEventListener('hg:effects-change', () => changes++);
    effectsButton.click();
    assert.equal(w.HGAppearance.decorativeEffects(), true);
    assert.equal(w.localStorage.getItem('hg-decorative-effects'), null);
    assert.equal(w.document.getElementById('decorativeEffects').checked, true);
    assert.equal(changes, 1, 'one activation must change the preference only once');
    w.document.querySelector('[data-theme-choice="dark"]').click();
    assert.equal(w.document.documentElement.dataset.theme, 'dark');
    assert.equal(w.document.querySelector('[data-theme-choice="dark"]').getAttribute('aria-pressed'), 'true');
    w.document.querySelector('[data-font-choice="large"]').click();
    assert.equal(w.document.documentElement.dataset.font, 'large');
    console.log('PASS immediate appearance controls, stored effects and accessible selected state');

    let bursts = 0;
    w.HGMotion = {loveBurst() {bursts++;}};
    const preview = w.document.querySelector('[data-motion-preview-trigger]');
    preview.click(); assert.equal(bursts, 1);
    w.HGAppearance.setReducedMotion(true); preview.click(); assert.equal(bursts, 1);
    w.HGAppearance.setReducedMotion(false);
    const osMotion = w.matchMedia('(prefers-reduced-motion: reduce)');
    osMotion.matches = true; osMotion.dispatchEvent(new w.Event('change'));
    preview.click(); assert.equal(bursts, 1);
    assert.match(w.document.querySelector('[data-motion-status]').textContent, /giảm chuyển động/);
    osMotion.matches = false; osMotion.dispatchEvent(new w.Event('change'));
    w.HGAppearance.setDecorativeEffects(false); preview.click(); assert.equal(bursts, 1);
    console.log('PASS preview respects OS/app reduced motion and decorative preference');

    w.localStorage.removeItem('hg-decorative-effects');
    w.localStorage.setItem('hg-theme', 'light');
    w.dispatchEvent(new w.PageTransitionEvent('pageshow', {persisted: true}));
    assert.equal(w.HGAppearance.decorativeEffects(), true);
    assert.equal(w.HGAppearance.theme(), 'light');
    assert.equal(w.document.querySelectorAll('[data-effects-toggle]').length, 1);
    assert.equal(effectsButton.getAttribute('aria-pressed'), 'true');
    console.log('PASS restored pages refresh preferences without duplicate controls');
    first.dom.window.close();

    const privateBrowser = await fixture({blockedStorage: true});
    privateBrowser.w.HGAppearance.setDecorativeEffects(false);
    privateBrowser.w.HGAppearance.setTheme('dark');
    privateBrowser.w.dispatchEvent(new privateBrowser.w.PageTransitionEvent('pageshow', {persisted: true}));
    assert.equal(privateBrowser.w.HGAppearance.decorativeEffects(), false);
    assert.equal(privateBrowser.w.HGAppearance.theme(), 'dark');
    privateBrowser.w.document.querySelector('[data-effects-toggle]').click();
    assert.equal(privateBrowser.w.HGAppearance.decorativeEffects(), true);
    privateBrowser.dom.window.close();
    console.log('PASS appearance remains usable when storage is blocked');

    const reading = await fixture({path: '/'});
    reading.w.eval(source('experience'));
    reading.flush();
    const top = reading.w.document.querySelector('[data-scroll-top]');
    assert.equal(top.hidden, true);
    for (let n = 0; n < 30; n++) reading.scroll(1000);
    assert.equal(reading.frames.size, 1, 'scroll input coalesces into one paint');
    reading.flush(); assert.equal(top.hidden, false);
    assert.equal(reading.w.document.querySelector('.reading-progress').style.transform, 'scaleX(0.5000)');
    top.focus(); top.click();
    assert.equal(reading.w.document.activeElement, reading.w.document.querySelector('main'));
    assert.equal(reading.scrolls.at(-1).behavior, 'smooth');
    reading.flush(); assert.equal(top.hidden, true);
    reading.scroll(1000); reading.flush();
    reading.w.HGAppearance.setReducedMotion(true); top.click();
    assert.equal(reading.scrolls.at(-1).behavior, 'instant');
    reading.scroll(700); reading.hide(true);
    assert.equal(reading.frames.size, 0);
    reading.scroll(900); assert.equal(reading.frames.size, 0);
    reading.hide(false); assert.equal(reading.frames.size, 1);
    reading.w.dispatchEvent(new reading.w.PageTransitionEvent('pagehide'));
    assert.equal(reading.frames.size, 0);
    reading.w.dispatchEvent(new reading.w.PageTransitionEvent('pageshow', {persisted: true}));
    assert.equal(reading.frames.size, 1);
    reading.dom.window.close();
    console.log('PASS reading progress, keyboard focus, reduced scroll and suspended lifecycle');

    const call = await fixture({path: '/call/2'});
    call.w.eval(source('experience'));
    assert.equal(call.w.document.querySelector('[data-scroll-top]'), null);
    assert.equal(call.w.document.querySelector('[data-effects-toggle]'), null);
    call.dom.window.close();
    console.log('PASS call pages exclude decorative and reading controls');

    const navigation = await fixture();
    navigation.w.document.body.insertAdjacentHTML('afterbegin', '<nav class="app-navbar"><a class="nav-link" href="/settings">Cài đặt</a><a class="nav-link" href="/discovery">Khám phá</a></nav><div class="settings-tabs"><button class="nav-link active" role="tab" aria-selected="true">Tài khoản</button><button class="nav-link" role="tab" aria-selected="false">Giao diện</button></div>');
    navigation.w.fetch = async () => ({ok: true, status: 200, headers: {get: () => 'application/json'}, json: async () => ({role: 'USER', unreadCount: 0})});
    navigation.w.eval(source('app'));
    navigation.w.document.dispatchEvent(new navigation.w.Event('DOMContentLoaded'));
    assert.equal(navigation.w.document.querySelector('.settings-tabs .active').textContent, 'Tài khoản');
    assert.equal(navigation.w.document.querySelector('.settings-tabs .active').getAttribute('aria-selected'), 'true');
    assert.equal(navigation.w.document.querySelector('.app-navbar .active').getAttribute('href'), '/settings');
    await new Promise(resolve => setTimeout(resolve, 0));
    navigation.dom.window.close();
    console.log('PASS route highlighting preserves Bootstrap page-tab state');
}
main().catch(error => {console.error(error); process.exitCode = 1;});

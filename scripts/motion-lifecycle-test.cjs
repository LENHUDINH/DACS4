/* Run with JSDOM_MODULE pointing to an external jsdom installation. No network or database. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync('src/main/resources/static/js/motion.js', 'utf8');

async function fixture({path = '/home', reduced = false, finePointer = true, scene = true, body = '', intersections = false, effects = true} = {}) {
    const dom = new JSDOM(`<main>${body}${scene ? '<div data-connection-scene><div data-scene-depth="1"></div></div>' : ''}<button class="btn">Test</button></main>`, {
        url: `https://example.test${path}`, runScripts: 'outside-only', pretendToBeVisual: true
    });
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    const media = new Map();
    w.matchMedia = query => {
        if (!media.has(query)) {
            const result = new w.EventTarget();
            result.matches = query.includes('reduced-motion') ? reduced : finePointer;
            media.set(query, result);
        }
        return media.get(query);
    };
    let hidden = false;
    Object.defineProperty(w.document, 'hidden', {get: () => hidden});
    w.document.documentElement.dataset.effects = effects ? 'on' : 'off';
    let time = 1000;
    Object.defineProperty(w.performance, 'now', {value: () => time});
    const timers = new Set();
    const set = w.setTimeout.bind(w), clear = w.clearTimeout.bind(w);
    w.setTimeout = (callback, delay) => {
        const id = set(() => { timers.delete(id); callback(); }, delay);
        timers.add(id); return id;
    };
    w.clearTimeout = id => { timers.delete(id); clear(id); };
    w.Element.prototype.getBoundingClientRect = () => ({left: 0, right: 200, top: 0, bottom: 200, width: 200, height: 200});
    let frameId = 0;
    const frames = new Map();
    w.requestAnimationFrame = callback => { frames.set(++frameId, callback); return frameId; };
    w.cancelAnimationFrame = id => frames.delete(id);
    const observers = [];
    if (intersections) {
        w.IntersectionObserver = class {
            constructor(callback) { this.callback = callback; this.targets = new Set(); observers.push(this); }
            observe(element) { this.targets.add(element); }
            unobserve(element) { this.targets.delete(element); }
        };
    }
    w.eval(source);
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    return {
        dom, w, frames, observers, timers,
        advance(milliseconds = 250) { time += milliseconds; },
        effects(value) {
            w.document.documentElement.dataset.effects = value ? 'on' : 'off';
            w.document.dispatchEvent(new w.CustomEvent('hg:effects-change', {detail: {enabled: value}}));
        },
        flush() { const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach(callback => callback()); },
        preference(value) {
            w.document.documentElement.dataset.motion = value ? 'reduced' : 'full';
            w.document.dispatchEvent(new w.CustomEvent('hg:motion-change', {detail: {reduced: value}}));
        },
        osPreference(value) {
            const query = w.matchMedia('(prefers-reduced-motion: reduce)');
            query.matches = value; query.dispatchEvent(new w.Event('change'));
        },
        visibility(value) { hidden = value; w.document.dispatchEvent(new w.Event('visibilitychange')); }
    };
}

async function main() {
    const test = await fixture();
    const {w} = test;
    const scene = w.document.querySelector('[data-connection-scene]');
    const layer = scene.firstElementChild;
    assert.ok(w.document.querySelector('.love-bg'));
    assert.ok(w.document.querySelectorAll('.love-heart').length <= 12);
    scene.dispatchEvent(new w.MouseEvent('pointermove', {clientX: 180, clientY: 180}));
    test.flush();
    assert.notEqual(layer.style.transform, 'translate3d(0.00px, 0.00px, 0)');
    test.preference(true);
    assert.equal(layer.style.transform, 'translate3d(0.00px, 0.00px, 0)');
    assert.equal(w.document.querySelector('.love-bg'), null);
    w.dispatchEvent(new w.Event('scroll'));
    assert.equal(test.frames.size, 0, 'reduced motion should not queue layout work on scroll');
    console.log('PASS in-app reduced motion resets parallax and stops scroll work');

    for (const type of ['pagereveal', 'pageswap']) {
        let skips = 0;
        const event = new w.Event(type);
        event.viewTransition = {ready: Promise.resolve(), finished: Promise.resolve(), skipTransition() { skips++; }};
        w.dispatchEvent(event);
        assert.equal(skips, 1);
    }
    console.log('PASS in-app reduced motion skips native page transitions');

    test.preference(false);
    assert.ok(w.document.querySelector('.love-bg'));
    test.osPreference(true);
    assert.equal(w.document.querySelector('.love-bg'), null);
    test.osPreference(false);
    assert.equal(w.document.querySelectorAll('.love-bg').length, 1);
    console.log('PASS OS and app preference toggles restore one ambience layer');

    let layoutReads = 0;
    scene.getBoundingClientRect = () => {
        layoutReads++;
        return {left: 0, right: 200, top: 0, bottom: 200, width: 200, height: 200};
    };
    for (let i = 0; i < 50; i++) {
        scene.dispatchEvent(new w.MouseEvent('pointermove', {clientX: 150 + i, clientY: 180}));
    }
    assert.equal(layoutReads, 0, 'pointer samples must not trigger synchronous layout');
    assert.equal(test.frames.size, 1, 'all samples should share one scheduled frame');
    test.flush();
    assert.equal(layoutReads, 1);
    console.log('PASS rapid pointer movement batches layout into one frame');

    scene.dispatchEvent(new w.MouseEvent('pointermove', {clientX: 180, clientY: 180}));
    assert.equal(test.frames.size, 1);
    test.visibility(true);
    assert.equal(test.frames.size, 0, 'hidden tabs must cancel pending scene work');
    test.visibility(false);
    assert.equal(layer.style.transform, 'translate3d(0.00px, 0.00px, 0)');
    console.log('PASS scene work cancels when hidden and resumes without a stale pointer');
    scene.dispatchEvent(new w.MouseEvent('pointermove', {clientX: 180, clientY: 180}));
    test.flush();
    w.dispatchEvent(new w.Event('pagehide'));
    assert.equal(test.frames.size, 0);
    assert.equal(w.document.documentElement.classList.contains('motion-paused'), true);
    const readsBeforeSuspension = layoutReads;
    w.dispatchEvent(new w.Event('scroll'));
    w.dispatchEvent(new w.Event('resize'));
    scene.dispatchEvent(new w.MouseEvent('pointermove', {clientX: 180, clientY: 180}));
    test.preference(true); test.preference(false);
    assert.equal(test.frames.size, 0, 'a cached document must not reschedule scene work');
    assert.equal(layoutReads, readsBeforeSuspension, 'preference events on a cached document must not read layout');
    w.dispatchEvent(new w.Event('pageshow'));
    test.flush();
    assert.equal(layer.style.transform, 'translate3d(0.00px, 0.00px, 0)');
    assert.equal(w.document.documentElement.classList.contains('motion-paused'), false);
    console.log('PASS restored pages resume motion without reusing an old parallax pointer');
    w.close();

    const quiet = await fixture({scene: false});
    let cancelled = 0;
    quiet.w.document.querySelector('.btn').animate = () => {
        let finish;
        return {finished: new Promise(resolve => { finish = resolve; }), cancel() { cancelled++; finish(); }};
    };
    quiet.w.HGMotion.reveal(quiet.w.document.querySelector('.btn'));
    quiet.visibility(true);
    assert.equal(cancelled, 1);
    assert.ok(quiet.w.document.documentElement.classList.contains('motion-paused'));
    quiet.visibility(false);
    assert.equal(quiet.w.document.documentElement.classList.contains('motion-paused'), false);
    assert.equal(quiet.w.document.querySelectorAll('.love-bg').length, 1);
    console.log('PASS pages without scenes pause/cancel motion in hidden tabs and resume');
    const quietButton = quiet.w.document.querySelector('.btn');
    quietButton.dispatchEvent(new quiet.w.MouseEvent('pointerover', {bubbles: true}));
    quietButton.dispatchEvent(new quiet.w.MouseEvent('pointerdown', {bubbles: true, button: 0, clientX: 50, clientY: 50}));
    assert.equal(quiet.w.document.querySelectorAll('.hover-heart').length, 3);
    assert.ok(quiet.w.document.querySelector('.ripple-ink'));
    quiet.w.dispatchEvent(new quiet.w.Event('pagehide'));
    assert.equal(quiet.w.document.querySelector('.hover-heart, .ripple-ink'), null);
    quiet.w.dispatchEvent(new quiet.w.Event('pageshow'));
    assert.equal(quiet.w.document.querySelector('.hover-heart, .ripple-ink'), null);
    console.log('PASS pagehide removes transient feedback before back-forward cache restoration');
    quiet.w.close();

    const transitions = await fixture({scene: false});
    function transitionEvent(type) {
        let skips = 0;
        let finish;
        const event = new transitions.w.Event(type);
        event.viewTransition = {
            ready: Promise.reject(new Error('A skipped transition is allowed to reject ready')),
            finished: new Promise(resolve => { finish = resolve; }),
            skipTransition() { skips++; }
        };
        return {event, finish, skipped: () => skips};
    }
    const outgoing = transitionEvent('pageswap');
    transitions.w.dispatchEvent(outgoing.event);
    transitions.visibility(true);
    transitions.w.dispatchEvent(new transitions.w.Event('pagehide'));
    assert.equal(outgoing.skipped(), 0, 'normal outgoing pagehide must not cancel cross-document navigation animation');
    outgoing.finish();
    transitions.visibility(false);
    transitions.w.dispatchEvent(new transitions.w.Event('pageshow'));
    console.log('PASS outgoing native transitions survive normal document hide and navigation');

    const appTransition = transitionEvent('pagereveal');
    transitions.w.dispatchEvent(appTransition.event);
    transitions.preference(true);
    assert.equal(appTransition.skipped(), 1);
    appTransition.finish();
    transitions.preference(false);
    const osTransition = transitionEvent('pagereveal');
    transitions.w.dispatchEvent(osTransition.event);
    transitions.osPreference(true);
    assert.equal(osTransition.skipped(), 1);
    osTransition.finish();
    transitions.osPreference(false);
    const backgroundTransition = transitionEvent('pagereveal');
    transitions.w.dispatchEvent(backgroundTransition.event);
    transitions.visibility(true);
    assert.equal(backgroundTransition.skipped(), 1);
    backgroundTransition.finish();
    await Promise.resolve();
    console.log('PASS active incoming transitions stop when OS/app motion changes or the tab is hidden');
    transitions.w.close();

    const repeating = await fixture({scene: false});
    let replaced = 0;
    const badge = repeating.w.document.querySelector('.btn');
    badge.animate = () => {
        let finish;
        return {finished: new Promise(resolve => { finish = resolve; }), cancel() { replaced++; finish(); }};
    };
    repeating.w.HGMotion.reveal(badge);
    repeating.w.HGMotion.reveal(badge);
    assert.equal(replaced, 1, 'new realtime feedback must cancel the previous reveal');
    await Promise.resolve(); await Promise.resolve();
    repeating.preference(true);
    assert.equal(replaced, 2, 'reduced motion must cancel the current reveal too');
    console.log('PASS repeated feedback replaces the prior animation and remains cancellable');
    repeating.w.close();

    const touch = await fixture({scene: false, finePointer: false});
    assert.equal(touch.w.document.querySelectorAll('.love-heart').length, 3);
    touch.w.document.querySelector('.btn').dispatchEvent(new touch.w.MouseEvent('pointerover', {bubbles: true}));
    assert.equal(touch.w.document.querySelectorAll('.hover-heart').length, 0);
    console.log('PASS touch devices use a small ambience layer and avoid hover particles');
    touch.w.close();

    const initiallyReduced = await fixture({reduced: true, scene: false});
    assert.equal(initiallyReduced.w.document.querySelector('.love-bg'), null);
    initiallyReduced.osPreference(false);
    const button = initiallyReduced.w.document.querySelector('.btn');
    button.dispatchEvent(new initiallyReduced.w.MouseEvent('pointerover', {bubbles: true}));
    assert.equal(initiallyReduced.w.document.querySelectorAll('.hover-heart').length, 3);
    console.log('PASS enabling motion after initial reduction also enables hover feedback');
    initiallyReduced.w.close();

    for (const [path, body] of [['/chat/1', '<section class="chat-shell"></section>'], ['/call/1', '<section class="call-panel-page"></section>']]) {
        const mediaPage = await fixture({path, body, scene: false});
        assert.equal(mediaPage.w.document.querySelector('.love-bg'), null);
        mediaPage.preference(true); mediaPage.preference(false);
        mediaPage.visibility(true); mediaPage.visibility(false);
        assert.equal(mediaPage.w.document.querySelector('.love-bg'), null);
        mediaPage.w.close();
    }
    console.log('PASS chat and call pages avoid decorative background animation');

    const landing = await fixture({path: '/', scene: false, finePointer: false, intersections: true,
        body: '<div class="landing-page"><div class="landing-hero-art" data-connection-scene><i data-scene-depth="1"></i></div><section data-reveal>Visible content</section></div>'});
    assert.equal(landing.w.document.querySelector('.love-bg'), null);
    const landingScene = landing.w.document.querySelector('.landing-hero-art');
    let touchLayoutReads = 0;
    landingScene.getBoundingClientRect = () => {
        touchLayoutReads++;
        return {left: 0, right: 200, top: -50, bottom: 150, width: 200, height: 200};
    };
    for (let i = 0; i < 40; i++) landing.w.dispatchEvent(new landing.w.Event('scroll'));
    assert.equal(landing.frames.size, 0);
    assert.equal(touchLayoutReads, 0);
    assert.equal(landingScene.firstElementChild.style.transform, '');
    console.log('PASS landing uses its own artwork and avoids parallax/layout work on touch');

    const section = landing.w.document.querySelector('[data-reveal]');
    const revealObserver = landing.observers.find(observer => observer.targets.has(section));
    assert.ok(revealObserver, 'public sections participate in the existing reveal system');
    let reveals = 0;
    section.animate = () => { reveals++; return {finished: Promise.resolve(), cancel() {}}; };
    revealObserver.callback([{target: section, isIntersecting: true}]);
    assert.equal(reveals, 1);
    assert.equal(revealObserver.targets.has(section), false);
    landing.w.HGMotion.observe();
    assert.equal(revealObserver.targets.has(section), false, 'revealed sections cannot be re-enqueued');
    assert.equal(section.textContent, 'Visible content');
    console.log('PASS public scroll reveal runs once and leaves real content visible');
    landing.w.close();

    const expressive = await fixture({path: '/', scene: false, body: '<div class="landing-page"><div id="space" data-heart-surface></div><input id="input"><p id="copy">Readable text</p><video id="video"></video><button data-effects-toggle>Effects</button><button data-scroll-top>Top</button></div>'});
    const space = expressive.w.document.getElementById('space');
    let trailLayoutReads = 0;
    space.getBoundingClientRect = () => { trailLayoutReads++; throw new Error('Trail should never measure layout'); };
    function pointer(target, x = 80, y = 80, extra = {}) {
        const event = new expressive.w.MouseEvent('pointermove', {bubbles: true, clientX: x, clientY: y, ...extra});
        if (extra.pointerType) Object.defineProperty(event, 'pointerType', {value: extra.pointerType});
        target.dispatchEvent(event);
    }
    function blankClick(target = space, extra = {}) {
        expressive.advance();
        const event = new expressive.w.MouseEvent('click', {bubbles: true, cancelable: true, detail: 1, button: 0, clientX: 80, clientY: 90, ...extra});
        target.dispatchEvent(event);
        assert.equal(event.defaultPrevented, false, 'decorations must not intercept clicks');
    }
    for (let i = 0; i < 100; i++) { expressive.advance(120); pointer(space, 80 + i * 15, 80); }
    assert.equal(expressive.w.document.querySelectorAll('.pointer-heart').length, 8);
    assert.equal(trailLayoutReads, 0);
    assert.equal(expressive.frames.size, 0, 'pointer hearts require no animation-frame loop');
    assert.equal(expressive.w.document.querySelector('.love-bg'), null, 'landing should keep its own artwork');
    for (let i = 0; i < 100; i++) blankClick();
    assert.equal(expressive.w.document.querySelectorAll('.pointer-heart, .motion-click-heart, .hover-heart, .ripple-ink').length, 24);
    assert.equal(expressive.timers.size, 24, 'transient lifetime timers must share the node budget');
    assert.ok(expressive.w.document.querySelector('.motion-heart-layer[aria-hidden="true"]'));
    assert.equal(expressive.w.document.querySelectorAll('.motion-heart-layer').length, 1);
    console.log('PASS rapid desktop pointer and blank clicks remain bounded with zero trail layout reads or RAF loops');

    expressive.effects(false);
    assert.equal(expressive.w.document.querySelector('.pointer-heart, .motion-click-heart, .motion-heart-layer'), null);
    assert.equal(expressive.timers.size, 0, 'turning effects off clears all transient timers');
    pointer(space); blankClick();
    assert.equal(expressive.w.document.querySelector('.pointer-heart, .motion-click-heart'), null);
    expressive.effects(true);
    for (const selector of ['#input', '#video', '[data-effects-toggle]', '[data-scroll-top]']) {
        const target = expressive.w.document.querySelector(selector);
        expressive.advance(); pointer(target);
        blankClick(target);
    }
    assert.equal(expressive.w.document.querySelector('.motion-click-heart'), null, 'forms, media and preference/navigation controls are excluded');
    assert.equal(expressive.w.document.querySelector('.pointer-heart'), null, 'form, media and utility controls are excluded from trails');
    blankClick(expressive.w.document.querySelector('#copy'));
    assert.equal(expressive.w.document.querySelectorAll('.motion-click-heart').length, 6, 'readable text clicks also show hearts');
    expressive.effects(false); expressive.effects(true);
    expressive.advance(); pointer(space, 120, 120, {pointerType: 'touch'});
    expressive.advance(); pointer(space, 140, 140, {buttons: 1});
    assert.equal(expressive.w.document.querySelectorAll('.pointer-heart').length, 1, 'mouse dragging leaves a trail');
    expressive.effects(false); expressive.effects(true);
    blankClick(space, {detail: 0});
    blankClick(space, {ctrlKey: true});
    const getSelection = expressive.w.getSelection;
    expressive.w.getSelection = () => ({isCollapsed: false});
    blankClick();
    expressive.w.getSelection = getSelection;
    assert.equal(expressive.w.document.querySelector('.pointer-heart, .motion-click-heart'), null);
    blankClick();
    assert.equal(expressive.w.document.querySelectorAll('.motion-click-heart').length, 6);
    expressive.visibility(true);
    assert.equal(expressive.timers.size, 0);
    pointer(space); blankClick();
    assert.equal(expressive.w.document.querySelector('.pointer-heart, .motion-click-heart'), null);
    expressive.visibility(false);
    expressive.w.dispatchEvent(new expressive.w.Event('pagehide'));
    pointer(space); blankClick();
    assert.equal(expressive.w.document.querySelector('.pointer-heart, .motion-click-heart'), null, 'a cached document cannot create late feedback');
    expressive.w.dispatchEvent(new expressive.w.Event('pageshow'));
    expressive.advance(); pointer(space);
    assert.equal(expressive.w.document.querySelectorAll('.pointer-heart').length, 1);
    expressive.preference(true);
    assert.equal(expressive.timers.size, 0);
    assert.equal(expressive.w.document.querySelector('.pointer-heart'), null);
    console.log('PASS effects preferences, selection, touch/drag, backgrounding and BFCache clean up and gate decorative feedback');
    expressive.w.close();

    const controls = await fixture({scene: false, body: '<button id="disabled" class="btn" disabled>Disabled</button><button id="busy" class="btn" aria-busy="true">Busy</button><button id="aria-disabled" class="btn" aria-disabled="true">Disabled</button><a id="link" class="btn" href="#destination">Visit</a>'});
    const enabled = controls.w.document.querySelector('main > .btn:last-child');
    const keyboardClick = new controls.w.MouseEvent('click', {bubbles: true, cancelable: true, detail: 0});
    enabled.dispatchEvent(keyboardClick);
    assert.equal(keyboardClick.defaultPrevented, false);
    assert.equal(enabled.classList.contains('is-motion-pressed'), true);
    assert.equal(enabled.querySelectorAll('.ripple-ink').length, 1);
    for (const id of ['disabled', 'busy', 'aria-disabled']) {
        const control = controls.w.document.getElementById(id);
        control.dispatchEvent(new controls.w.MouseEvent('pointerdown', {bubbles: true, button: 0}));
        control.dispatchEvent(new controls.w.MouseEvent('click', {bubbles: true, detail: 0}));
        control.dispatchEvent(new controls.w.MouseEvent('pointerover', {bubbles: true}));
        assert.equal(control.classList.contains('is-motion-pressed'), false);
        assert.equal(control.querySelector('.ripple-ink'), null);
    }
    assert.equal(controls.w.document.querySelector('.hover-heart'), null);
    const link = controls.w.document.getElementById('link');
    const linkClick = new controls.w.MouseEvent('click', {bubbles: true, cancelable: true, detail: 0});
    link.dispatchEvent(linkClick);
    assert.equal(linkClick.defaultPrevented, false, 'normal link navigation stays browser-owned');
    assert.equal(link.classList.contains('is-motion-pressed'), true);
    controls.effects(false);
    enabled.dispatchEvent(new controls.w.MouseEvent('click', {bubbles: true, detail: 0}));
    assert.equal(enabled.classList.contains('is-motion-pressed'), true, 'disabling hearts keeps useful press feedback');
    assert.equal(enabled.querySelector('.ripple-ink'), null);
    controls.preference(true);
    assert.equal(controls.w.document.querySelector('.is-motion-pressed'), null);
    assert.equal(controls.timers.size, 0);
    console.log('PASS keyboard/pointer controls share press feedback while busy/disabled controls and native navigation stay intact');
    controls.w.close();

    const safetyAttributes = ['data-logout', 'data-unmatch', 'data-block', 'data-report', 'data-revoke-others', 'data-verify-revoke', 'data-totp-disable'];
    const safety = await fixture({scene: false, body: `${safetyAttributes.map((attribute, i) => `<button class="btn" id="safety-${i}" ${attribute}>Safety action</button>`).join('')}<dialog class="connection-confirm" open><button class="btn" id="safety-cancel">Cancel</button><button class="btn" id="safety-confirm">Confirm</button></dialog>`});
    for (const control of safety.w.document.querySelectorAll('[id^="safety-"]')) {
        control.dispatchEvent(new safety.w.MouseEvent('pointerover', {bubbles: true}));
        const event = new safety.w.MouseEvent('click', {bubbles: true, cancelable: true, detail: 0});
        control.dispatchEvent(event);
        assert.equal(event.defaultPrevented, false);
        assert.equal(control.classList.contains('is-motion-pressed'), true, 'safety actions keep neutral press feedback');
        assert.equal(control.querySelector('.ripple-ink'), null);
    }
    assert.equal(safety.w.document.querySelector('.hover-heart, .pointer-heart, .motion-click-heart, .ripple-ink'), null);
    safety.preference(true);
    assert.equal(safety.timers.size, 0);
    safety.w.close();
    console.log('PASS account/privacy/safety actions and confirmations receive neutral feedback without decorative hearts');

    for (const path of ['/chat/1', '/call/1']) {
        const media = await fixture({path, scene: false, body: '<div id="surface"></div>'});
        const surface = media.w.document.getElementById('surface');
        surface.dispatchEvent(new media.w.MouseEvent('pointermove', {bubbles: true, clientX: 100, clientY: 100}));
        surface.dispatchEvent(new media.w.MouseEvent('click', {bubbles: true, detail: 1, button: 0, clientX: 100, clientY: 100}));
        media.w.document.querySelector('.btn').dispatchEvent(new media.w.MouseEvent('pointerover', {bubbles: true}));
        assert.equal(media.w.document.querySelector('.pointer-heart, .motion-click-heart, .hover-heart'), null);
        media.w.close();
    }
    console.log('PASS chat/call pages stay free of pointer, blank-click and hover heart clutter');

    const dormant = await fixture({scene: false, reduced: true, effects: false, body: '<div id="surface"></div>'});
    const dormantSurface = dormant.w.document.getElementById('surface');
    function dormantPointer() {
        dormant.advance();
        dormantSurface.dispatchEvent(new dormant.w.MouseEvent('pointermove', {bubbles: true, clientX: 100, clientY: 100}));
    }
    dormantPointer();
    dormant.effects(true); dormantPointer();
    assert.equal(dormant.w.document.querySelector('.pointer-heart'), null);
    dormant.osPreference(false); dormantPointer();
    assert.equal(dormant.w.document.querySelectorAll('.pointer-heart').length, 1, 'listeners must work after initially disabled preferences are lifted');
    const fineQuery = dormant.w.matchMedia('(hover: hover) and (pointer: fine)');
    fineQuery.matches = false; fineQuery.dispatchEvent(new dormant.w.Event('change'));
    assert.equal(dormant.w.document.querySelector('.pointer-heart'), null);
    dormantPointer();
    assert.equal(dormant.w.document.querySelector('.pointer-heart'), null);
    dormantSurface.dispatchEvent(new dormant.w.MouseEvent('click', {bubbles: true, detail: 1, button: 0, clientX: 100, clientY: 100}));
    assert.equal(dormant.w.document.querySelectorAll('.motion-click-heart').length, 3, 'touch blank taps use a smaller burst');
    dormant.w.close();
    console.log('PASS initially quiet preferences and changing pointer capabilities safely enable/disable effects');

    const expires = await fixture({scene: false, body: '<div id="surface"></div>'});
    const surface = expires.w.document.getElementById('surface');
    surface.dispatchEvent(new expires.w.MouseEvent('click', {bubbles: true, detail: 1, button: 0, clientX: 100, clientY: 100}));
    expires.w.document.querySelector('.btn').dispatchEvent(new expires.w.MouseEvent('click', {bubbles: true, detail: 0}));
    await new Promise(resolve => setTimeout(resolve, 1550));
    assert.equal(expires.w.document.querySelector('.motion-heart-layer, .motion-click-heart, .is-motion-pressed, .ripple-ink'), null);
    assert.equal(expires.timers.size, 0);
    assert.equal(expires.frames.size, 0);
    console.log('PASS completed effects remove their layer, classes and timers without idle work');
    expires.w.close();
}

main().catch(error => {console.error(error); process.exitCode = 1;});

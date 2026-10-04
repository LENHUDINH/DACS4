/* No database or browser session is used. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const tick = () => new Promise(resolve => setTimeout(resolve, 10));

(async () => {
    const dom = new JSDOM('<main><div data-page-error hidden></div><span data-unread-count></span><div data-notification-list></div></main>',
        {url: 'https://example.test/notifications', runScripts: 'outside-only'});
    const w = dom.window, pending = [];
    await new Promise(resolve => w.addEventListener('load', resolve));
    let notify, requests = 0, active = 0, maxActive = 0;
    w.App = {
        node(tag, text, classes) { const el = w.document.createElement(tag); if (text) el.textContent = text; if (classes) el.className = classes; return el; },
        clearProblem(el) { el.hidden = true; },
        renderProblem(el, error) { el.hidden = false; el.textContent = error.message; },
        subscribe(_, handler) { notify = handler; },
        connectRealtime: async () => { throw new Error('offline'); },
        api: () => { requests++; active++; maxActive = Math.max(active, maxActive);
            return new Promise((resolve, reject) => pending.push({
                resolve(value) { active--; resolve(value); }, reject(error) { active--; reject(error); }
            })); }
    };
    w.eval(fs.readFileSync('src/main/resources/static/js/notifications.js', 'utf8'));
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    try {
        assert.equal(typeof notify, 'function', 'Subscribe even when first connection fails');
        for (let i = 0; i < 30; i++) notify();
        assert.equal(requests, 1, 'Notification burst must not start concurrent list requests');
        pending.shift().resolve({items: [], unreadCount: 99}); await tick();
        assert.equal(requests, 2, 'One catch-up request for the whole burst');
        assert.equal(w.document.querySelector('[data-unread-count]').textContent, '', 'Do not render a stale response');
        pending.shift().resolve({items: [{id: 1, notificationType: 'NEW_MESSAGE', createdAt: new Date().toISOString(), readAt: 'read'}], unreadCount: 1}); await tick();
        const root = w.document.querySelector('[data-notification-list]');
        assert.equal(root.children.length, 1);
        notify(); pending.shift().reject(new Error('Temporary failure')); await tick();
        assert.equal(root.children.length, 1, 'Keep existing cards when refresh fails');
        assert.equal(root.getAttribute('aria-busy'), 'false');
        w.document.dispatchEvent(new w.Event('app:realtime-ready'));
        assert.equal(requests, 4, 'Refresh after recovering the connection');
        pending.shift().resolve({items: [], unreadCount: 0}); await tick();
        assert.equal(w.document.querySelector('[data-page-error]').hidden, true);
        assert.equal(maxActive, 1);
        console.log('PASS notifications: burst coalescing, stale response, initial failure, recovery, retained cards');
    } finally { dom.window.close(); }
})().catch(error => {console.error(error); process.exitCode = 1;});

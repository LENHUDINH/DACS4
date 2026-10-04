/* Authentication navigation checks with fake responses; no accounts are created. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
// Replace only the browser navigation boundary, which JSDOM cannot perform.
const source = fs.readFileSync('src/main/resources/static/js/auth.js', 'utf8')
    .replaceAll('window.location.assign(', 'window.__navigate(');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
async function page(kind, query = '', outcome = {ok: true}) {
    const dom = new JSDOM(`<div data-auth-error class="d-none"></div><form data-${kind}-form>
        <input name="email" value="fiction@example.test"><input id="password" name="password" value="fiction-password">
        <input name="passwordConfirmation" value="fiction-password">
        <div data-totp-field class="d-none"><input name="totp"></div>
        <button type="submit">Tiếp tục</button></form>`, {url: `https://example.test/${kind}${query}`, runScripts: 'outside-only'});
    const w = dom.window;
    await new Promise(resolve => w.addEventListener('load', resolve));
    const navigation = [], calls = [];
    w.__navigate = target => navigation.push(target);
    w.fetch = async (url, options) => {
        calls.push({url, options});
        return url.endsWith('/csrf') ? {ok: true, json: async () => ({token:'test-token'})}
            : {...outcome, json: async () => outcome.body || {}};
    };
    w.eval(source);
    w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
    const form = w.document.querySelector('form');
    return {dom, w, form, navigation, calls, async submit() {
        form.dispatchEvent(new w.Event('submit', {bubbles:true, cancelable:true}));
        await tick(); await tick();
    }};
}
(async () => {
    let p = await page('register');
    try {
        await p.submit();
        assert.deepEqual(p.navigation, ['/login?registered=1&next=/onboarding']);
        assert.equal(p.calls[1].options.headers['X-XSRF-TOKEN'], 'test-token');
        assert.equal(JSON.parse(p.calls[1].options.body).passwordConfirmation, 'fiction-password');
        console.log('PASS registration leads through login to onboarding with CSRF');
    } finally {p.dom.window.close();}

    p = await page('login', '?next=/onboarding');
    try {
        await p.submit(); assert.deepEqual(p.navigation, ['/onboarding']);
        console.log('PASS login accepts the onboarding destination');
    } finally {p.dom.window.close();}

    for (const next of ['https://evil.example/', '//evil.example/', '/admin', '/onboarding?next=evil']) {
        p = await page('login', `?next=${encodeURIComponent(next)}`);
        try {await p.submit(); assert.deepEqual(p.navigation, ['/home']);}
        finally {p.dom.window.close();}
    }
    console.log('PASS login rejects external and unexpected destinations');

    p = await page('login', '?next=/onboarding', {ok:false, body:{code:'TOTP_REQUIRED', detail:'Nhập mã xác thực.'}});
    try {
        await p.submit(); assert.deepEqual(p.navigation, []);
        assert(!p.w.document.querySelector('[data-totp-field]').classList.contains('d-none'));
        assert.equal(p.w.document.querySelector('[data-auth-error]').textContent, 'Nhập mã xác thực.');
        assert.equal(p.form.querySelector('button').disabled, false);
        console.log('PASS second-factor errors keep the form available and prevent navigation');
    } finally {p.dom.window.close();}
})().catch(error => {console.error(error); process.exitCode = 1;});

/* UI/motion regression checks using the repository's real templates and assets.
 * Isolated browser contexts, synthetic GET fixtures, no database, accounts or sockets.
 * PLAYWRIGHT_MODULE=/path/to/playwright-core node scripts/ui-motion-browser-test.cjs
 */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const staticRoot = path.join(root, 'src/main/resources/static');
const templates = path.join(root, 'src/main/resources/templates');
const output = path.join(root, 'target/ui-motion-20261004');
const origin = 'http://127.0.0.1:4198';
fs.mkdirSync(output, {recursive: true});
const results = [], errors = [], unexpectedRequests = [], failures = [];
let browser;
const layout = () => fs.readFileSync(path.join(templates, 'fragments/layout.html'), 'utf8');
function render(name) {
    let html = fs.readFileSync(path.join(templates, name + '.html'), 'utf8');
    const fragment = name === 'landing' || name === 'login' || name === 'register' ? 'publicHead' : 'appHead';
    const head = layout().match(new RegExp('<head th:fragment="' + fragment + '\\(title\\)">([\\s\\S]*?)</head>'))[1];
    const navigation = layout().match(/<div th:fragment="navigation">([\s\S]*)<\/div>\s*<\/body>/)[1];
    const scenery = fs.readFileSync(path.join(templates, 'fragments/scenery.html'), 'utf8')
        .match(/<div[^>]*th:fragment="scene"[^>]*>[\s\S]*?<\/body>/)?.[0]?.replace(/<\/body>$/, '').trim();
    html = html.replace(/<head[^>]*><\/head>/, '<head>' + head + '</head>')
        .replace(/<nav th:replace="[^"]*"><\/nav>/, navigation)
        .replace(/<div th:replace="~\{fragments\/scenery :: scene\}"><\/div>/g, scenery || '')
        .replace(/<div class="alert alert-success" th:if="\$\{param.registered\}"[\s\S]*?<\/div>/, '');
    return html;
}
const profile = {fullName: 'An · bản kiểm thử', birthday: '2000-06-15', gender: 'FEMALE', lookingFor: 'ANY', currentCity: 'Đà Nẵng', bio: 'Dữ liệu hư cấu, chỉ trong kiểm thử trình duyệt.', images: [], interests: [], readyForMatching: false};
function fixture(pathname) {
    if (pathname === '/api/auth/me') return {userId: 1, email: 'ui-fixture@example.test', role: 'USER'};
    if (pathname.startsWith('/api/notifications')) return {unreadCount: 0, content: [], items: [], hasNext: false};
    if (pathname === '/api/calls/active') return [];
    if (pathname === '/api/profile/me') return profile;
    if (pathname === '/api/profile/me/completion') return {percentage: 40, completed: 2, total: 5, readyForMatching: false, items: []};
    if (pathname === '/api/onboarding/me') return {completedSteps: [], completed: false, step: 'PHOTO', currentStep: 'PHOTO'};
    if (pathname === '/api/preferences/me') return {minAge: 18, maxAge: 99, genderFilter: 'ANY', notifyLikes: true, notifyMatches: true, notifyMessages: true, notifyCalls: true};
    if (pathname === '/api/account/security') return {emailVerified: true, twoFactorEnabled: false};
    if (pathname === '/api/security/audit') return {items: [], hasNext: false};
    if (pathname === '/api/discovery') return {items: [], content: [], hasNext: false};
    return [];
}
async function context(options = {}) {
    const ctx = await browser.newContext({viewport: {width: 1440, height: 1000}, ...options});
    await ctx.route('**/*', async route => {
        const request = route.request(), url = new URL(request.url());
        if (url.origin !== origin) { unexpectedRequests.push(request.url()); return route.abort(); }
        if (url.pathname.startsWith('/api/')) {
            if (request.method() !== 'GET') { unexpectedRequests.push(`${request.method()} ${url.pathname}`); return route.fulfill({status: 405, contentType: 'application/json', body: '{"detail":"Fixture only permits GET."}'}); }
            return route.fulfill({contentType: 'application/json', body: JSON.stringify(fixture(url.pathname)), headers: url.pathname === '/api/auth/csrf' ? {'Set-Cookie': 'XSRF-TOKEN=fixture; Path=/'} : {}});
        }
        if (url.pathname.includes('stomp.umd')) return route.fulfill({contentType: 'text/javascript', body: `window.StompJs = {Client: class {connected = false; activate() {this.connected = true; queueMicrotask(() => this.onConnect?.());} deactivate() {this.connected = false; return Promise.resolve();} subscribe() {return {unsubscribe() {}};} publish() {throw new Error('Fixture must not publish realtime data.');}}};`});
        if (/^\/(js|css|vendor|images)\//.test(url.pathname)) {
            const file = path.join(staticRoot, url.pathname);
            if (!file.startsWith(staticRoot + path.sep) || !fs.existsSync(file)) { unexpectedRequests.push(url.pathname); return route.fulfill({status: 404, body: ''}); }
            const types = {'.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png'};
            return route.fulfill({path: file, contentType: types[path.extname(file)] || 'application/octet-stream'});
        }
        const name = url.pathname === '/' ? 'landing' : url.pathname.slice(1);
        if (!['landing', 'login', 'register', 'home', 'settings'].includes(name)) { unexpectedRequests.push(url.pathname); return route.fulfill({status: 404, body: ''}); }
        return route.fulfill({contentType: 'text/html', body: render(name), headers: {'Cache-Control': 'no-cache'}});
    });
    return ctx;
}
async function page(ctx) {
    const p = await ctx.newPage();
    p.setDefaultTimeout(8000);
    p.on('pageerror', error => errors.push(error.message));
    return p;
}
async function step(name, work) {
    try { await work(); results.push(name); console.log('PASS', name); }
    catch (error) { failures.push({name, error: error.stack}); console.error('FAIL', name, error.message); }
}
async function capture(p, name) { await p.screenshot({path: path.join(output, name + '.png'), fullPage: true, animations: 'disabled'}); }
async function noOverflow(p) { assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow'); }
const feedback = '.pointer-heart,.hover-heart,.love-particle,.motion-click-heart,.ripple-ink';
async function clearParticles(p) { await p.waitForFunction(selector => !document.querySelector(selector), feedback); }
async function feedbackCount(p) { return p.locator(feedback).count(); }
async function mouseAt(p, locator) { const rect = await locator.boundingBox(); assert(rect, 'Missing target bounds'); await p.mouse.move(rect.x + rect.width * .6, rect.y + rect.height * .5); }

(async () => {
    browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    const ctx = await context({colorScheme: 'light'}), p = await page(ctx);
    await step('Desktop landing, Vietnamese fonts, keyboard focus and button feedback', async () => {
        await p.goto(origin + '/'); await p.locator('[data-landing-demo]').waitFor(); await noOverflow(p);
        await p.waitForFunction(() => document.fonts.status === 'loaded');
        assert.equal(await p.evaluate(() => document.fonts.check('16px Inter')), true);
        await p.keyboard.press('Tab'); assert.equal(await p.locator('.skip-link').evaluate(el => el === document.activeElement), true);
        await p.keyboard.press('Tab'); assert.equal(await p.locator('.public-brand').evaluate(el => el === document.activeElement), true);
        await mouseAt(p, p.locator('.landing-nav-actions .btn'));
        await capture(p, 'landing-desktop-light');
    });
    await step('Landing demo uses client-only matching and editable chat', async () => {
        await p.locator('[data-demo-like]').click(); await p.locator('[data-demo-chat]').waitFor({state: 'visible'});
        await p.locator('#demo-message').fill('Xin chào từ bản minh họa.');
        await p.locator('[data-demo-form] [type=submit]').click();
        await p.locator('[data-demo-messages]').getByText('Xin chào từ bản minh họa.', {exact: true}).waitFor();
        await capture(p, 'landing-demo-chat');
    });
    await step('Pointer trail, blank-space hearts and bounded cleanup', async () => {
        await p.goto(origin + '/'); await clearParticles(p);
        await p.mouse.move(8, 500); await p.waitForFunction(() => document.querySelector('.pointer-heart'));
        await p.mouse.click(8, 500); await p.waitForFunction(() => document.querySelector('.motion-click-heart'));
        assert(await p.locator('.motion-heart-layer').evaluate(el => getComputedStyle(el).pointerEvents === 'none' && el.getAttribute('aria-hidden') === 'true'));
        let peak = 0;
        for (let index = 0; index < 25; index++) {
            await p.mouse.move(8 + index % 2 * 24, 450 + index * 4); await p.mouse.click(8, 500);
            peak = Math.max(peak, await feedbackCount(p));
            assert(await p.locator('.pointer-heart').count() <= 8, 'Pointer trail exceeds its cap');
            assert(await feedbackCount(p) <= 24, 'Interaction feedback exceeds its cap');
        }
        assert(peak > 0, 'No interactive hearts observed');
        await capture(p, 'landing-blank-click-hearts'); await clearParticles(p);
    });
    await step('Mouse drag shows hearts without blocking the landing demo', async () => {
        await clearParticles(p);
        await p.mouse.move(12, 420); await p.mouse.down();
        await p.mouse.move(60, 480, {steps: 8});
        assert(await p.locator('.pointer-heart').count() > 0, 'Dragging should leave a heart trail');
        await p.mouse.up(); await clearParticles(p);
        await p.locator('.landing-hero-copy h1').click();
        assert(await p.locator('.motion-click-heart').count() > 0);
        await clearParticles(p);
        await p.locator('.landing-journey').scrollIntoViewIfNeeded();
        await p.waitForFunction(() => [...document.querySelectorAll('.landing-journey-card')].every(el => el.classList.contains('motion-revealed')));
        await capture(p, 'landing-journey-motion');
        await p.locator('.landing-faq details').first().locator('summary').click();
        assert(await p.locator('.landing-faq details').first().evaluate(el => el.open));
        await capture(p, 'landing-faq-motion');
    });
    await step('Typing stays quiet; text clicks show hearts; disabled controls stay quiet', async () => {
        await p.goto(origin + '/login');
        await mouseAt(p, p.locator('#email')); await clearParticles(p);
        await p.locator('#email').click(); await p.locator('#email').fill('no-hearts@example.test');
        assert.equal(await feedbackCount(p), 0, 'Typing spawned decorative feedback');
        await p.locator('.auth-form-inner h2').click();
        assert(await p.locator('.motion-click-heart').count() > 0, 'Text clicks should show hearts');
        await clearParticles(p);
        // The disabled probes are local test-only controls, outside the application forms.
        await p.evaluate(() => { const probe = document.createElement('button'); probe.id = 'qa-disabled'; probe.className = 'btn btn-rose'; probe.type = 'button'; probe.disabled = true; probe.textContent = 'Disabled test control'; document.querySelector('.auth-form-inner').append(probe); });
        await p.mouse.move(8, 500); await clearParticles(p); await mouseAt(p, p.locator('#qa-disabled'));
        const rect = await p.locator('#qa-disabled').boundingBox(); await p.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
        await capture(p, 'disabled-control-feedback');
        assert.equal(await p.locator('.hover-heart,.ripple-ink,.motion-click-heart').count(), 0, 'Disabled control received feedback');
    });
    await step('Dark theme and responsive public layouts from 320 to 1024 px', async () => {
        await p.locator('[data-theme-toggle]').first().click(); assert.equal(await p.locator('html').getAttribute('data-theme'), 'dark');
        await capture(p, 'landing-desktop-dark');
        await p.setViewportSize({width: 360, height: 800});
        for (const route of ['/', '/login', '/register']) { await p.goto(origin + route); await noOverflow(p); await capture(p, (route === '/' ? 'landing' : route.slice(1)) + '-mobile-dark'); }
        for (const width of [320, 768, 1024]) {
            await p.setViewportSize({width, height: 900}); await p.goto(origin + '/'); await noOverflow(p);
            await capture(p, 'landing-width-' + width);
        }
    });
    await step('Theme toggle syncs Bootstrap, keyboard state and saved preferences', async () => {
        const theme = await context({colorScheme: 'light', reducedMotion: 'reduce'}), q = await page(theme);
        try {
            await q.goto(origin + '/');
            assert.equal(await q.locator('html').getAttribute('data-bs-theme'), 'light');
            const toggle = q.locator('[data-theme-toggle]');
            await toggle.click();
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark');
            assert.equal(await q.locator('html').getAttribute('data-bs-theme'), 'dark');
            assert.equal(await toggle.getAttribute('aria-pressed'), 'true');
            assert.equal(await toggle.getAttribute('aria-label'), 'Chuyển sang giao diện sáng');
            assert.equal(await q.locator('meta[name="theme-color"]').getAttribute('content'), '#171316');
            await q.reload();
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark');
            await q.goto(origin + '/login');
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark');
            await q.locator('[data-theme-toggle]').focus(); await q.keyboard.press('Space');
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'light');
            assert.equal(await q.locator('html').getAttribute('data-bs-theme'), 'light');
            assert.equal(await q.locator('[data-theme-toggle]').getAttribute('aria-pressed'), 'false');
            assert.equal(await q.locator('[data-theme-toggle]').getAttribute('title'), 'Chuyển sang giao diện tối');
            assert.equal(await q.evaluate(() => localStorage.getItem('hg-theme')), 'light');
        } finally { await theme.close(); }
    });
    await step('Theme control stays visible outside the collapsed mobile menu', async () => {
        const mobile = await context({colorScheme: 'dark', reducedMotion: 'reduce', isMobile: true, hasTouch: true}), q = await page(mobile);
        try {
            for (const width of [360, 768, 1024, 1440]) {
                await q.setViewportSize({width, height: 900}); await q.goto(origin + '/settings'); await noOverflow(q);
                assert.equal(await q.locator('[data-theme-toggle]').count(), 1);
                const toggle = q.locator('[data-theme-toggle]');
                assert(await toggle.isVisible(), `Theme toggle hidden at ${width}px`);
                const rect = await toggle.boundingBox();
                assert(rect.width >= 44 && rect.height >= 44, 'Theme control is too small to tap');
                if (width < 992) {
                    assert(await q.locator('#mainNav').isHidden(), 'Mobile menu should start collapsed');
                    assert.equal(await q.locator('.navbar-toggler-icon').evaluate(el => getComputedStyle(el).filter), 'none');
                }
                const before = await q.locator('html').getAttribute('data-theme');
                await toggle.tap();
                assert.equal(await q.locator('html').getAttribute('data-theme'), before === 'dark' ? 'light' : 'dark');
                await noOverflow(q);
            }
            await q.setViewportSize({width: 360, height: 800}); await q.reload(); await capture(q, 'theme-toggle-mobile');
        } finally { await mobile.close(); }
    });
    await step('System theme follows the device until a choice is saved and syncs other tabs', async () => {
        const system = await context({colorScheme: 'dark', reducedMotion: 'reduce'}), q = await page(system);
        try {
            // Older stored "system" values must also follow the device preference.
            await system.addInitScript(() => { if (!localStorage.getItem('hg-theme')) localStorage.setItem('hg-theme', 'system'); });
            await q.goto(origin + '/settings');
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark');
            await q.getByRole('tab', {name: 'Giao diện', exact: true}).click();
            assert.equal(await q.locator('[data-theme-choice="system"]').getAttribute('aria-pressed'), 'true');
            await q.emulateMedia({colorScheme: 'light'});
            await q.waitForFunction(() => document.documentElement.dataset.theme === 'light');
            await q.locator('[data-theme-choice="dark"]').click();
            await q.emulateMedia({colorScheme: 'dark'}); await q.emulateMedia({colorScheme: 'light'});
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark', 'Saved choice must override the device');
            const other = await page(system); await other.goto(origin + '/login');
            await other.locator('[data-theme-toggle]').click();
            await q.waitForFunction(() => document.documentElement.dataset.theme === 'light');
            assert.equal(await q.locator('html').getAttribute('data-bs-theme'), 'light');
            assert.equal(await q.locator('[data-theme-choice="light"]').getAttribute('aria-pressed'), 'true');
            await q.locator('[data-theme-choice="system"]').click();
            await q.emulateMedia({colorScheme: 'dark'});
            await q.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
            assert.equal(await q.locator('html').getAttribute('data-bs-theme'), 'dark');
        } finally { await system.close(); }
    });
    await step('Native navigation and Back/Forward keep the form usable', async () => {
        await p.setViewportSize({width: 1440, height: 1000}); await p.goto(origin + '/login');
        await p.locator('#email').fill('back-forward@example.test');
        await p.getByRole('link', {name: 'Tạo tài khoản', exact: true}).click(); await p.waitForURL('**/register');
        await p.goBack(); await p.waitForURL('**/login'); assert(await p.locator('#email').isVisible());
        assert.equal(await p.locator('#email').inputValue(), 'back-forward@example.test', 'Back navigation lost the email draft');
        assert.equal(await p.locator('body').evaluate(el => getComputedStyle(el).overflow), 'visible');
        await p.goForward(); await p.waitForURL('**/register'); assert(await p.locator('#email').isVisible());
        await p.goBack(); await p.waitForURL('**/login'); await p.locator('#email').fill('editable@example.test');
        assert.equal(await p.locator('#email').inputValue(), 'editable@example.test');
    });
    await step('Reduced motion has no running decorative animations or heart feedback', async () => {
        await p.emulateMedia({reducedMotion: 'reduce'}); await p.goto(origin + '/');
        await mouseAt(p, p.locator('.landing-nav-actions .btn')); await p.mouse.click(12, 650);
        assert.equal(await feedbackCount(p), 0);
        assert.equal(await p.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0);
        await capture(p, 'landing-reduced-motion'); await p.emulateMedia({reducedMotion: 'no-preference'});
    });
    await step('Settings, preference controls and mobile navigation', async () => {
        await p.goto(origin + '/settings'); await p.getByRole('tab', {name: 'Giao diện', exact: true}).click();
        await p.locator('#reduceMotion').waitFor({state: 'visible'});
        await p.locator('#tab-account').waitFor({state: 'hidden'});
        assert(await p.locator('[data-page-error]').isHidden(), 'Settings fixture produced an unexpected error state');
        await p.locator('#reduceMotion').check(); assert.equal(await p.locator('html').getAttribute('data-motion'), 'reduced');
        assert.equal(await feedbackCount(p), 0);
        await p.locator('#reduceMotion').uncheck();
        await p.locator('#decorativeEffects').uncheck(); assert.equal(await p.locator('html').getAttribute('data-effects'), 'off');
        assert.equal(await feedbackCount(p), 0);
        await p.locator('#decorativeEffects').check();
        await p.locator('[data-motion-preview-trigger]').click(); await p.locator('.love-particles').waitFor();
        await clearParticles(p);
        await p.locator('[data-motion-preview-trigger]').focus(); await p.keyboard.press('Enter');
        assert.equal(await p.locator('[data-motion-preview-trigger]').evaluate(el => el.classList.contains('is-motion-pressed')), true, 'Keyboard activation lacks pressed feedback');
        await clearParticles(p);
        await p.evaluate(() => scrollTo(0, 0)); await capture(p, 'settings-appearance-desktop');
        await p.setViewportSize({width: 360, height: 800}); await noOverflow(p); await capture(p, 'settings-appearance-mobile');
        await p.setViewportSize({width: 1024, height: 900}); await noOverflow(p); await capture(p, 'settings-tablet-1024');
    });
    await step('Reduced touch feedback and scroll-to-top restores content focus', async () => {
        const touch = await context({viewport: {width: 360, height: 800}, isMobile: true, hasTouch: true}), q = await page(touch);
        await q.goto(origin + '/'); await q.touchscreen.tap(3, 500);
        assert.equal(await q.locator('.pointer-heart').count(), 0, 'Touch device has a cursor trail');
        assert(await q.locator('.motion-click-heart').count() <= 3, 'Touch burst exceeds its smaller cap');
        await q.evaluate(() => scrollTo(0, 1900)); await q.locator('[data-scroll-top]').waitFor({state: 'visible'});
        assert.notEqual(await q.locator('.reading-progress').evaluate(el => getComputedStyle(el).transform), 'matrix(0, 0, 0, 1, 0, 0)');
        await q.emulateMedia({reducedMotion: 'reduce'}); await q.locator('[data-scroll-top]').click();
        await q.waitForFunction(() => scrollY === 0); assert.equal(await q.locator('main').evaluate(el => el === document.activeElement), true);
        await q.locator('[data-scroll-top]').waitFor({state: 'hidden'}); await touch.close();
    });
    await step('Accidental duplicate theme scripts still toggle only once', async () => {
        const duplicate = await context({colorScheme: 'light'}), q = await page(duplicate);
        await duplicate.route(origin + '/', route => route.fulfill({contentType: 'text/html', body: render('landing')
            .replace('</head>', '<script src="/js/theme-boot.js?v=duplicate-probe"></script></head>')}));
        try {
            await q.goto(origin + '/');
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'light');
            await q.locator('[data-theme-toggle]').click();
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark');
            await q.locator('[data-theme-toggle]').click();
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'light');
        } finally { await duplicate.close(); }
    });
    await step('Theme click works before deferred scripts load and on newly mounted controls', async () => {
        const slow = await context({colorScheme: 'light'}), q = await page(slow);
        let release;
        const gate = new Promise(resolve => { release = resolve; });
        await slow.route('**/js/experience.js*', async route => { await gate; await route.fallback(); });
        try {
            await q.goto(origin + '/', {waitUntil: 'commit'});
            const toggle = q.locator('[data-theme-toggle]');
            await toggle.waitFor({state: 'visible'});
            assert.notEqual(await q.evaluate(() => document.readyState), 'complete');
            const rect = await toggle.boundingBox();
            await q.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark', 'Theme must respond before DOMContentLoaded');
            release(); await q.waitForLoadState('domcontentloaded');
            await toggle.locator('svg').click();
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'light', 'Mount must not add a second click handler');
            await q.evaluate(() => {
                const button = document.createElement('button'); button.id = 'qa-late-theme';
                button.type = 'button'; button.dataset.themeToggle = ''; button.textContent = 'Theme test';
                document.querySelector('.landing-hero-copy').append(button);
            });
            await q.locator('#qa-late-theme').click();
            assert.equal(await q.locator('html').getAttribute('data-theme'), 'dark');
            assert.equal(await q.evaluate(() => localStorage.getItem('hg-theme')), 'dark');
        } finally { release(); await slow.close(); }
    });
    await step('Appearance initializes before account APIs finish and remains interactive', async () => {
        const slow = await context();
        await slow.route('**/api/auth/me', async route => { await new Promise(resolve => setTimeout(resolve, 1200)); return route.fulfill({contentType: 'application/json', body: JSON.stringify(fixture('/api/auth/me'))}); });
        const q = await page(slow); await q.goto(origin + '/settings', {waitUntil: 'domcontentloaded'});
        await q.getByRole('tab', {name: 'Giao diện', exact: true}).click();
        await q.locator('[data-theme-choice="light"]').click(); assert.equal(await q.locator('html').getAttribute('data-theme'), 'light');
        assert.equal(await q.locator('[data-theme-choice="light"]').getAttribute('aria-pressed'), 'true');
        await q.locator('#decorativeEffects').uncheck(); assert.equal(await q.locator('html').getAttribute('data-effects'), 'off');
        assert.equal(await q.locator('[data-effects-toggle]').first().getAttribute('aria-pressed'), 'false'); await slow.close();
    });
    await step('Effects preference persists over navigation and controls are not duplicated', async () => {
        await p.goto(origin + '/'); await p.locator('[data-effects-toggle]').click();
        assert.equal(await p.locator('html').getAttribute('data-effects'), 'off');
        assert.equal(await p.locator('[data-effects-toggle]').getAttribute('aria-pressed'), 'false');
        await p.locator('.landing-login').click(); await p.waitForURL('**/login');
        assert.equal(await p.locator('html').getAttribute('data-effects'), 'off');
        assert.equal(await p.locator('[data-effects-toggle]').count(), 1);
        await p.mouse.move(8, 500); await p.mouse.click(8, 500); assert.equal(await feedbackCount(p), 0);
        await p.goBack(); await p.waitForURL(origin + '/');
        assert.equal(await p.locator('[data-effects-toggle]').count(), 1); assert.equal(await p.locator('[data-theme-toggle]').count(), 1);
        await p.locator('[data-effects-toggle]').click(); assert.equal(await p.locator('html').getAttribute('data-effects'), null);
    });
    await step('No JavaScript keeps public content and forms readable', async () => {
        const nojs = await context({javaScriptEnabled: false, viewport: {width: 360, height: 800}}), q = await page(nojs);
        await q.goto(origin + '/'); assert(await q.locator('#landing-title').isVisible()); await noOverflow(q); await capture(q, 'landing-no-javascript');
        await q.goto(origin + '/login'); assert(await q.locator('#email').isVisible()); await noOverflow(q); await nojs.close();
    });
    await step('Blocked browser storage does not break public controls', async () => {
        const blocked = await context(); await blocked.addInitScript(() => { Storage.prototype.getItem = () => {throw new Error('Storage unavailable');}; Storage.prototype.setItem = () => {throw new Error('Storage unavailable');}; Storage.prototype.removeItem = () => {throw new Error('Storage unavailable');}; });
        const q = await page(blocked); await q.goto(origin + '/'); await q.locator('[data-theme-toggle]').first().click(); await q.locator('[data-demo-like]').click(); await q.locator('[data-demo-chat]').waitFor({state: 'visible'}); await blocked.close();
    });
    assert.deepEqual(failures, [], 'Browser behavior failures');
    assert.deepEqual(errors, [], 'Uncaught JavaScript errors'); assert.deepEqual(unexpectedRequests, [], 'Unexpected requests');
    fs.writeFileSync(path.join(output, 'results.json'), JSON.stringify({results, errors, unexpectedRequests, fixture: true, databaseWrites: 0}, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; fs.writeFileSync(path.join(output, 'failure.json'), JSON.stringify({results, failures, errors, unexpectedRequests, error: error.stack}, null, 2)); }).finally(async () => {await browser?.close();});

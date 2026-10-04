/* Real rendered pages + demo login; never submits matching, chat or account mutations. */
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.THEME_TEST_URL || 'http://127.0.0.1:8090';
const routes = ['/home', '/discovery', '/random-match', '/matches', '/likes', '/notifications', '/profile', '/profile/edit', '/settings', '/onboarding'];
const results = [], errors = [];
let browser;
async function navigate(page, url) {
    for (let attempt = 0; ; attempt++) {
        try { return await page.goto(url); }
        catch (error) {
            if (attempt >= 2 || !/ERR_ADDRESS_UNREACHABLE|ERR_CONNECTION_RESET|ERR_CONNECTION_CLOSED/.test(error.message)) throw error;
        }
    }
}
(async () => {
    browser = await chromium.launch({headless: true, executablePath: process.env.CHROME_EXECUTABLE || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
    for (const width of [1440, 390]) {
        const context = await browser.newContext({viewport: {width, height: 900}, isMobile: width < 500, hasTouch: width < 500, colorScheme: 'light'});
        // Block feature mutations/real-time transports: this test checks rendered pages and theme only.
        await context.route('**/api/**', route => {
            const url = new URL(route.request().url());
            if (route.request().method() === 'GET' || ['/api/auth/login', '/api/auth/logout'].includes(url.pathname)) return route.continue();
            return route.fulfill({status: 204, body: ''});
        });
        await context.route('**/vendor/stompjs/**', route => route.fulfill({contentType:'text/javascript', body:'window.StompJs={Client:class{activate(){} deactivate(){return Promise.resolve();}}};'}));
        const page = await context.newPage();
        page.on('pageerror', error => errors.push({width, message: error.message}));
        await navigate(page, base + '/login');
        await page.locator('#email').fill(process.env.THEME_TEST_EMAIL || 'demo.nam05@example.test');
        await page.locator('#password').fill(process.env.THEME_TEST_PASSWORD || 'DemoMatch2026!');
        await page.locator('button[type=submit]').click();
        await page.waitForURL('**/home');
        for (const route of routes) {
            await navigate(page, base + route);
            assert.equal(new URL(page.url()).pathname, route, 'Expected authenticated page');
            const scripts = await page.evaluate(() => [...document.scripts].map(script => script.getAttribute('src') || ''));
            assert.equal(scripts.filter(src => src.includes('/js/theme-boot.js')).length, 1, route + ': duplicate theme script');
            assert.equal(scripts.filter(src => src.includes('/js/motion.js')).length, 1, route + ': duplicate motion script');
            const button = page.locator('[data-theme-toggle]');
            assert.equal(await button.count(), 1);
            const before = await page.locator('html').getAttribute('data-theme');
            const beforeBackground = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
            const next = before === 'dark' ? 'light' : 'dark';
            if (width < 500) await button.tap(); else await button.click();
            assert.equal(await page.locator('html').getAttribute('data-theme'), next, route + ': click should toggle once');
            assert.equal(await page.locator('html').getAttribute('data-bs-theme'), next);
            // The app animates palette changes; inspect the settled color, not its first frame.
            await page.waitForFunction(expected => getComputedStyle(document.body).backgroundColor === expected,
                next === 'dark' ? 'rgb(23, 19, 22)' : 'rgb(247, 244, 238)');
            const palette = await page.evaluate(() => ({body: getComputedStyle(document.body).backgroundColor,
                navbar: getComputedStyle(document.querySelector('.app-navbar')).backgroundColor}));
            assert.equal(palette.body, next === 'dark' ? 'rgb(23, 19, 22)' : 'rgb(247, 244, 238)');
            assert.notEqual(palette.body, beforeBackground);
            assert.equal(palette.navbar, next === 'dark' ? 'rgb(36, 31, 35)' : 'rgb(255, 254, 250)');
            if (width === 1440 && route === '/discovery') {
                await page.screenshot({path: 'target/authenticated-theme-discovery-' + next + '.png', clip: {x: 0, y: 0, width, height: 300}});
            }
            await page.reload();
            assert.equal(await page.locator('html').getAttribute('data-theme'), next, route + ': theme persists');
            await button.focus(); await page.keyboard.press('Space');
            assert.equal(await page.locator('html').getAttribute('data-theme'), before, route + ': keyboard toggles once');
            results.push({width, route}); console.log('PASS', width, route);
        }
        let release;
        const accountGate = new Promise(resolve => { release = resolve; });
        await context.route('**/api/auth/me', async route => { await accountGate; return route.continue(); });
        try {
            await navigate(page, base + '/settings');
            await page.getByRole('tab', {name: 'Giao diện', exact: true}).click();
            await page.locator('[data-theme-choice="dark"]').click();
            assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark', 'Dark setting must work while account API is pending');
            await page.locator('[data-theme-choice="light"]').click();
            assert.equal(await page.locator('html').getAttribute('data-theme'), 'light', 'Light setting must work while account API is pending');
            results.push({width, route: '/settings', accountApiHeld: true});
            console.log('PASS', width, '/settings with account API pending');
        } finally { release(); await context.unroute('**/api/auth/me'); }
        await page.evaluate(async () => {
            // Log out only this isolated demo session, with the app's standard CSRF handling.
            await App.api('/api/auth/logout', {method:'POST'});
        });
        await context.close();
    }
    assert.deepEqual(errors, []);
    fs.writeFileSync('target/authenticated-theme-results.json', JSON.stringify({base, results, errors, realServer: true, demoAccount: true, featureMutationsBlocked: true}, null, 2));
})().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(async () => { await browser?.close(); });

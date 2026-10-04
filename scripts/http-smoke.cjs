/* Read-only page/API checks using an existing demo account; never creates messages or matches. */
const assert = require('node:assert/strict');
const base = process.env.PUBLIC_TEST_URL;
const email = process.env.DEMO_EMAIL;
const password = process.env.DEMO_PASSWORD;
if (!base?.startsWith('https://') || !email?.endsWith('@example.test') || !password) {
    throw new Error('Set PUBLIC_TEST_URL (HTTPS), DEMO_EMAIL (@example.test), DEMO_PASSWORD.');
}
const cookies = new Map();
async function request(path, options = {}) {
    const headers = {...options.headers};
    if (cookies.size) headers.Cookie = [...cookies].map(([key, value]) => `${key}=${value}`).join('; ');
    if (options.method === 'POST') headers['X-XSRF-TOKEN'] = decodeURIComponent(cookies.get('XSRF-TOKEN') || '');
    const started = performance.now();
    const response = await fetch(base + path, {...options, headers, redirect: 'manual', signal: AbortSignal.timeout(15000)});
    for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(';')[0], equal = pair.indexOf('=');
        cookies.set(pair.slice(0, equal), pair.slice(equal + 1));
    }
    assert.equal(response.status, options.expectedStatus || 200, `${path}: HTTP ${response.status}`);
    if (options.expectedLocation) assert.equal(new URL(response.headers.get('location'), base).pathname, options.expectedLocation);
    const body = await response.text();
    if (options.checkPage) {
        assert.match(body, /<html lang="vi"/);
        assert.match(body, /\/css\/fonts\.css/);
        assert(!body.includes('Whitelabel Error Page'));
    }
    if (options.checkLanding) {
        assert.match(body, /Bản minh họa/);
        assert.match(body, /\/js\/landing\.js/);
        assert(!/src="[^\"]*(?:\/js\/(?:app|call|call-details)\.js|stomp)/.test(body), 'Landing must not load account/realtime/call modules');
    }
    console.log(`PASS ${options.method || 'GET'} ${path} (${Math.round(performance.now() - started)} ms)`);
    return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(body) : body;
}
(async () => {
    await request('/', {checkPage: true, checkLanding: true});
    for (const path of ['/home', '/onboarding', '/profile', '/chat/1']) {
        await request(path, {expectedStatus: 302, expectedLocation: '/login'});
    }
    for (const path of ['/api/profiles/me', '/api/onboarding/me', '/api/messages/1/search?q=hello']) {
        await request(path, {expectedStatus: 401});
    }
    await request('/api/auth/csrf');
    await request('/api/auth/login', {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'},
        body: new URLSearchParams({email, password})});
    try {
        // Authentication rotates CSRF protection; use the token for the new session.
        await request('/api/auth/csrf');
        await request('/', {expectedStatus: 302, expectedLocation: '/home'});
        for (const path of ['/home', '/onboarding', '/discovery', '/random-match', '/matches', '/likes', '/notifications', '/profile', '/profile/edit', '/settings']) {
            await request(path, {checkPage: true});
        }
        for (const path of ['/api/discovery?size=5', '/api/notifications?size=5', '/api/profiles/me', '/api/calls/active']) await request(path);
        const onboarding = await request('/api/onboarding/me');
        assert(onboarding.currentStep >= 1 && onboarding.currentStep <= 4);
        await request('/api/profile/questions');
        await request('/api/profile/me/questions');
        const matches = await request('/api/matches');
        if (matches.length) {
            await request(`/chat/${matches[0].id}`, {checkPage: true});
            await request(`/api/messages/${matches[0].id}/timeline?size=10`);
            await request(`/api/messages/${matches[0].id}/pinned`);
            const search = await request(`/api/messages/${matches[0].id}/search?q=Demo&page=0&size=12`);
            if (search.items.length) {
                const target = search.items[0].id;
                const context = await request(`/api/messages/${matches[0].id}/${target}/context`);
                assert.equal(context.targetId, target);
                assert(context.items.some(message => message.id === target));
            }
            await request(`/api/messages/${matches[0].id}/icebreakers`);
            await request(`/api/profiles/${matches[0].otherUserId}/questions`);
        } else console.log('SKIP chat: this demo account has no active match');
    } finally { await request('/api/auth/logout', {method: 'POST', expectedStatus: 204}); }
    await request('/', {checkPage: true, checkLanding: true});
})().catch(error => {console.error(error.message); process.exitCode = 1;});

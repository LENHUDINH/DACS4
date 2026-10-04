/* Isolated DOM regression checks. No network or database writes. */
const {JSDOM} = require(process.env.JSDOM_MODULE || 'jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = name => fs.readFileSync(`src/main/resources/static/js/${name}.js`, 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 10));
const catalog = ['PERFECT_WEEKEND', 'SMALL_JOY', 'FIRST_DATE', 'LEARN_TOGETHER'].map(questionKey => ({questionKey, label: questionKey}));
const stubApp = w => ({
    node: (tag, text, classes) => { const element = w.document.createElement(tag); if (text != null) element.textContent = text; if (classes) element.className = classes; return element; },
    clearProblem: target => { target.textContent = ''; target.classList.add('d-none'); },
    renderProblem: (target, error) => { target.textContent = error.message; target.classList.remove('d-none'); }
});
async function create(html) {
    const dom = new JSDOM(html, {url: 'https://example.test/onboarding', runScripts: 'outside-only'});
    await new Promise(resolve => dom.window.addEventListener('load', resolve));
    dom.window.App = stubApp(dom.window); dom.window.eval(read('profile-questions')); return dom;
}
async function main() {
    const dom = await create('<div data-question-editor="test"></div>'); const w = dom.window;
    const root = w.document.querySelector('[data-question-editor]');
    const editor = w.ProfileQuestions.editor(root, catalog);
    const add = root.querySelector('fieldset > button');
    add.click(); add.click(); add.click(); add.dispatchEvent(new w.Event('click'));
    assert.equal(root.querySelectorAll('textarea').length, 3); assert.equal(add.disabled, true);
    const selects = root.querySelectorAll('select'), areas = root.querySelectorAll('textarea');
    selects.forEach((select, i) => { select.value = catalog[i].questionKey; select.dispatchEvent(new w.Event('change')); areas[i].value = '  Xin chào  '; });
    assert.equal(editor.read()[0].answer, 'Xin chào');
    selects[1].value = selects[0].value; assert.throws(() => editor.read(), /một lần/);
    assert.equal(w.document.activeElement, selects[1]);
    selects[1].value = catalog[1].questionKey; areas[1].value = ''; assert.throws(() => editor.read(), /nhập câu trả lời/);
    assert.equal(w.document.activeElement, areas[1]);
    areas[1].value = 'a'.repeat(181); assert.throws(() => editor.read(), /180 ký tự/);
    areas[1].value = 'Xin\u0001chào'; assert.throws(() => editor.read(), /không hợp lệ/);
    assert.equal(areas[1].getAttribute('aria-invalid'), 'true');
    areas[1].value = 'Cà phê\nVà một cuốn sách'; areas[1].dispatchEvent(new w.Event('input'));
    assert.equal(areas[1].hasAttribute('aria-invalid'), false); assert.equal(areas[1].validationMessage, '');
    assert.match(editor.read()[1].answer, /cuốn sách/);
    console.log('PASS personality validation focuses the invalid field, rejects long/control text and clears after editing');
    editor.setDisabled(true); assert.equal(areas[1].matches(':disabled'), true);
    editor.setDisabled(false); assert.equal(areas[1].matches(':disabled'), false);
    assert.equal(add.disabled, true);
    console.log('PASS personality editor can lock a pending save without losing the three-question limit');
    root.querySelector('.personality-editor-row button').click(); assert.equal(add.disabled, false);
    console.log('PASS personality editor caps at three, validates duplicates/blank answers and supports deletion');
    w.ProfileQuestions.render(root, [{label: 'Một chút về mình', answer: '<img src=x onerror=alert(1)>'}]);
    assert.equal(root.querySelector('img'), null); assert.match(root.textContent, /<img/);
    console.log('PASS personality answers render untrusted content as text');
    let failed = true;
    w.App.api = async () => { if (failed) throw new Error('offline'); return []; };
    await w.ProfileQuestions.load(root, '/api/profile/me/questions'); assert.equal(root.querySelector('button').textContent, 'Thử lại');
    failed = false; root.querySelector('button').click(); await tick(); assert.match(root.textContent, /Chưa có/);
    console.log('PASS personality display recovers from temporary load failure'); dom.window.close();

    const edit = await create(fs.readFileSync('src/main/resources/templates/profile-edit.html', 'utf8'));
    let rejectQuestions, pendingQuestions = new Promise((_, reject) => { rejectQuestions = reject; });
    let questionWrites = 0, questionToasts = 0;
    edit.window.App.toast = () => { questionToasts++; };
    edit.window.App.api = async (url, options = {}) => {
        if (url === '/api/profile/questions') return catalog;
        if (url === '/api/profile/me/questions') {
            if (!options.body) return [{questionKey: catalog[0].questionKey, answer: 'Một cuốn sách hay.'}];
            questionWrites++; await pendingQuestions; return JSON.parse(options.body).answers;
        }
        if (url === '/api/interests') return [];
        if (url === '/api/profile/me') { const error = new Error('Chưa có hồ sơ'); error.status = 404; throw error; }
        throw new Error(`Unexpected edit API ${url}`);
    };
    edit.window.eval(read('profile-edit')); edit.window.document.dispatchEvent(new edit.window.Event('DOMContentLoaded')); await tick();
    const editDoc = edit.window.document, questionForm = editDoc.querySelector('[data-question-form]');
    const questionArea = questionForm.querySelector('textarea'), questionRemove = questionForm.querySelector('.personality-editor-row button');
    questionArea.value = 'Bản nháp giữ lại khi mạng lỗi.';
    const submitQuestions = () => questionForm.dispatchEvent(new edit.window.Event('submit', {cancelable: true}));
    submitQuestions(); submitQuestions(); await tick();
    assert.equal(questionWrites, 1); assert.equal(questionArea.matches(':disabled'), true);
    questionRemove.click(); assert.equal(questionForm.querySelectorAll('textarea').length, 1);
    assert.equal(questionToasts, 0);
    rejectQuestions(new Error('Mạng bị ngắt')); await tick(); pendingQuestions = Promise.resolve();
    assert.equal(questionArea.matches(':disabled'), false); assert.equal(questionArea.value, 'Bản nháp giữ lại khi mạng lỗi.');
    assert.match(questionForm.querySelector('[data-question-status]').textContent, /Mạng bị ngắt/);
    questionRemove.click(); assert.equal(questionForm.querySelectorAll('textarea').length, 0);
    submitQuestions(); await tick(); assert.equal(questionWrites, 2); assert.equal(questionToasts, 1);
    console.log('PASS profile question save blocks duplicate submit/deletion while pending, preserves draft after failure and allows retry');
    edit.window.close();

    let profile = null, state = {currentStep: 1, completed: false}, failProfile = false, profileGate = null, failProfileRead = false;
    const calls = [];
    const preferences = {minAge: 18, maxAge: 99, maxDistanceKm: null, cityFilter: null, genderFilter: 'ANY', onlyWithPhoto: false};
    let interests = Array.from({length: 12}, (_, i) => ({id: i + 1, name: `Sở thích ${i + 1}`}));
    let savedAnswers = [];
    async function api(url, options = {}) {
        calls.push({url, method: options.method || 'GET'});
        const body = typeof options.body === 'string' ? JSON.parse(options.body) : null;
        if (url === '/api/onboarding/me') { if (body) state = body; return {...state}; }
        if (url === '/api/profile/me') {
            if (body) {
                if (profileGate) await profileGate;
                if (failProfile) throw new Error('Không lưu được lúc này');
                profile = {...body, images: profile?.images || [], interests: interests.filter(i => body.interestIds.includes(i.id))}; return profile;
            }
            if (failProfileRead) throw new Error('Không tải được hồ sơ sau khi ảnh đã lưu');
            if (!profile) { const error = new Error('Chưa có hồ sơ'); error.status = 404; throw error; } return profile;
        }
        if (url === '/api/profile/images') {
            const image = {id: 23, url: '/api/media/example-photo', sortOrder: 0};
            profile = {...profile, images: [...profile.images, image]}; return image;
        }
        if (url === '/api/profile/images/23') { profile = {...profile, images: []}; return null; }
        if (url === '/api/interests') return interests;
        if (url === '/api/preferences/me') { if (body) Object.assign(preferences, body); return preferences; }
        if (url === '/api/profile/questions') return catalog;
        if (url === '/api/profile/me/questions') { if (body) savedAnswers = body.answers; return savedAnswers; }
        throw new Error(`Unexpected API ${url}`);
    }
    async function boot() {
        const d = await create(fs.readFileSync('src/main/resources/templates/onboarding.html', 'utf8'));
        d.window.App.api = api;
        d.window.__navigation = [];
        d.window.__navigate = target => d.window.__navigation.push(target);
        d.window.eval(read('onboarding').replaceAll('window.location.assign(', 'window.__navigate('));
        d.window.document.dispatchEvent(new d.window.Event('DOMContentLoaded')); await tick(); return d;
    }
    let d = await boot(); let doc = d.window.document;
    assert.equal(doc.querySelector('[data-onboarding-form]').hidden, false);
    assert.equal(state.currentStep, 1); assert.equal(state.completed, false);
    assert.ok(calls.some(c => c.url === '/api/onboarding/me' && c.method === 'PUT'));
    console.log('PASS onboarding creates resumable progress before the first profile exists');
    doc.getElementById('ob-name').value = 'Nguyễn An'; doc.getElementById('ob-birthday').value = '2000-01-01'; doc.getElementById('ob-city').value = 'Huế';
    const submit = () => { doc.querySelector('[data-onboarding-form]').dispatchEvent(new d.window.Event('submit', {cancelable: true})); };
    let releaseSave;
    profileGate = new Promise(resolve => { releaseSave = resolve; }); failProfile = true;
    const beforeSave = calls.filter(c => c.url === '/api/profile/me' && c.method === 'PUT').length;
    submit(); submit(); await tick();
    assert.equal(calls.filter(c => c.url === '/api/profile/me' && c.method === 'PUT').length, beforeSave + 1);
    assert.equal(doc.querySelector('[data-onboarding-next]').disabled, true);
    assert.equal(doc.getElementById('ob-name').disabled, true);
    assert.equal(doc.querySelector('[data-onboarding-form]').getAttribute('aria-busy'), 'true');
    profileGate = null; releaseSave(); await tick();
    console.log('PASS slow onboarding save locks input and ignores repeated submits until the request finishes');
    assert.equal(state.currentStep, 1); assert.equal(doc.getElementById('ob-name').value, 'Nguyễn An');
    assert.match(doc.querySelector('[data-onboarding-error]').textContent, /Không lưu/);
    assert.equal(doc.querySelector('[data-onboarding-next]').disabled, false);
    failProfile = false; failProfileRead = true;
    const photo = doc.getElementById('ob-photo');
    Object.defineProperty(photo, 'files', {configurable: true, value: [new d.window.File(['example-photo'], 'anh.png', {type: 'image/png'})]});
    const readsBeforePhoto = calls.filter(c => c.url === '/api/profile/me' && c.method === 'GET').length;
    doc.querySelector('[data-onboarding-upload]').click(); await tick();
    assert.equal(doc.querySelectorAll('[data-onboarding-images] img').length, 1);
    assert.equal(doc.querySelector('[data-onboarding-error]').textContent, '');
    Object.defineProperty(photo, 'files', {configurable: true, value: []});
    doc.querySelector('[data-onboarding-images] button').click(); await tick();
    assert.equal(doc.querySelectorAll('[data-onboarding-images] img').length, 0);
    assert.equal(calls.filter(c => c.url === '/api/profile/me' && c.method === 'GET').length, readsBeforePhoto);
    assert.match(doc.querySelector('[data-onboarding-status]').textContent, /Đã xóa ảnh/);
    failProfileRead = false;
    console.log('PASS successful photo upload/deletion updates the UI without a second read that could report a false failure');
    submit(); await tick(); assert.equal(state.currentStep, 2);
    assert.equal(doc.getElementById('ob-name').disabled, true); assert.equal(doc.getElementById('ob-bio').disabled, false);
    console.log('PASS failed onboarding save preserves input and retry advances only after success');
    doc.getElementById('ob-bio').value = 'Mình thích cà phê và những câu chuyện nhỏ.'; submit(); await tick();
    assert.equal(state.currentStep, 3); assert.match(profile.bio, /cà phê/);
    const checks = doc.querySelectorAll('[data-onboarding-interests] input');
    checks.forEach(check => { check.checked = true; check.dispatchEvent(new d.window.Event('change')); });
    assert.equal(doc.querySelectorAll('[data-onboarding-interests] input:checked').length, 10);
    submit(); await tick(); assert.equal(state.currentStep, 4); assert.equal(profile.interests.length, 10);
    console.log('PASS bio and interest steps save real API payloads with a ten-interest limit');
    doc.getElementById('ob-min-age').value = '40'; doc.getElementById('ob-max-age').value = '25'; submit(); await tick();
    assert.equal(state.completed, false); assert.match(doc.querySelector('[data-onboarding-error]').textContent, /Tuổi tối thiểu/);
    // Back navigation saves the current step, then a new document resumes it.
    doc.querySelector('[data-onboarding-back]').click(); await tick(); assert.equal(state.currentStep, 3);
    d.window.close(); d = await boot(); doc = d.window.document;
    assert.equal(doc.querySelector('[data-onboarding-step="3"]').hidden, false);
    assert.equal(doc.querySelectorAll('[data-onboarding-interests] input:checked').length, 10);
    assert.equal(doc.getElementById('ob-bio').value, profile.bio);
    console.log('PASS onboarding validates age range and resumes server-saved step/data after navigation');
    doc.querySelector('[data-onboarding-skip]').click(); await tick();
    doc.querySelector('[data-onboarding-skip]').click(); await tick();
    assert.equal(state.completed, true);
    assert.deepEqual(Array.from(d.window.__navigation), ['/discovery']);
    console.log('PASS optional steps can be skipped and completion leads to discovery');
    d.window.close();
    const before = calls.filter(c => c.url === '/api/onboarding/me' && c.method === 'PUT').length;
    d = await boot();
    assert.equal(state.completed, true);
    assert.equal(calls.filter(c => c.url === '/api/onboarding/me' && c.method === 'PUT').length, before);
    console.log('PASS opening a completed onboarding page does not reset saved completion');
    doc = d.window.document;
    doc.querySelector('[data-onboarding-back]').click(); await tick();
    assert.equal(state.currentStep, 3); assert.equal(state.completed, true);
    doc.querySelector('[data-onboarding-later]').click(); await tick();
    assert.equal(state.completed, true); assert.deepEqual(Array.from(d.window.__navigation), ['/home']);
    console.log('PASS navigating back or leaving an already-completed onboarding preserves completion');
    d.window.close();
    interests = []; d = await boot(); doc = d.window.document;
    assert.equal(doc.querySelector('[data-onboarding-step="3"]').hidden, false);
    assert.match(doc.querySelector('[data-onboarding-interests]').textContent, /Chưa có danh mục sở thích.*bỏ qua và bổ sung sau/);
    assert.equal(doc.querySelector('[data-onboarding-next]').disabled, false);
    assert.equal(doc.querySelector('[data-onboarding-skip]').disabled, false);
    const beforeEmptySave = calls.filter(c => c.url === '/api/profile/me' && c.method === 'PUT').length;
    doc.getElementById('ob-bio').value = 'Bản nháp vẫn giữ khi chưa có danh mục.';
    submit(); await tick(); assert.equal(state.currentStep, 4);
    assert.equal(profile.interests.length, 10);
    doc.querySelector('[data-onboarding-back]').click(); await tick();
    doc.querySelector('[data-onboarding-back]').click(); await tick();
    assert.equal(doc.getElementById('ob-bio').value, 'Bản nháp vẫn giữ khi chưa có danh mục.');
    doc.querySelector('[data-onboarding-skip]').click(); await tick();
    doc.querySelector('[data-onboarding-skip]').click(); await tick();
    assert.equal(state.currentStep, 4);
    assert.equal(calls.filter(c => c.url === '/api/profile/me' && c.method === 'PUT').length, beforeEmptySave);
    assert.equal(doc.querySelector('[data-onboarding-error]').textContent, '');
    console.log('PASS empty interest catalog explains how to continue and save/skip preserves draft and stored interests');
    d.window.close();
}
main().catch(error => { console.error(error); process.exitCode = 1; });

(function () {
    let step = 1, profile = null, questionEditor = null, busy = false, ready = false, completed = false;
    const el = id => document.getElementById(`ob-${id}`);
    const json = body => ({method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
    const errorBox = () => document.querySelector('[data-onboarding-error]');
    const status = text => { document.querySelector('[data-onboarding-status]').textContent = text; };
    function showStep(focus = true) {
        document.querySelectorAll('[data-onboarding-step]').forEach(panel => {
            panel.hidden = Number(panel.dataset.onboardingStep) !== step;
            panel.querySelectorAll('input,select,textarea').forEach(input => { input.disabled = panel.hidden; });
        });
        document.querySelectorAll('[data-step-indicator]').forEach(item => {
            const active = Number(item.dataset.stepIndicator) === step;
            if (active) item.setAttribute('aria-current', 'step'); else item.removeAttribute('aria-current');
            item.dataset.passed = Number(item.dataset.stepIndicator) < step;
        });
        document.querySelector('[data-onboarding-back]').hidden = step === 1;
        document.querySelector('[data-onboarding-skip]').hidden = step === 1;
        document.querySelector('[data-onboarding-next]').textContent = step === 4 ? 'Hoàn tất & khám phá →' : 'Lưu & tiếp tục →';
        if (focus) document.querySelector(`[data-onboarding-step="${step}"] h2`).focus({preventScroll: true});
    }
    function renderImages() {
        const root = document.querySelector('[data-onboarding-images]'); root.replaceChildren();
        (profile?.images || []).forEach(image => {
            const col = App.node('div', undefined, 'col-6 col-md-3');
            const img = App.node('img', undefined, 'onboarding-photo'); img.src = image.url; img.alt = 'Ảnh đã lưu';
            const remove = App.node('button', 'Xóa ảnh', 'btn btn-sm btn-outline-secondary w-100 mt-2'); remove.type = 'button';
            remove.addEventListener('click', () => run(async () => {
                await App.api(`/api/profile/images/${image.id}`, {method: 'DELETE'});
                profile = {...profile, images: profile.images.filter(item => item.id !== image.id)};
                renderImages(); status('Đã xóa ảnh.');
            }));
            col.append(img, remove); root.append(col);
        });
    }
    function profileBody(changes = {}) {
        const p = profile || {};
        return {fullName: p.fullName, birthday: p.birthday, gender: p.gender, lookingFor: p.lookingFor,
            heightCm: p.heightCm ?? null, weightKg: p.weightKg ?? null, hometown: p.hometown ?? null,
            currentCity: p.currentCity, latitude: p.latitude ?? null, longitude: p.longitude ?? null,
            locationSource: p.locationSource ?? null, bio: p.bio ?? null,
            interestIds: (p.interests || []).map(i => i.id), ...changes};
    }
    async function saveBasics() {
        const oldCity = profile?.currentCity;
        const body = profileBody({fullName: el('name').value.trim(), birthday: el('birthday').value,
            gender: el('gender').value, lookingFor: el('looking').value, currentCity: el('city').value.trim()});
        if (oldCity && oldCity !== body.currentCity) { body.latitude = null; body.longitude = null; body.locationSource = null; }
        profile = await App.api('/api/profile/me', json(body));
    }
    async function uploadPhoto() {
        const file = el('photo').files[0];
        if (!file) return;
        if (file.size > 10 * 1024 * 1024) throw new Error('Vui lòng chọn ảnh nhỏ hơn 10 MB.');
        const data = new FormData(); data.append('file', file);
        const image = await App.api('/api/profile/images', {method: 'POST', body: data});
        el('photo').value = '';
        profile = {...profile, images: [...(profile.images || []), image]}; renderImages();
    }
    async function saveStep() {
        if (step === 1) { await saveBasics(); await uploadPhoto(); }
        if (step === 2) {
            const answers = questionEditor.read();
            profile = await App.api('/api/profile/me', json(profileBody({bio: el('bio').value})));
            await App.api('/api/profile/me/questions', json({answers}));
        }
        if (step === 3) {
            // An empty catalog must not clear previously saved interests.
            if (!document.querySelector('[data-onboarding-interests] input')) return;
            const ids = [...document.querySelectorAll('[data-onboarding-interests] input:checked')].map(input => Number(input.value));
            if (ids.length > 10) throw new Error('Chỉ được chọn tối đa 10 sở thích.');
            profile = await App.api('/api/profile/me', json(profileBody({interestIds: ids})));
        }
        if (step === 4) {
            const minAge = Number(el('min-age').value), maxAge = Number(el('max-age').value);
            if (minAge > maxAge) throw new Error('Tuổi tối thiểu không được lớn hơn tuổi tối đa.');
            await App.api('/api/preferences/me', json({minAge, maxAge, maxDistanceKm: el('distance').value ? Number(el('distance').value) : null,
                cityFilter: el('city-filter').value.trim(), genderFilter: el('gender-filter').value, onlyWithPhoto: el('only-photo').checked}));
        }
    }
    async function persist(target, isCompleted = completed) {
        await App.api('/api/onboarding/me', json({currentStep: target, completed: isCompleted}));
        completed = isCompleted;
    }
    async function advance(save) {
        if (save) await saveStep();
        if (step === 4) { await persist(4, true); window.location.assign('/discovery'); return; }
        await persist(step + 1); step++; showStep(); status(save ? 'Đã lưu bước vừa hoàn thành.' : 'Đã bỏ qua. Bạn có thể bổ sung trong hồ sơ.');
    }
    async function run(action) {
        if (busy || !ready) return;
        busy = true; App.clearProblem(errorBox());
        const buttons = [...document.querySelectorAll('[data-onboarding-form] button, [data-onboarding-later]')];
        const previous = buttons.map(button => button.disabled); buttons.forEach(button => { button.disabled = true; });
        document.querySelectorAll('[data-onboarding-form] input, [data-onboarding-form] select, [data-onboarding-form] textarea').forEach(input => { input.disabled = true; });
        document.querySelector('[data-onboarding-form]').setAttribute('aria-busy', 'true'); status('Đang lưu…');
        let validationField;
        try { await action(); }
        catch (error) {
            validationField = error.validationField;
            App.renderProblem(errorBox(), error); status('Chưa lưu xong. Nội dung đang nhập vẫn được giữ; hãy thử lại.');
        }
        finally {
            busy = false; buttons.forEach((button, index) => { if (button.isConnected) button.disabled = previous[index]; });
            showStep(false);
            document.querySelector('[data-onboarding-form]').removeAttribute('aria-busy');
            validationField?.focus();
        }
    }
    async function load() {
        ready = false;
        const loading = document.querySelector('[data-onboarding-loading]'), retry = document.querySelector('[data-onboarding-retry]');
        loading.hidden = false; retry.classList.add('d-none'); retry.disabled = true; App.clearProblem(errorBox());
        try {
            const [saved, fetched, interests, preferences, catalog, answers] = await Promise.all([
                App.api('/api/onboarding/me'), App.api('/api/profile/me').catch(error => { if (error.status === 404) return null; throw error; }),
                App.api('/api/interests'), App.api('/api/preferences/me'), App.api('/api/profile/questions'), App.api('/api/profile/me/questions')
            ]);
            profile = fetched; step = profile ? saved.currentStep : 1; completed = saved.completed;
            // Persist a draft progress row before the first profile save so resume cannot infer it is complete.
            if (!saved.completed) await persist(step, false);
            el('name').value = profile?.fullName || ''; el('birthday').value = profile?.birthday || '';
            el('gender').value = profile?.gender || 'MALE'; el('looking').value = profile?.lookingFor || 'ANY';
            el('city').value = profile?.currentCity || ''; el('bio').value = profile?.bio || '';
            renderImages(); questionEditor = ProfileQuestions.editor(document.querySelector('[data-question-editor]'), catalog, answers);
            const root = document.querySelector('[data-onboarding-interests]'); root.replaceChildren();
            const updateCount = () => { document.querySelector('[data-interest-count]').textContent = `${root.querySelectorAll('input:checked').length}/10 sở thích`; };
            if (!interests.length) root.append(App.node('p', 'Chưa có danh mục sở thích. Bạn có thể bỏ qua và bổ sung sau.', 'col-12 text-secondary mb-0'));
            interests.forEach(interest => {
                const col = App.node('div', undefined, 'col');
                const label = App.node('label', undefined, 'onboarding-interest-label d-flex gap-2 align-items-center border rounded-3 p-3 h-100');
                const input = App.node('input'); input.type = 'checkbox'; input.value = interest.id; input.checked = !!profile?.interests.some(i => i.id === interest.id);
                input.addEventListener('change', () => {
                    if (root.querySelectorAll('input:checked').length > 10) { input.checked = false; status('Bạn đã chọn đủ 10 sở thích.'); }
                    updateCount();
                });
                label.append(input, App.node('span', interest.name)); col.append(label); root.append(col);
            }); updateCount();
            el('min-age').value = preferences.minAge; el('max-age').value = preferences.maxAge;
            el('distance').value = preferences.maxDistanceKm ?? ''; el('city-filter').value = preferences.cityFilter || '';
            el('gender-filter').value = preferences.genderFilter || 'ANY'; el('only-photo').checked = preferences.onlyWithPhoto;
            loading.hidden = true; document.querySelector('[data-onboarding-form]').hidden = false;
            document.querySelector('[data-onboarding-later]').disabled = false; ready = true; showStep(false); status('Tiến độ được lưu trong tài khoản của bạn.');
        } catch (error) {
            App.renderProblem(errorBox(), error); retry.classList.remove('d-none'); status('Không tải được tiến độ. Hãy thử lại.');
        } finally { retry.disabled = false; }
    }
    document.addEventListener('DOMContentLoaded', () => {
        document.querySelector('[data-onboarding-form]').addEventListener('submit', event => { event.preventDefault(); run(() => advance(true)); });
        document.querySelector('[data-onboarding-skip]').addEventListener('click', () => run(() => advance(false)));
        document.querySelector('[data-onboarding-back]').addEventListener('click', () => run(async () => { await persist(step - 1); step--; showStep(); status('Đã quay lại bước trước.'); }));
        document.querySelector('[data-onboarding-later]').addEventListener('click', () => run(async () => { await persist(step); window.location.assign('/home'); }));
        document.querySelector('[data-onboarding-upload]').addEventListener('click', () => {
            if (!document.querySelector('[data-onboarding-form]').reportValidity()) return;
            run(async () => { if (!el('photo').files[0]) throw new Error('Chọn một ảnh trước khi tải lên.'); await saveBasics(); await uploadPhoto(); status('Ảnh đã được lưu.'); });
        });
        document.querySelector('[data-onboarding-retry]').addEventListener('click', load); load();
    });
})();

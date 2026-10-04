let savedCoordinates = null;
let questionEditor = null;

async function loadProfileQuestions() {
    const save = document.querySelector('[data-save-questions]'), retry = document.querySelector('[data-retry-questions]');
    const status = document.querySelector('[data-question-status]');
    save.disabled = true; retry.disabled = true; status.textContent = 'Đang tải câu hỏi…';
    try {
        const [catalog, answers] = await Promise.all([App.api('/api/profile/questions'), App.api('/api/profile/me/questions')]);
        questionEditor = ProfileQuestions.editor(document.querySelector('[data-question-editor]'), catalog, answers);
        save.disabled = false; retry.classList.add('d-none'); status.textContent = '';
    } catch (error) { status.textContent = error.message; retry.classList.remove('d-none'); }
    finally { retry.disabled = false; }
}

function showEditMessage(selector, message) {
    const element = document.querySelector(selector);
    element.textContent = message;
    element.classList.remove('d-none');
}

async function loadInterests(selected = []) {
    const root = document.querySelector('[data-interest-options]');
    const interests = await App.api('/api/interests');
    interests.forEach((interest) => {
        const label = App.node('label', undefined, 'col');
        const box = App.node('div', undefined, 'form-check border rounded-3 p-2 ps-5');
        const input = document.createElement('input');
        input.className = 'form-check-input'; input.type = 'checkbox'; input.value = interest.id;
        input.checked = selected.includes(interest.id);
        const text = App.node('span', interest.name, 'form-check-label');
        box.append(input, text); label.append(box); root.append(label);
    });
}

function renderEditImages(profile) {
    const root = document.querySelector('[data-edit-images]');
    root.replaceChildren();
    (profile.images || []).forEach((image) => {
        const col = App.node('div', undefined, 'col-6 col-md-4 col-lg-3');
        const card = App.node('div', undefined, 'card app-card h-100 overflow-hidden');
        const img = App.node('img', undefined, 'profile-photo'); img.src = image.url; img.alt = 'Ảnh hồ sơ'; card.append(img);
        const actions = App.node('div', undefined, 'card-body d-grid gap-2');
        const setAvatar = App.node('button', image.sortOrder === 0 ? 'Ảnh đại diện' : 'Đặt làm đại diện', 'btn btn-sm btn-outline-danger');
        setAvatar.type = 'button'; setAvatar.disabled = image.sortOrder === 0;
        setAvatar.addEventListener('click', async () => {
            try { await App.api(`/api/profile/images/${image.id}/avatar`, {method: 'POST'}); await reloadProfile(); }
            catch (error) { showEditMessage('[data-page-error]', error.message); }
        });
        const remove = App.node('button', 'Xóa ảnh', 'btn btn-sm btn-outline-secondary'); remove.type = 'button';
        remove.addEventListener('click', async () => {
            try { await App.api(`/api/profile/images/${image.id}`, {method: 'DELETE'}); await reloadProfile(); }
            catch (error) { showEditMessage('[data-page-error]', error.message); }
        });
        actions.append(setAvatar, remove); card.append(actions); col.append(card); root.append(col);
    });
}

async function reloadProfile() {
    try {
        const profile = await App.api('/api/profile/me');
        renderEditImages(profile);
    } catch (_) { /* A new profile has no image collection yet. */ }
}

document.addEventListener('DOMContentLoaded', async () => {
    document.querySelector('[data-retry-questions]').addEventListener('click', loadProfileQuestions);
    document.querySelector('[data-question-form]').addEventListener('submit', async event => {
        event.preventDefault();
        const button = document.querySelector('[data-save-questions]');
        if (!questionEditor || button.disabled) return;
        button.disabled = true;
        const status = document.querySelector('[data-question-status]'); status.textContent = 'Đang lưu…';
        try {
            const answers = questionEditor.read();
            questionEditor.setDisabled(true);
            await App.api('/api/profile/me/questions', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({answers})});
            status.textContent = 'Đã lưu câu trả lời cá tính.';
            App.toast('Đã lưu câu trả lời.', 'success');
        } catch (error) { status.textContent = error.message; }
        finally { questionEditor.setDisabled(false); button.disabled = false; }
    });
    loadProfileQuestions();
    try {
        let profile = null;
        try { profile = await App.api('/api/profile/me'); } catch (error) { if (error.status !== 404) throw error; }
        if (profile) {
            for (const key of ['fullName', 'birthday', 'gender', 'lookingFor', 'heightCm', 'weightKg', 'hometown', 'currentCity', 'bio']) {
                const input = document.getElementById(key); input.value = profile[key] ?? '';
            }
            if (profile.latitude != null && profile.longitude != null) {
                savedCoordinates = {latitude: profile.latitude, longitude: profile.longitude, locationSource: profile.locationSource};
                document.querySelector('[data-location-status]').textContent = 'Đã lưu vị trí gần đúng.';
            }
            await loadInterests(profile.interests.map((interest) => interest.id));
            renderEditImages(profile);
        } else {
            await loadInterests();
        }

        document.getElementById('currentCity').addEventListener('change', () => {
            if (savedCoordinates) {
                savedCoordinates = null;
                document.querySelector('[data-location-status]').textContent = 'Thành phố đã đổi. Chọn lại tọa độ nếu muốn dùng khoảng cách.';
            }
        });
    } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }

    document.querySelector('[data-use-location]').addEventListener('click', () => {
        const status = document.querySelector('[data-location-status]');
        if (!navigator.geolocation) { status.textContent = 'Trình duyệt không hỗ trợ vị trí.'; return; }
        status.textContent = 'Đang xin quyền vị trí…';
        navigator.geolocation.getCurrentPosition((position) => {
            savedCoordinates = {latitude: position.coords.latitude, longitude: position.coords.longitude, locationSource: 'GEOLOCATION'};
            status.textContent = 'Đã chọn vị trí gần đúng. Lưu hồ sơ để cập nhật.';
        }, (error) => { status.textContent = error.code === 1 ? 'Bạn chưa cấp quyền vị trí.' : 'Không lấy được vị trí lúc này.'; },
        {enableHighAccuracy: false, timeout: 10000, maximumAge: 300000});
    });
    document.querySelector('[data-clear-location]').addEventListener('click', () => {
        savedCoordinates = null;
        document.querySelector('[data-location-status]').textContent = 'Tọa độ đã được xóa khỏi bản lưu tiếp theo.';
    });

    document.querySelector('[data-profile-form]').addEventListener('submit', async (event) => {
        event.preventDefault();
        const saveButton = event.currentTarget.querySelector('[type=submit]'); saveButton.disabled = true;
        App.clearProblem(document.querySelector('[data-page-error]')); App.clearProblem(document.querySelector('[data-page-success]'));
        const selected = [...document.querySelectorAll('[data-interest-options] input:checked')].map((input) => Number(input.value));
        const body = {
            fullName: document.getElementById('fullName').value,
            birthday: document.getElementById('birthday').value,
            gender: document.getElementById('gender').value,
            lookingFor: document.getElementById('lookingFor').value,
            heightCm: document.getElementById('heightCm').value ? Number(document.getElementById('heightCm').value) : null,
            weightKg: document.getElementById('weightKg').value ? Number(document.getElementById('weightKg').value) : null,
            hometown: document.getElementById('hometown').value,
            currentCity: document.getElementById('currentCity').value,
            latitude: savedCoordinates?.latitude ?? null,
            longitude: savedCoordinates?.longitude ?? null,
            locationSource: savedCoordinates?.locationSource ?? null,
            bio: document.getElementById('bio').value,
            interestIds: selected
        };
        try {
            await App.api('/api/profile/me', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
            showEditMessage('[data-page-success]', 'Hồ sơ đã được lưu. Thêm ảnh bên dưới để bắt đầu tìm người phù hợp.');
        } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
        finally { saveButton.disabled = false; }
    });

    document.querySelector('[data-upload-image]').addEventListener('submit', async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const button = form.querySelector('button'); button.disabled = true;
        App.clearProblem(document.querySelector('[data-page-error]'));
        try {
            const file = form.querySelector('[type=file]').files[0];
            if (file && file.size > 10 * 1024 * 1024) throw new Error('Vui lòng chọn ảnh nhỏ hơn 10 MB.');
            await App.api('/api/profile/images', {method: 'POST', body: new FormData(form)});
            form.reset(); await reloadProfile(); showEditMessage('[data-page-success]', 'Đã tải ảnh lên. Hồ sơ đã sẵn sàng để khám phá.');
        } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
        finally { button.disabled = false; }
    });
});

(function () {
    const deck = document.querySelector('[data-swipe-deck]');
    if (!deck) return;
    const actions = document.querySelector('[data-swipe-actions]');
    const reloadButton = document.querySelector('[data-swipe-reload]');
    const counter = document.querySelector('[data-discovery-count]');
    const undoButton = document.querySelector('[data-swipe-undo]');

    let page = -1;
    let hasNext = true;
    let queue = [];
    let current = null;
    let busy = false;
    let generation = 0;
    let activeParams = new URLSearchParams();
    let swiping = false;
    let initializing = true;
    const passedHistory = [];
    const enqueued = new Set();
    let cardsSeen = 0;

    function buildParams(targetPage) {
        const params = new URLSearchParams({page: String(targetPage), size: '12'});
        const values = {
            gender: document.getElementById('genderFilter').value,
            minAge: document.getElementById('minAgeFilter').value,
            maxAge: document.getElementById('maxAgeFilter').value,
            maxDistanceKm: document.getElementById('distanceFilter').value,
            city: document.getElementById('cityFilter').value.trim(),
            activeWithinHours: document.getElementById('activityFilter').value
        };
        Object.entries(values).forEach(([key, value]) => { if (value !== '') params.set(key, value); });
        document.querySelectorAll('[data-interest-filters] input:checked').forEach((input) => params.append('interestIds', input.value));
        return params;
    }

    function updateControls() {
        undoButton.disabled = busy || passedHistory.length === 0;
        reloadButton.disabled = busy;
        actions.querySelectorAll('button').forEach((button) => { button.disabled = busy; });
        document.querySelector('[data-discovery-filters] [type=submit]').disabled = swiping || initializing;
    }

    async function fetchPage(targetPage, requestGeneration) {
        const params = new URLSearchParams(activeParams);
        params.set('page', String(targetPage));
        const result = await App.api(`/api/discovery?${params}`);
        if (requestGeneration !== generation) return;
        page = result.page;
        hasNext = result.hasNext;
        const usable = (result.items || []).filter((item) => !item.likedByMe && !enqueued.has(item.profile.userId));
        usable.forEach((item) => enqueued.add(item.profile.userId));
        queue.push(...usable);
    }

    async function nextItem(requestGeneration) {
        // A page may contain only already-liked profiles; continue until a usable page or the end.
        while (queue.length === 0 && hasNext && requestGeneration === generation) {
            await fetchPage(page + 1, requestGeneration);
        }
        return requestGeneration === generation ? (queue.shift() || null) : null;
    }

    function showMessage(title, description, href, label) {
        deck.setAttribute('aria-busy', 'false');
        actions.hidden = true;
        reloadButton.classList.remove('d-none');
        const box = App.node('div', undefined, 'empty-state');
        box.append(App.node('h2', title), App.node('p', description, 'mb-3'));
        if (href) { const link = App.node('a', label, 'btn btn-rose'); link.href = href; box.append(link); }
        deck.replaceChildren(box);
        counter.textContent = 'Đã xem hết danh sách';
    }

    function updateCounter() {
        counter.textContent = current ? `Hồ sơ ${cardsSeen} · còn ${queue.length + (hasNext ? '+' : 0)}` : 'Đang tìm hồ sơ…';
    }

    async function showCurrent(requestGeneration = generation) {
        if (!current) {
            const item = await nextItem(requestGeneration);
            if (requestGeneration !== generation) return;
            if (!item) { showMessage('Bạn đã xem hết danh sách.', 'Thử đổi bộ lọc hoặc quay lại sau để gặp thêm người mới.', '/settings', 'Điều chỉnh tùy chọn'); return; }
            current = item; cardsSeen += 1;
        }
        deck.setAttribute('aria-busy', 'false');
        actions.hidden = false;
        reloadButton.classList.toggle('d-none', queue.length > 0 || hasNext);
        const card = makeCard(current);
        deck.replaceChildren(card);
        window.HGMotion?.reveal(card, 0, 240);
        bindDrag(card, current);
        updateCounter();

    }

    function makeCard(item) {
        const profile = item.profile;
        const card = App.node('article', undefined, 'swipe-card');
        card.dataset.userId = String(profile.userId);

        const likeStamp = App.node('span', 'Thích', 'swipe-stamp like');
        const passStamp = App.node('span', 'Bỏ qua', 'swipe-stamp pass');
        card.append(likeStamp, passStamp);

        const carouselWrap = App.node('div', undefined, 'swipe-carousel');
        const carousel = App.photoCarousel(profile.images || [], {alt: `Ảnh của ${profile.fullName}`});
        carousel.classList.add('fill');
        carouselWrap.append(carousel);
        card.append(carouselWrap);

        const body = App.node('div', undefined, 'swipe-body');
        const nameRow = App.node('h2', undefined, 'h4 mb-1 d-flex align-items-center gap-1');
        nameRow.append(App.node('span', `${profile.fullName}, ${profile.age}`));
        if (profile.verified) {
            const badge = App.node('span', '✓', 'verified-badge');
            badge.title = 'Hồ sơ đã xác thực';
            badge.setAttribute('aria-label', 'Hồ sơ đã xác thực');
            nameRow.append(badge);
        }
        body.append(nameRow);
        const details = [profile.currentCity,
            profile.heightCm ? `${profile.heightCm} cm` : null,
            profile.weightKg ? `${profile.weightKg} kg` : null,
            profile.distanceKm == null ? null : `Khoảng ${profile.distanceKm} km`].filter(Boolean).join(' · ');
        body.append(App.node('p', details || profile.gender, 'small text-secondary mb-2'));
        body.append(App.node('p', profile.bio || 'Chưa có giới thiệu.', 'small text-secondary profile-bio mb-2'));
        const pills = App.node('div', undefined, 'mb-2');
        (profile.interests || []).slice(0, 4).forEach((interest) => pills.append(App.node('span', interest.name, 'interest-pill')));
        body.append(pills);
        const view = App.node('a', 'Xem hồ sơ đầy đủ', 'small'); view.href = `/profiles/${profile.userId}`;
        body.append(view);
        card.append(body);

        card.dataset.stamps = 'ready';
        card.setStamps = (value) => {
            likeStamp.style.opacity = value > 0 ? Math.min(1, value) : 0;
            passStamp.style.opacity = value < 0 ? Math.min(1, -value) : 0;
        };
        card.setStamps(0);
        return card;
    }

    function bindDrag(card, item) {
        let startX = null, startY = null, moved = false;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        card.addEventListener('pointerdown', (event) => {
            if (event.target.closest('a, button')) return;
            startX = event.clientX; startY = event.clientY; moved = false;
            card.style.transition = 'none';
            card.setPointerCapture?.(event.pointerId);
        });
        card.addEventListener('pointermove', (event) => {
            if (startX == null) return;
            const dx = event.clientX - startX;
            const dy = event.clientY - startY;
            if (Math.abs(dx) > 6) moved = true;
            card.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 22}deg)`;
            card.setStamps(dx / 110);
        });
        const release = (event) => {
            if (startX == null) return;
            const dx = event.clientX - startX;
            startX = null;
            card.style.transition = reduce ? '' : 'transform .3s ease, opacity .3s ease';
            if (dx > 110) return commit('like', card, item);
            if (dx < -110) return commit('pass', card, item);
            card.style.transform = '';
            card.setStamps(0);
        };
        card.addEventListener('pointerup', release);
        card.addEventListener('pointercancel', (event) => { startX = null; card.style.transform = ''; card.setStamps(0); });
        card.addEventListener('click', (event) => { if (moved) event.preventDefault(); });
    }

    async function commit(action, card, item) {
        if (busy || item !== current) return;
        busy = true; swiping = true; updateControls();
        const requestGeneration = generation;
        card.style.transition = 'transform .35s ease, opacity .35s ease';
        card.style.transform = `translate(${action === 'like' ? 140 : -140}%, 40px) rotate(${action === 'like' ? 24 : -24}deg)`;
        card.style.opacity = '0';
        let committed = false;
        try {
            let response = null;
            if (action === 'like') response = await App.api(`/api/likes/${item.profile.userId}`, {method: 'POST'});
            if (requestGeneration !== generation) return;
            committed = true;
            if (action === 'pass') {
                passedHistory.push({item, index: cardsSeen});
                if (passedHistory.length > 50) passedHistory.shift();
            } else passedHistory.length = 0;
            current = null;
            if (response?.state === 'MATCHED') {
                App.heartBurst(22);
                App.toast('Bạn vừa có một kết nối mới! Mở chat để bắt đầu.', 'success');
                showMatch(response, item);
            } else {
                if (action === 'like') App.toast(`Đã gửi lượt thích tới ${item.profile.fullName}.`, 'success');
                await showCurrent(requestGeneration);
            }
        } catch (error) {
            if (requestGeneration !== generation) return;
            App.renderProblem(document.querySelector('[data-page-error]'), error);
            if (!committed) {
                current = item; // The failed request never inserts a second copy in the queue.
                await showCurrent(requestGeneration);
            } else showMessage('Chưa tải được hồ sơ tiếp theo.', 'Bạn có thể tải lại danh sách hoặc hoàn tác lượt bỏ qua.', null, null);
        } finally {
            if (requestGeneration === generation) { busy = false; swiping = false; updateControls(); }
        }
    }

    async function undoPass() {
        if (busy || !passedHistory.length) return;
        busy = true; updateControls();
        const previous = passedHistory.pop();
        if (current) queue.unshift(current);
        current = previous.item;
        cardsSeen = previous.index;
        App.clearProblem(document.querySelector('[data-page-error]'));
        try { await showCurrent(); App.toast('Đã khôi phục hồ sơ vừa bỏ qua.', 'success'); }
        finally { busy = false; updateControls(); }
    }

    function showMatch(response, item) {
        deck.setAttribute('aria-busy', 'false');
        actions.hidden = true;
        reloadButton.classList.remove('d-none');
        const box = App.node('div', undefined, 'empty-state');
        const keepsake = App.node('div', undefined, 'love-keepsake');
        keepsake.setAttribute('aria-hidden', 'true');
        keepsake.append(App.node('span', '♥', 'love-keepsake-heart'));
        box.append(keepsake);
        box.append(App.node('h2', `Bạn và ${item.profile.fullName} đã ghép đôi!`, 'mb-2'));
        box.append(App.node('p', 'Hai bạn cùng thích nhau. Bắt đầu cuộc trò chuyện ngay nhé.', 'mb-3'));
        const chat = App.node('a', 'Mở cuộc trò chuyện', 'btn btn-rose'); chat.href = `/chat/${response.matchId}`;
        const keep = App.node('button', 'Tiếp tục khám phá', 'btn btn-outline-secondary ms-2'); keep.type = 'button';
        keep.addEventListener('click', async () => {
            if (busy) return; busy = true; updateControls();
            try { await showCurrent(); } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
            finally { busy = false; updateControls(); }
        });
        box.append(chat, keep);
        deck.replaceChildren(box);
        counter.textContent = 'Đã ghép đôi';
        current = null;
    }

    async function swipe(action) {
        const card = deck.querySelector('.swipe-card');
        if (!card || !current || busy) return;
        card.setStamps?.(action === 'like' ? 1 : -1);
        await commit(action, card, current);
    }

    document.addEventListener('DOMContentLoaded', async () => {
        updateControls();
        document.querySelector('[data-toggle-filters]').addEventListener('click', (event) => {
            const expanded = document.getElementById('discoveryFilters').classList.toggle('is-open');
            event.currentTarget.setAttribute('aria-expanded', expanded);
        });
        document.querySelector('[data-discovery-filters]').addEventListener('submit', (event) => {
            event.preventDefault();
            if (swiping || initializing) return;
            const min = Number(document.getElementById('minAgeFilter').value);
            const max = Number(document.getElementById('maxAgeFilter').value);
            if (min && max && min > max) { App.renderProblem(document.querySelector('[data-page-error]'), new Error('Tuổi tối thiểu không được lớn hơn tuổi tối đa.')); return; }
            resetDeck();
        });
        document.querySelector('[data-swipe-like]').addEventListener('click', () => swipe('like'));
        document.querySelector('[data-swipe-pass]').addEventListener('click', () => swipe('pass'));
        reloadButton.addEventListener('click', () => resetDeck());
        undoButton.addEventListener('click', undoPass);
        document.addEventListener('keydown', (event) => {
            if (event.target.closest('input, select, textarea, button, a, [contenteditable]')) return;
            if (event.key === 'ArrowRight') swipe('like');
            if (event.key === 'ArrowLeft') swipe('pass');
        });

        try {
            const preferences = await App.api('/api/preferences/me');
            document.getElementById('minAgeFilter').value = preferences.minAge;
            document.getElementById('maxAgeFilter').value = preferences.maxAge;
            document.getElementById('distanceFilter').value = preferences.maxDistanceKm ?? '';
            document.getElementById('cityFilter').value = preferences.cityFilter || '';
        } catch (_) { /* Use service defaults if preferences cannot be loaded. */ }

        await loadInterests();
        initializing = false;
        await resetDeck();
    });

    async function loadInterests() {
        const root = document.querySelector('[data-interest-filters]');
        try {
            const interests = await App.api('/api/interests');
            root.replaceChildren();
            if (!interests.length) root.append(App.node('span', 'Chưa có danh mục sở thích.', 'small text-secondary'));
            interests.forEach((interest) => {
                const label = App.node('label', undefined, 'form-check');
                const input = App.node('input', undefined, 'form-check-input');
                input.type = 'checkbox'; input.value = interest.id;
                input.addEventListener('change', () => {
                    if (root.querySelectorAll('input:checked').length > 10) {
                        input.checked = false;
                        App.renderProblem(document.querySelector('[data-page-error]'), new Error('Chọn tối đa 10 sở thích.'));
                    }
                });
                label.append(input, App.node('span', interest.name, 'form-check-label')); root.append(label);
            });
        } catch (_) {
            root.replaceChildren(App.node('span', 'Không tải được sở thích.', 'small text-secondary'));
            const retry = App.node('button', 'Thử lại', 'btn btn-sm btn-outline-secondary'); retry.type = 'button';
            retry.addEventListener('click', loadInterests); root.append(retry);
        }
    }

    function showLoading() {
        deck.setAttribute('aria-busy', 'true'); actions.hidden = true;
        const card = App.node('div', undefined, 'card app-card p-3');
        const photo = App.node('div', undefined, 'skeleton mb-3'); photo.style.height = 'min(56vh, 34rem)';
        const line = App.node('div', undefined, 'skeleton'); line.style.height = '1.5rem';
        card.append(photo, line); deck.replaceChildren(card); counter.textContent = 'Đang tìm hồ sơ…';
    }

    async function resetDeck() {
        if (swiping) return;
        const requestGeneration = ++generation;
        activeParams = buildParams(0);
        page = -1; hasNext = true; queue = []; current = null; cardsSeen = 0;
        passedHistory.length = 0; enqueued.clear(); busy = true; updateControls();
        reloadButton.classList.add('d-none');
        App.clearProblem(document.querySelector('[data-page-error]'));
        showLoading();
        try { await showCurrent(requestGeneration); }
        catch (error) {
            if (requestGeneration !== generation) return;
            App.renderProblem(document.querySelector('[data-page-error]'), error);
            showMessage('Chưa tải được hồ sơ.', error.message, '/profile/edit', 'Kiểm tra hồ sơ');
        } finally {
            if (requestGeneration === generation) { busy = false; updateControls(); }
        }
    }
})();

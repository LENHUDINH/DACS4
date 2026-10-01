let matchingClient = null;
let matchingPoll = null;
let lastMatchStatus = null;
let loadedProfileKey = null;
let loadedCounterpartProfile = null;
let loadingProfileKey = null;
let statusRevision = 0;
let statusLoading = false;
let actionPending = false;

function renderMatchStatus(status) {
    const wasMatched = lastMatchStatus?.state === 'MATCH_FOUND';
    lastMatchStatus = status;
    document.querySelector('[data-match-orbit]')?.classList.toggle('searching', status.state === 'SEARCHING');
    document.querySelector('[data-match-orbit]')?.classList.toggle('matched', status.state === 'MATCH_FOUND');
    document.querySelector('.matching-stage')?.classList.toggle('is-matched', status.state === 'MATCH_FOUND');
    if (status.state === 'MATCH_FOUND' && status.matchId && !wasMatched) {
        App.heartBurst(24);
        App.toast('Bạn vừa được ghép đôi! Mở cuộc trò chuyện để bắt đầu.', 'success');
    }
    const root = document.querySelector('[data-match-state]'); root.replaceChildren();
    const labels = {READY: 'Sẵn sàng', SEARCHING: 'Đang tìm kiếm', MATCH_FOUND: 'Đã ghép đôi', EXPIRED: 'Đã hết thời gian', ERROR: 'Có lỗi'};
    const badgeClass = status.state === 'MATCH_FOUND' ? 'text-bg-success' : status.state === 'SEARCHING' ? 'text-bg-danger' : 'text-bg-secondary';
    root.append(App.node('span', labels[status.state] || status.state, `badge ${badgeClass}`));
    root.append(App.node('p', status.message || '', 'mt-2 text-secondary'));
    const start = document.querySelector('[data-match-start]'); const cancel = document.querySelector('[data-match-cancel]');
    start.classList.toggle('d-none', status.state === 'SEARCHING' || status.state === 'MATCH_FOUND');
    cancel.classList.toggle('d-none', status.state !== 'SEARCHING');
    const result = document.querySelector('[data-match-result]'); result.replaceChildren();
    if (status.state === 'MATCH_FOUND' && status.matchId) {
        const profileKey = String(status.searchId || status.matchId);
        if (loadedProfileKey !== profileKey) {
            loadedProfileKey = profileKey;
            loadedCounterpartProfile = null;
            loadingProfileKey = null;
        }
        if (status.otherUserId && loadedCounterpartProfile) {
            const card = App.node('div', undefined, 'd-flex align-items-center justify-content-center gap-3 mb-3');
            const image = App.node('img', undefined, 'profile-photo-small');
            image.src = loadedCounterpartProfile.images?.[0]?.url || '/images/profile-placeholder.svg';
            image.alt = loadedCounterpartProfile.fullName || 'Ảnh hồ sơ';
            const description = App.node('div', undefined, 'text-start');
            description.append(App.node('div', `Bạn đã được ghép với ${loadedCounterpartProfile.fullName}`, 'fw-semibold'));
            if (loadedCounterpartProfile.age != null) description.append(App.node('div', `${loadedCounterpartProfile.age} tuổi`, 'small text-secondary'));
            card.append(image, description);
            result.append(card);
        } else if (status.otherUserId) {
            result.append(App.node('p', 'Đã ghép đôi. Đang tải hồ sơ…', 'text-secondary'));
            if (loadingProfileKey !== profileKey) {
                loadingProfileKey = profileKey;
                App.api(`/api/profiles/${status.otherUserId}`).then((profile) => {
                    if (loadedProfileKey !== profileKey) return;
                    loadedCounterpartProfile = profile;
                    loadingProfileKey = null;
                    if (lastMatchStatus) renderMatchStatus(lastMatchStatus);
                }).catch(() => {
                    if (loadedProfileKey === profileKey) {
                        const hint = result.querySelector('p');
                        if (hint) hint.textContent = 'Đã ghép đôi. Hồ sơ tạm thời không khả dụng.';
                    }
                });
            }
        }
        const open = App.node('a', 'Mở cuộc trò chuyện', 'btn btn-rose'); open.href = `/chat/${status.matchId}`; result.append(open);
    }
}

async function refreshMatchingStatus() {
    if (statusLoading || actionPending) return;
    statusLoading = true;
    const revision = statusRevision;
    try {
        const status = await App.api('/api/matching/status');
        if (revision === statusRevision) renderMatchStatus(status);
    }
    catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
    finally { statusLoading = false; }
}

document.addEventListener('DOMContentLoaded', async () => {
    refreshMatchingStatus();
    matchingPoll = setInterval(() => { if (!document.hidden) refreshMatchingStatus(); }, 3000);
    App.subscribe('/user/queue/matching', (frame) => { statusRevision++; renderMatchStatus(JSON.parse(frame.body)); });
    App.connectRealtime().then((client) => { matchingClient = client; }).catch(() => {});
    document.querySelector('[data-match-start]').addEventListener('click', async (event) => {
        const button = event.currentTarget; button.disabled = true;
        actionPending = true; const revision = ++statusRevision;
        App.clearProblem(document.querySelector('[data-page-error]'));
        try {
            const status = await App.api('/api/matching/start', {method: 'POST'});
            if (revision === statusRevision) renderMatchStatus(status);
        }
        catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
        finally { button.disabled = false; actionPending = false; refreshMatchingStatus(); }
    });
    document.querySelector('[data-match-cancel]').addEventListener('click', async (event) => {
        const button = event.currentTarget; button.disabled = true;
        actionPending = true; statusRevision++;
        try { await App.api('/api/matching/cancel', {method: 'POST'}); }
        catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
        finally { button.disabled = false; actionPending = false; refreshMatchingStatus(); }
    });
    window.addEventListener('pagehide', () => { clearInterval(matchingPoll); matchingClient?.deactivate(); });
});

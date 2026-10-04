function notificationText(item) {
    switch (item.notificationType) {
        case 'LIKE_RECEIVED': return 'Ai đó đã thích hồ sơ của bạn.';
        case 'MATCH_FOUND': return 'Bạn vừa có một kết nối mới.';
        case 'NEW_MESSAGE': return 'Bạn có tin nhắn mới.';
        case 'INCOMING_CALL': return 'Bạn có cuộc gọi đến.';
        case 'CALL_REJECTED': return 'Cuộc gọi của bạn đã bị từ chối.';
        default: return 'Bạn có thông báo mới.';
    }
}

let notificationRefresh = null;
let notificationDirty = false;

// Coalesce bursts of incoming messages into at most one active list request.
function renderNotifications() {
    notificationDirty = true;
    if (notificationRefresh) return notificationRefresh;
    notificationRefresh = (async () => {
        do {
            notificationDirty = false;
            await loadNotifications();
        } while (notificationDirty);
    })().finally(() => { notificationRefresh = null; });
    return notificationRefresh;
}

async function loadNotifications() {
    const root = document.querySelector('[data-notification-list]');
    root.setAttribute('aria-busy', 'true');
    try {
        const page = await App.api('/api/notifications?size=50');
        if (notificationDirty) return;
        App.clearProblem(document.querySelector('[data-page-error]'));
        root.replaceChildren();
        document.querySelectorAll('[data-unread-count]').forEach((badge) => { badge.textContent = page.unreadCount; badge.hidden = !page.unreadCount; });
        if (!page.items.length) { root.append(App.node('div', 'Bạn chưa có thông báo.', 'empty-state')); return; }
        page.items.forEach((item) => {
            const card = App.node('article', undefined, `card app-card ${item.readAt ? '' : 'border border-danger-subtle'}`);
            const body = App.node('div', undefined, 'card-body d-flex flex-wrap align-items-center justify-content-between gap-2');
            const content = App.node('div');
            content.append(App.node('div', notificationText(item), 'fw-semibold'));
            content.append(App.node('time', new Date(item.createdAt).toLocaleString('vi-VN'), 'small text-secondary'));
            const actions = App.node('div', undefined, 'd-flex gap-2');
            const target = item.callId ? `/call/${item.callId}` : item.matchId ? `/chat/${item.matchId}` : null;
            if (target) { const open = App.node('a', item.callId ? 'Mở cuộc gọi' : 'Mở kết nối', 'btn btn-sm btn-outline-danger'); open.href = target; actions.append(open); }
            if (!item.readAt) {
                const read = App.node('button', 'Đánh dấu đã đọc', 'btn btn-sm btn-outline-secondary'); read.type = 'button';
                read.addEventListener('click', async () => {
                    if (read.disabled) return;
                    read.disabled = true;
                    try { await App.api(`/api/notifications/${item.id}/read`, {method: 'POST'}); await renderNotifications(); }
                    catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
                    finally { read.disabled = false; }
                });
                actions.append(read);
            }
            body.append(content, actions); card.append(body); root.append(card);
        });
    } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
    finally { root.setAttribute('aria-busy', 'false'); }
}

document.addEventListener('DOMContentLoaded', () => {
    App.subscribe('/user/queue/notifications', () => renderNotifications());
    document.addEventListener('app:realtime-ready', () => renderNotifications());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) renderNotifications(); });
    renderNotifications();
    App.connectRealtime().catch(() => {});
});

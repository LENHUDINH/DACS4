(function () {
    let realtimePromise = null;
    let realtimeClient = null;
    let realtimeWaiter = null;
    let realtimeRetry = null;
    let realtimeSuspended = false;
    let connectedBefore = false;
    const subscriptions = new Map();
    let subscriptionId = 0;

    // getRandomValues is available on HTTP LAN hosts where randomUUID is absent.
    function requestId() {
        if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
        const bytes = crypto.getRandomValues(new Uint8Array(16));
        bytes[6] = (bytes[6] & 15) | 64;
        bytes[8] = (bytes[8] & 63) | 128;
        const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
        return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }

    function realtimeState(state, label) {
        document.querySelectorAll('[data-realtime-status]').forEach((element) => {
            element.dataset.state = state;
            element.textContent = label;
        });
    }

    // Keep desired subscriptions across STOMP reconnects.
    function subscribe(destination, handler) {
        const id = ++subscriptionId;
        const entry = {destination, handler, active: null};
        subscriptions.set(id, entry);
        if (realtimeClient?.connected) entry.active = realtimeClient.subscribe(destination, handler);
        return {unsubscribe() { entry.active?.unsubscribe(); subscriptions.delete(id); }};
    }

    function clearProblem(target) {
        if (target) { target.textContent = ''; target.classList.add('d-none'); }
    }

    function emptyState(target, title, description, href, label) {
        const box = node('div', undefined, 'empty-state');
        box.append(node('h2', title), node('p', description, 'mb-3'));
        if (href) { const link = node('a', label, 'btn btn-rose'); link.href = href; box.append(link); }
        target.replaceChildren(box);
    }
    const csrfCookie = () => {
        const part = document.cookie.split('; ').find((value) => value.startsWith('XSRF-TOKEN='));
        return part ? decodeURIComponent(part.substring('XSRF-TOKEN='.length)) : null;
    };

    async function csrf() {
        if (!csrfCookie()) {
            const response = await fetch('/api/auth/csrf', {credentials: 'same-origin'});
            if (!response.ok) throw new Error('Không khởi tạo được phiên bảo vệ.');
            await response.json();
        }
        return csrfCookie();
    }

    async function api(url, options = {}) {
        const method = (options.method || 'GET').toUpperCase();
        const headers = new Headers(options.headers || {});
        headers.set('Accept', 'application/json');
        if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
            const token = await csrf();
            if (token) headers.set('X-XSRF-TOKEN', token);
        }
        const response = await fetch(url, {...options, method, headers, credentials: 'same-origin'});
        if (response.status === 401) {
            window.location.assign('/login');
            throw new Error('Phiên đăng nhập đã hết hạn.');
        }
        if (!response.ok) {
            let message = 'Yêu cầu không thể thực hiện.';
            try {
                const body = await response.json();
                message = body.detail || body.message || message;
            } catch (_) { /* Response may be empty. */ }
            const error = new Error(message);
            error.status = response.status;
            throw error;
        }
        if (response.status === 204) return null;
        const contentType = response.headers.get('content-type') || '';
        return contentType.includes('application/json') ? response.json() : response;
    }

    function node(tag, text, className) {
        const element = document.createElement(tag);
        if (text !== undefined && text !== null) element.textContent = text;
        if (className) element.className = className;
        return element;
    }

    function renderProblem(target, error) {
        if (!target) return;
        target.textContent = error?.message || 'Có lỗi xảy ra. Vui lòng thử lại.';
        target.classList.remove('d-none');
    }

    function connectRealtime() {
        if (!window.StompJs) return Promise.resolve(null);
        if (realtimeSuspended) return Promise.reject(new Error('Trang đang tạm dừng.'));
        if (realtimeClient?.connected) return Promise.resolve(realtimeClient);
        if (realtimePromise) return realtimePromise;
        clearTimeout(realtimeRetry);
        const pending = new Promise((resolve, reject) => {
            const timer = setTimeout(() => settle(new Error('Kết nối realtime quá thời gian chờ.')), 10000);
            function settle(error, client) {
                clearTimeout(timer);
                realtimePromise = null;
                realtimeWaiter = null;
                if (error) reject(error); else resolve(client);
            }
            realtimeWaiter = settle;
        });
        realtimePromise = pending;
        // Keep one STOMP client and let its reconnect loop recover the socket.
        // A timed-out caller may retry while that same client is still reconnecting.
        if (realtimeClient) return pending;
        const waiter = realtimeWaiter;
        (async () => {
            const token = await csrf();
            if (realtimeSuspended || waiter !== realtimeWaiter) return;
            const scheme = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
            const client = new StompJs.Client({
                brokerURL: `${scheme}//${window.location.host}/ws`,
                connectHeaders: {'X-XSRF-TOKEN': token},
                reconnectDelay: 3000,
                heartbeatIncoming: 10000,
                heartbeatOutgoing: 10000,
                debug: () => {}
            });
            client.onStompError = (frame) => document.dispatchEvent(new CustomEvent('app:realtime-error', {
                detail: frame.headers.message || 'Kết nối realtime gặp lỗi.'
            }));
            client.onWebSocketClose = () => {
                if (realtimeClient !== client) return;
                subscriptions.forEach((entry) => { entry.active = null; });
                realtimeState('offline', 'Đang kết nối lại…');
                document.dispatchEvent(new Event('app:realtime-close'));
            };
            realtimeClient = client;
            client.onConnect = () => {
                if (realtimeClient !== client || realtimeSuspended) return;
                subscriptions.forEach((entry) => { entry.active = client.subscribe(entry.destination, entry.handler); });
                realtimeState('connected', 'Sẵn sàng trò chuyện');
                realtimeWaiter?.(null, client);
                document.dispatchEvent(new CustomEvent('app:realtime-ready', {detail: {reconnected: connectedBefore}}));
                connectedBefore = true;
            };
            client.onWebSocketError = () => {};
            client.activate();
        })().catch((error) => { if (waiter === realtimeWaiter) waiter(error); });
        pending.catch(() => {
            if (!realtimeClient && !realtimeSuspended) {
                realtimeRetry = setTimeout(() => { if (!document.hidden) connectRealtime().catch(() => {}); }, 3000);
            }
        });
        return pending;
    }

    document.addEventListener('DOMContentLoaded', () => {
        const main = document.querySelector('main');
        if (main) main.id = 'main-content';
        const pathname = window.location.pathname;
        // Page tabs own their active state; route highlighting only belongs to navigation.
        document.querySelectorAll('.app-navbar .nav-link, .mobile-nav a').forEach((link) => {
            const href = link.getAttribute('href');
            const active = pathname === href || (href === '/profile' && pathname.startsWith('/profile/'))
                || (href === '/matches' && (pathname.startsWith('/chat/') || pathname.startsWith('/call/')));
            link.classList.toggle('active', active);
            if (active) link.setAttribute('aria-current', 'page');
        });
        document.addEventListener('error', (event) => {
            const image = event.target;
            // Map tiles fail on purpose when offline; they must not be swapped for a placeholder.
            if (image instanceof HTMLImageElement
                    && !image.classList.contains('leaflet-tile')
                    && !image.src.endsWith('/images/profile-placeholder.svg')) {
                image.src = '/images/profile-placeholder.svg';
            }
        }, true);
        document.querySelectorAll('[data-logout]').forEach((button) => button.addEventListener('click', async () => {
            button.disabled = true;
            try {
                await api('/api/auth/logout', {method: 'POST'});
                window.location.assign('/');
            } catch (error) {
                button.disabled = false;
                toast(error.message || 'Chưa thể đăng xuất. Vui lòng thử lại.', 'danger');
            }
        }));
        api('/api/notifications?size=1').then((page) => {
            document.querySelectorAll('[data-unread-count]').forEach((badge) => {
                badge.textContent = page.unreadCount;
                badge.hidden = !page.unreadCount;
            });
        }).catch(() => {});
        // Admins get a link to the moderation console; other roles never see it.
        api('/api/auth/me').then((me) => {
            const nav = document.querySelector('.app-navbar .navbar-nav');
            if (me?.role !== 'ADMIN' || !nav || nav.querySelector('[data-admin-link]')) return;
            const link = node('a', 'Kiểm duyệt', 'nav-link');
            link.href = '/admin';
            link.dataset.adminLink = '';
            const anchor = nav.querySelector('[data-theme-toggle]') || nav.querySelector('[data-logout]');
            nav.insertBefore(link, anchor);
        }).catch(() => {});
        if (window.StompJs) {
                subscribe('/user/queue/matches', (frame) => document.dispatchEvent(new CustomEvent('app:match-state', {detail: JSON.parse(frame.body)})));
                subscribe('/user/queue/notifications', (frame) => {
                    const notification = JSON.parse(frame.body);
                    document.querySelectorAll('[data-unread-count]').forEach((badge) => {
                        badge.hidden = false;
                        badge.textContent = String(Number(badge.textContent || 0) + (notification.readAt ? 0 : 1));
                    });
                    if (!notification.readAt) {
                        const kind = notification.notificationType;
                        toast(notificationText(notification), kind === 'MATCH_FOUND' ? 'success' : 'info');
                        if (kind === 'MATCH_FOUND') heartBurst(14);
                    }
                    document.dispatchEvent(new CustomEvent('app:notification', {detail: notification}));
                });
                subscribe('/user/queue/errors', (frame) => {
                    const error = JSON.parse(frame.body);
                    renderProblem(document.querySelector('[data-page-error]'), new Error(error.message));
                });
                subscribe('/user/queue/calls', (frame) => {
                    const event = JSON.parse(frame.body);
                    document.dispatchEvent(new CustomEvent('app:call', {detail: event}));

                });
            connectRealtime().catch(() => realtimeState('offline', 'Trò chuyện trực tiếp chưa sẵn sàng'));
        }
    });

    // ---------- Motion, ripple & toast system ----------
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

    function toast(message, type = 'info') {
        let zone = document.querySelector('.toast-zone');
        if (!zone) { zone = document.createElement('div'); zone.className = 'toast-zone'; document.body.append(zone); }
        const item = document.createElement('div');
        item.className = `app-toast${type === 'success' ? ' is-success' : type === 'error' ? ' is-error' : ''}`;
        item.setAttribute('role', 'status');
        const icons = {success: '✓', error: '!', info: 'ℹ'};
        item.append(node('span', icons[type] || 'ℹ', 'toast-icon'));
        item.append(node('span', message));
        const close = node('button', '×', 'toast-close');
        close.type = 'button'; close.setAttribute('aria-label', 'Đóng');
        item.append(close);
        zone.append(item);
        const dismiss = () => { item.classList.add('leaving'); setTimeout(() => item.remove(), 300); };
        close.addEventListener('click', dismiss);
        setTimeout(dismiss, 4500);
        return item;
    }

    function heartBurst(count = 10) {
        const target = document.querySelector('.match-orbit') || document.querySelector('[data-swipe-like]') || document.querySelector('.brand-heart');
        window.HGMotion?.loveBurst(target, Math.min(count, 12));
    }

    function photoCarousel(images, options = {}) {
        const root = document.createElement('div');
        root.className = 'photo-carousel';
        const track = document.createElement('div');
        track.className = 'carousel-track';
        const list = (images && images.length) ? images : [{url: '/images/profile-placeholder.svg'}];
        const slides = list.map((image) => {
            const slide = document.createElement('div');
            slide.className = 'carousel-slide';
            const img = document.createElement('img');
            img.src = image.url;
            img.alt = options.alt || 'Ảnh hồ sơ';
            img.loading = 'lazy';
            slide.append(img);
            track.append(slide);
            return slide;
        });
        root.append(track);
        let index = 0;
        const dots = [];
        const dotsWrap = document.createElement('div');
        dotsWrap.className = 'carousel-dots';
        list.forEach((_, i) => {
            const dot = document.createElement('button');
            dot.type = 'button'; dot.setAttribute('aria-label', `Ảnh ${i + 1}`);
            dot.addEventListener('click', () => set(i));
            dots.push(dot); dotsWrap.append(dot);
        });
        root.append(dotsWrap);
        function set(i) {
            index = Math.max(0, Math.min(list.length - 1, i));
            track.style.transform = `translateX(-${index * 100}%)`;
            dots.forEach((d, di) => d.classList.toggle('active', di === index));
        }
        if (list.length > 1) {
            const prev = document.createElement('button');
            prev.className = 'carousel-arrow prev'; prev.type = 'button'; prev.textContent = '‹'; prev.setAttribute('aria-label', 'Ảnh trước');
            const next = document.createElement('button');
            next.className = 'carousel-arrow next'; next.type = 'button'; next.textContent = '›'; next.setAttribute('aria-label', 'Ảnh sau');
            prev.addEventListener('click', (e) => { e.stopPropagation(); set(index - 1); });
            next.addEventListener('click', (e) => { e.stopPropagation(); set(index + 1); });
            root.append(prev, next);
            let startX = null;
            root.addEventListener('pointerdown', (e) => { startX = e.clientX; });
            root.addEventListener('pointerup', (e) => {
                if (startX == null) return;
                const delta = e.clientX - startX;
                if (Math.abs(delta) > 40) set(index + (delta < 0 ? 1 : -1));
                startX = null;
            });
        }
        set(0);
        return root;
    }

    window.addEventListener('pagehide', () => {
        realtimeSuspended = true;
        clearTimeout(realtimeRetry);
        realtimeWaiter?.(new Error('Trang đang tạm dừng.'));
        const client = realtimeClient;
        realtimeClient = null;
        subscriptions.forEach((entry) => { entry.active = null; });
        try { client?.deactivate(); } catch (_) { /* page is unloading; nothing to recover */ }
    });
    window.addEventListener('pageshow', (event) => {
        if (!event.persisted) return;
        realtimeSuspended = false;
        connectRealtime().catch(() => {});
    });
    const resumeRealtime = () => {
        if (!document.hidden && !realtimeSuspended && window.StompJs) connectRealtime().catch(() => {});
    };
    window.addEventListener('online', resumeRealtime);
    document.addEventListener('visibilitychange', resumeRealtime);
    window.App = {api, csrf, requestId, node, renderProblem, clearProblem, emptyState, connectRealtime, subscribe, csrfCookie, toast, heartBurst, photoCarousel};
})();

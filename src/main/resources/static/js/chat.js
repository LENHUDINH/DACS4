(function () {
    const root = document.querySelector('[data-match-id]');
    if (!root) return;
    const matchId = Number(root.dataset.matchId);
    const messagesRoot = document.querySelector('[data-chat-messages]');
    const rendered = new Map();
    let client = null;
    let currentUserId = null;
    let historyPage = 0;
    let historyHasNext = false;
    let typingTimer = null;
    let typingSent = false;
    let recorder = null;
    let microphoneStream = null;
    let recordingTimeout = null;
    let recordingEpoch = 0;
    let pageSuspended = false;
    let partnerId = null;
    let historyLoading = false;
    let historyTask = null;
    let historyRendering = false;
    let sendingText = false;
    let bufferedMessages = [];
    const renderedCalls = new Map();
    const bufferedCalls = new Map();
    let callAvailable = false;

    const knownMessages = new Map();
    const pinnedMessages = new Map();
    let replyTarget = null;
    let pinRefresh = null;
    let pinUpdates = null;
    let realtimeRefresh = null;
    let searchEpoch = 0;
    let contextEpoch = 0;
    let searchTimer = null;
    let searchPage = 0;
    let searchHasNext = false;
    let searchQuery = '';
    let searchLoading = false;
    const searchResults = new Map();
    let icebreakersTask = null;
    let icebreakersLoaded = false;

    function preview(message) {
        if (message.recalledAt) return 'Tin nhắn đã thu hồi';
        if (message.sensitive) return 'Nội dung nhạy cảm';
        return (message.content || ({IMAGE: 'Ảnh', VOICE: 'Tin nhắn thoại', LOCATION: 'Vị trí'}[message.messageType]) || '').slice(0, 160);
    }

    function remember(message) {
        const previous = knownMessages.get(message.id);
        if (previous && ((previous.revision || 0) > (message.revision || 0) || (previous.recalledAt && !message.recalledAt))) return previous;
        const parent = knownMessages.get(message.replyTo?.id);
        if (parent?.recalledAt) message = {...message, replyTo: {...message.replyTo, recalled: true, excerpt: 'Tin nhắn đã thu hồi'}};
        if (previous?.seenAt && !message.seenAt) message = {...message, seenAt: previous.seenAt};
        knownMessages.set(message.id, message);
        return message;
    }

    function selectReply(message) {
        replyTarget = message;
        document.querySelector('[data-reply-draft]').classList.toggle('d-none', !message);
        document.querySelector('[data-reply-label]').textContent = message ? `Trả lời: ${preview(message)}` : '';
        if (message) document.getElementById('chat-text').focus();
    }

    function renderPins() {
        const list = document.querySelector('[data-pinned-list]');
        list.replaceChildren();
        document.querySelector('[data-pinned-count]').textContent = pinnedMessages.size;
        if (!pinnedMessages.size) list.append(App.node('p', 'Chưa có tin nhắn ghim.', 'small text-secondary mb-0'));
        [...pinnedMessages.values()].sort((a, b) => b.id - a.id).forEach((message) => {
            const row = App.node('div', undefined, 'chat-pinned-item d-flex gap-2 justify-content-between align-items-start');
            row.append(App.node('span', preview(message), 'small'));
            const unpin = App.node('button', 'Bỏ ghim', 'btn btn-sm btn-outline-secondary flex-shrink-0');
            unpin.type = 'button';
            unpin.addEventListener('click', () => changeMessage(message, 'pin', {pinned: false}, unpin));
            row.append(unpin); list.append(row);
        });
    }

    async function loadPins() {
        if (pinRefresh) return pinRefresh;
        pinUpdates = new Map();
        pinRefresh = (async () => {
            const items = await App.api(`/api/messages/${matchId}/pinned`);
            pinnedMessages.clear();
            items.forEach((item) => { const message = remember(item); if (message.pinned && !message.recalledAt) pinnedMessages.set(message.id, message); });
            pinUpdates.forEach((message) => {
                if (message.pinned && !message.recalledAt) pinnedMessages.set(message.id, message);
                else pinnedMessages.delete(message.id);
            });
            renderPins();
        })();
        try { await pinRefresh; } finally { pinRefresh = null; pinUpdates = null; }
    }

    function receiveUpdate(message) {
        if (!message || message.matchId !== matchId) return;
        message = remember(message);
        if (pinUpdates) pinUpdates.set(message.id, message);
        if (message.pinned && !message.recalledAt) pinnedMessages.set(message.id, message);
        else pinnedMessages.delete(message.id);
        const key = message.clientMessageId || `server-${message.id}`;
        if (rendered.has(key)) appendMessage(message, true, false, true);
        if (message.recalledAt) {
            if (replyTarget?.id === message.id) selectReply(null);
            [...knownMessages.values()].filter((item) => item.replyTo?.id === message.id).forEach((item) => {
                const changed = {...item, replyTo: {...item.replyTo, recalled: true, excerpt: 'Tin nhắn đã thu hồi'}};
                knownMessages.set(item.id, changed);
                if (rendered.has(item.clientMessageId || `server-${item.id}`)) appendMessage(changed, true, false, true);
                if (pinnedMessages.has(item.id)) pinnedMessages.set(item.id, changed);
            });
        }
        renderPins();
        filterMessages();
    }

    async function changeMessage(message, action, payload, button) {
        button.disabled = true;
        try {
            const options = {method: action === 'pin' ? 'PUT' : 'POST'};
            if (payload) { options.headers = {'Content-Type': 'application/json'}; options.body = JSON.stringify(payload); }
            receiveUpdate(await App.api(`/api/messages/${matchId}/${message.id}/${action}`, options));
        } catch (error) { showError(error); } finally { button.disabled = false; }
    }

    function filterMessages() {
        // Search has its own result panel; reading history and call summaries stay in place.
        let changed = false;
        searchResults.forEach((_, id) => {
            const current = knownMessages.get(id);
            if (current?.recalledAt || current?.sensitive) { searchResults.delete(id); changed = true; }
        });
        if (changed) {
            renderSearchResults();
            document.querySelector('[data-chat-search-count]').textContent = `${searchResults.size} kết quả đang hiển thị. Tin thu hồi hoặc nhạy cảm đã được bỏ khỏi kết quả.`;
        }
    }

    function renderSearchResults() {
        const list = document.querySelector('[data-chat-search-results]');
        if (!list) return;
        list.replaceChildren();
        searchResults.forEach((result) => {
            const button = App.node('button', undefined, 'chat-search-result');
            button.type = 'button'; button.dataset.searchMessageId = result.id;
            button.append(App.node('span', result.excerpt));
            const time = App.node('time', `${result.senderId === currentUserId ? 'Bạn' : 'Người kia'} · ${new Date(result.createdAt).toLocaleString('vi-VN', {day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'})}`);
            time.dateTime = result.createdAt; button.append(time);
            button.addEventListener('click', () => jumpToSearchResult(result.id, button));
            list.append(button);
        });
        document.querySelector('[data-chat-search-more]').hidden = !searchHasNext;
    }

    function clearSearch() {
        ++searchEpoch; clearTimeout(searchTimer); searchLoading = false;
        searchResults.clear(); searchQuery = ''; searchPage = 0; searchHasNext = false;
        const panel = document.querySelector('[data-chat-search-panel]');
        if (panel) { panel.hidden = true; panel.setAttribute('aria-busy', 'false'); }
        document.querySelector('[data-chat-search-clear]')?.setAttribute('hidden', '');
        const submit = document.querySelector('[data-chat-search-form] [type=submit]');
        if (submit) submit.disabled = false;
        const more = document.querySelector('[data-chat-search-more]');
        if (more) { more.disabled = false; more.hidden = true; }
        document.querySelector('[data-chat-search-count]').textContent = '';
        messagesRoot.querySelectorAll('.chat-search-target').forEach(row => row.classList.remove('chat-search-target'));
    }

    async function runSearch(page = 0, append = false) {
        const term = document.getElementById('chat-search').value.trim();
        if (term.length < 2) { clearSearch(); if (term) document.querySelector('[data-chat-search-count]').textContent = 'Nhập ít nhất 2 ký tự để tìm.'; return; }
        const epoch = ++searchEpoch;
        searchLoading = true;
        const panel = document.querySelector('[data-chat-search-panel]');
        panel.hidden = false; panel.setAttribute('aria-busy', 'true');
        const submit = document.querySelector('[data-chat-search-form] [type=submit]'); submit.disabled = true;
        const more = document.querySelector('[data-chat-search-more]'); more.disabled = true;
        document.querySelector('[data-chat-search-clear]').hidden = false;
        const status = document.querySelector('[data-chat-search-count]'); status.textContent = 'Đang tìm trong lịch sử…';
        if (!append) { searchResults.clear(); searchHasNext = false; renderSearchResults(); }
        try {
            const result = await App.api(`/api/messages/${matchId}/search?q=${encodeURIComponent(term)}&page=${page}&size=12`);
            if (epoch !== searchEpoch || pageSuspended) return;
            searchQuery = term; searchPage = result.page; searchHasNext = result.hasNext;
            result.items.forEach(item => {
                const current = knownMessages.get(item.id);
                if (!current?.recalledAt && !current?.sensitive) searchResults.set(item.id, item);
            });
            renderSearchResults();
            status.textContent = searchResults.size ? `${searchResults.size} kết quả${searchHasNext ? ', còn kết quả khác' : ''}. Chọn để mở đoạn hội thoại.` : 'Không tìm thấy tin nhắn phù hợp.';
        } catch (error) {
            if (epoch === searchEpoch && !pageSuspended) status.textContent = `${error.message} Bạn có thể thử tìm lại.`;
        } finally {
            if (epoch === searchEpoch) { searchLoading = false; submit.disabled = false; more.disabled = false; panel.setAttribute('aria-busy','false'); }
        }
    }

    async function jumpToSearchResult(messageId, button) {
        const epoch = searchEpoch;
        const intent = ++contextEpoch;
        button.disabled = true;
        document.querySelector('[data-chat-search-count]').textContent = 'Đang mở đoạn hội thoại…';
        try {
            const context = await App.api(`/api/messages/${matchId}/${messageId}/context`);
            if (historyTask) await historyTask.catch(() => {});
            if (epoch !== searchEpoch || intent !== contextEpoch || pageSuspended) return;
            const priorRendering = historyRendering;
            historyRendering = true;
            try { context.items.forEach(message => appendMessage(message, true, false)); }
            finally { historyRendering = priorRendering; }
            filterMessages();
            messagesRoot.querySelectorAll('.chat-search-target').forEach(row => row.classList.remove('chat-search-target'));
            const row = messagesRoot.querySelector(`[data-message-id="${CSS.escape(String(context.targetId))}"]`);
            if (!row || knownMessages.get(context.targetId)?.recalledAt || knownMessages.get(context.targetId)?.sensitive) throw new Error('Tin nhắn không còn hiển thị. Hãy tìm lại.');
            row.classList.add('chat-search-target'); row.tabIndex = -1;
            row.scrollIntoView({block:'center', behavior:'auto'}); row.focus({preventScroll:true});
            document.querySelector('[data-chat-search-count]').textContent = 'Đã mở thêm đoạn hội thoại quanh kết quả. Lịch sử hiện có và bản nháp được giữ nguyên.';
            context.items.forEach(markSeen);
        } catch (error) {
            if (epoch === searchEpoch && intent === contextEpoch && !pageSuspended) document.querySelector('[data-chat-search-count]').textContent = `${error.message} Chọn lại kết quả để thử lại.`;
        } finally { button.disabled = false; }
    }

    function setupSearch() {
        const form = document.querySelector('[data-chat-search-form]');
        if (!form) return;
        form.addEventListener('submit', event => { event.preventDefault(); clearTimeout(searchTimer); runSearch(); });
        const input = document.getElementById('chat-search');
        input.addEventListener('input', () => {
            clearTimeout(searchTimer); ++searchEpoch;
            if (input.value.trim().length < 2) { clearSearch(); if (input.value.trim()) document.querySelector('[data-chat-search-count]').textContent = 'Nhập ít nhất 2 ký tự để tìm.'; return; }
            searchLoading = false;
            form.querySelector('[type=submit]').disabled = false;
            document.querySelector('[data-chat-search-panel]').setAttribute('aria-busy', 'false');
            searchTimer = setTimeout(() => runSearch(), 320);
        });
        document.querySelector('[data-chat-search-clear]').addEventListener('click', () => { input.value = ''; clearSearch(); input.focus(); });
        document.querySelector('[data-chat-search-more]').addEventListener('click', () => {
            if (!searchLoading && searchHasNext && input.value.trim() === searchQuery) runSearch(searchPage + 1, true);
        });
    }

    async function loadIcebreakers() {
        if (icebreakersTask) return icebreakersTask;
        const status = document.querySelector('[data-icebreakers-status]');
        const retry = document.querySelector('[data-icebreakers-retry]');
        retry.hidden = true; status.textContent = 'Đang tìm gợi ý mở lời…';
        icebreakersTask = (async () => {
            try {
                const result = await App.api(`/api/messages/${matchId}/icebreakers`);
                if (pageSuspended) return;
                const list = document.querySelector('[data-icebreakers-list]'); list.replaceChildren();
                document.querySelector('[data-shared-interest-count]').textContent = result.sharedInterests.length ? `· ${result.sharedInterests.length} sở thích chung` : '';
                status.textContent = result.suggestions.length ? 'Chọn một câu để thêm vào bản nháp. Bạn có thể sửa trước khi gửi.' : 'Bạn có thể bắt đầu bằng một lời chào theo cách của mình.';
                result.suggestions.forEach(suggestion => {
                    const button = App.node('button', suggestion, 'chat-icebreaker'); button.type = 'button';
                    button.addEventListener('click', () => {
                        const input = document.getElementById('chat-text');
                        const next = input.value.trim() ? `${input.value} ${suggestion}` : suggestion;
                        if (next.length > input.maxLength && input.maxLength > 0) { status.textContent = 'Bản nháp đã gần đủ 4.000 ký tự. Hãy sửa bớt trước khi thêm gợi ý.'; return; }
                        input.value = next; input.dispatchEvent(new Event('input', {bubbles:true}));
                        document.querySelector('[data-icebreakers]').open = false;
                        input.focus(); input.setSelectionRange(next.length, next.length);
                    }); list.append(button);
                });
                icebreakersLoaded = true;
            } catch (error) { status.textContent = error.message; retry.hidden = false; }
        })().finally(() => { icebreakersTask = null; });
        return icebreakersTask;
    }

    function setupIcebreakers() {
        const details = document.querySelector('[data-icebreakers]');
        if (!details) return;
        details.addEventListener('toggle', () => { if (details.open && !icebreakersLoaded) loadIcebreakers(); });
        document.querySelector('[data-icebreakers-retry]').addEventListener('click', loadIcebreakers);
    }

    function placeInTimeline(row, timestamp, key) {
        row.dataset.timelineTime = String(Date.parse(timestamp) || 0);
        row.dataset.timelineKey = key;
        const last = messagesRoot.lastElementChild;
        if (!last || (last !== row && last.dataset.timelineTime
                && (Number(last.dataset.timelineTime) < Number(row.dataset.timelineTime)
                    || (last.dataset.timelineTime === row.dataset.timelineTime && last.dataset.timelineKey <= key)))) {
            messagesRoot.append(row);
            return;
        }
        const next = [...messagesRoot.querySelectorAll('[data-timeline-time]')].find((candidate) =>
            candidate !== row && (Number(candidate.dataset.timelineTime) > Number(row.dataset.timelineTime)
                || (candidate.dataset.timelineTime === row.dataset.timelineTime && candidate.dataset.timelineKey > key)));
        messagesRoot.insertBefore(row, next || null);
    }

    function appendCall(call, animate = true) {
        if (call.matchId !== matchId || !CallDetails.terminal.includes(call.status)) return;
        const nearBottom = !historyRendering && messagesRoot.scrollHeight - messagesRoot.scrollTop - messagesRoot.clientHeight < 100;
        messagesRoot.querySelector('[data-chat-empty]')?.remove();
        const existing = renderedCalls.get(call.callId);
        const row = existing || App.node('article', undefined, 'chat-call-row');
        const own = call.callerId === currentUserId;
        const description = CallDetails.describe(call, currentUserId);
        row.dataset.chatCallId = call.callId;
        row.classList.toggle('is-own', own);
        row.classList.toggle('is-missed', description.missed);
        const card = App.node('div', undefined, 'chat-call-card');
        const symbol = App.node('span', own ? '↗' : '↙', 'chat-call-symbol');
        symbol.setAttribute('aria-hidden', 'true');
        const copy = App.node('div', undefined, 'chat-call-copy');
        copy.append(App.node('strong', description.title), App.node('span', description.label, 'chat-call-result'));
        const time = App.node('time', new Date(call.endedAt || call.createdAt).toLocaleString('vi-VN',
            {day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'}));
        time.dateTime = call.endedAt || call.createdAt;
        copy.append(time);
        const retry = App.node('button', 'Gọi lại', 'chat-call-retry');
        retry.type = 'button'; retry.dataset.callBack = ''; retry.disabled = !callAvailable;
        retry.setAttribute('aria-label', `Gọi lại bằng ${call.callType === 'VIDEO' ? 'video' : 'thoại'}`);
        retry.addEventListener('click', () => document.dispatchEvent(new CustomEvent('app:start-call',
            {detail: {matchId, callType: call.callType}})));
        card.append(symbol, copy, retry); row.replaceChildren(card);
        placeInTimeline(row, call.endedAt || call.createdAt, `CALL-${String(call.callId).padStart(20, '0')}`);
        renderedCalls.set(call.callId, row);
        if (!historyRendering) filterMessages();
        if (animate && !existing) window.HGMotion?.reveal(row, 0, 160);
        if (animate && nearBottom) messagesRoot.scrollTop = messagesRoot.scrollHeight;
    }

    function receiveCallSummary(call) {
        if (call.matchId !== matchId) return;
        if (historyLoading || !currentUserId) bufferedCalls.set(call.callId, call);
        else appendCall(call);
    }

    function showError(error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }

    function markSeen(message) {
        if (message.senderId === currentUserId || !message.id || message.seenAt) return;
        if (client?.connected) {
            try {
                client.publish({destination: '/app/chat.seen', body: JSON.stringify({matchId, messageId: message.id})});
                return;
            } catch (_) { /* The socket may close between the readiness check and publish. */ }
        }
        App.api(`/api/messages/${matchId}/${message.id}/seen`, {method: 'POST'}).catch(showError);
    }

    // Must stay in sync with ChatService.ALLOWED_REACTIONS on the server.
    const REACTION_EMOJIS = ['❤️', '😂', '😍', '😮', '😢', '👍', '🔥', '👏', '🎉', '😊', '😅', '🙌'];
    const COMPOSE_EMOJIS = [...REACTION_EMOJIS, '😀', '😁', '🤣', '😉', '😎', '🥰', '😘', '🤔', '😴', '🙏', '💪', '✨', '🌟', '💯', '🥳', '😇'];

    function closeEmojiPop() { document.querySelectorAll('[data-emoji-pop]').forEach((element) => element.remove()); }

    function openEmojiPop(anchor, emojis, onPick) {
        closeEmojiPop();
        const pop = App.node('div', undefined, 'emoji-pop');
        pop.dataset.emojiPop = '';
        emojis.forEach((emoji) => {
            const button = App.node('button', emoji);
            button.type = 'button';
            button.addEventListener('click', (event) => { event.stopPropagation(); onPick(emoji); closeEmojiPop(); });
            pop.append(button);
        });
        document.body.append(pop);
        const rect = anchor.getBoundingClientRect();
        const height = pop.offsetHeight || 190;
        let top = rect.bottom + 6;
        if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
        pop.style.left = `${Math.max(8, Math.min(rect.left, window.innerWidth - 258))}px`;
        pop.style.top = `${top}px`;
        setTimeout(() => document.addEventListener('click', closeEmojiPop, {once: true}), 0);
    }

    function updateMessage(message) {
        if (!message || message.matchId !== matchId || !message.id) return;
        const row = messagesRoot.querySelector(`[data-message-id="${CSS.escape(String(message.id))}"]`);
        if (row) receiveUpdate(message);
    }

    function renderReactions(row, message) {
        const bubble = row.querySelector('.message-bubble');
        if (!bubble) return;
        const reactions = message.reactions || [];
        const counts = new Map();
        const mine = new Set();
        reactions.forEach((reaction) => {
            counts.set(reaction.emoji, (counts.get(reaction.emoji) || 0) + 1);
            if (reaction.userId === currentUserId) mine.add(reaction.emoji);
        });
        let bar = bubble.querySelector('.reaction-bar');
        if (!counts.size) { bar?.remove(); return; }
        if (!bar) { bar = App.node('div', undefined, 'reaction-bar'); bubble.append(bar); }
        bar.replaceChildren();
        counts.forEach((count, emoji) => {
            const chip = App.node('button', `${emoji} ${count}`, `reaction-chip${mine.has(emoji) ? ' mine' : ''}`);
            chip.type = 'button';
            chip.title = mine.has(emoji) ? 'Bỏ cảm xúc của bạn' : 'Thả cảm xúc này';
            chip.addEventListener('click', () => react(message.id, emoji));
            bar.append(chip);
        });
    }

    function react(messageId, emoji) {
        if (!messageId) return;
        App.api(`/api/messages/${matchId}/${messageId}/reactions`,
            {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({emoji})})
            .then(updateMessage).catch(showError);
    }

    function appendMessage(message, prepend = false, animate = true, force = false) {
        if (message.matchId !== matchId) return;
        const previous = knownMessages.get(message.id);
        message = remember(message);
        messagesRoot.querySelector('[data-chat-empty]')?.remove();
        const key = message.clientMessageId || `server-${message.id}`;
        if (rendered.has(key)) {
            const old = rendered.get(key);
            if (message.id && !old.dataset.messageId) old.dataset.messageId = message.id;
            if (!force && (!previous || (previous.revision || 0) >= (message.revision || 0))) {
                renderReactions(old, message);
                const meta = old.querySelector('[data-message-meta]');
                if (message.senderId === currentUserId && message.seenAt && meta && !meta.textContent.includes('Đã xem')) {
                    meta.append(document.createTextNode(' · Đã xem'));
                }
                return old;
            }
            old.remove();
        }
        const row = App.node('article', undefined, 'd-flex mb-3');
        const own = message.senderId === currentUserId;
        row.classList.toggle('justify-content-end', own);
        row.classList.toggle('justify-content-start', !own);
        if (message.id) row.dataset.messageId = message.id;
        if (message.clientMessageId) row.dataset.clientMessageId = message.clientMessageId;
        const bubble = App.node('div', undefined, `message-bubble ${own ? 'message-own' : 'message-other'}`);
        if (message.replyTo && !message.recalledAt) {
            const quote = App.node('div', message.replyTo.recalled ? 'Tin nhắn đã thu hồi' : message.replyTo.excerpt, 'chat-reply-quote');
            quote.dataset.replyToId = message.replyTo.id; bubble.append(quote);
        }
        if (message.recalledAt) {
            bubble.append(App.node('em', 'Tin nhắn đã thu hồi', 'small'));
        } else if (message.messageType === 'TEXT' || message.messageType === 'SYSTEM') {
            bubble.append(App.node('div', message.content || ''));
        } else if (message.messageType === 'IMAGE' && message.mediaUrl) {
            const image = App.node('img', undefined, 'chat-image'); image.src = message.mediaUrl; image.alt = 'Ảnh được chia sẻ'; image.loading = 'lazy'; bubble.append(image);
        } else if (message.messageType === 'VOICE' && message.mediaUrl) {
            const audio = document.createElement('audio'); audio.controls = true; audio.preload = 'metadata'; audio.src = message.mediaUrl; bubble.append(audio);
            if (message.durationMs) bubble.append(App.node('div', `${Math.ceil(message.durationMs / 1000)} giây`, 'small text-secondary mt-1'));
        } else if (message.messageType === 'LOCATION' && message.latitude != null && message.longitude != null) {
            bubble.append(App.node('div', message.locationLabel || 'Vị trí được chia sẻ', 'fw-semibold'));
            const url = `https://www.openstreetmap.org/?mlat=${encodeURIComponent(message.latitude)}&mlon=${encodeURIComponent(message.longitude)}#map=16/${encodeURIComponent(message.latitude)}/${encodeURIComponent(message.longitude)}`;
            const link = App.node('a', 'Mở bản đồ', 'small'); link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; bubble.append(link);
        }
        if (message.sensitive && !message.recalledAt) {
            // Moderation flagged this message: blur it until the reader chooses to open it.
            bubble.classList.add('is-sensitive');
            const cover = App.node('button', '⚠ Nội dung nhạy cảm — nhấn để xem', 'sensitive-cover');
            cover.type = 'button';
            cover.addEventListener('click', () => { bubble.classList.remove('is-sensitive'); cover.remove(); });
            bubble.prepend(cover);
        }
        const meta = App.node('div', new Date(message.createdAt || Date.now()).toLocaleTimeString('vi-VN', {hour: '2-digit', minute: '2-digit'}), 'small text-secondary mt-1');
        meta.dataset.messageMeta = '';
        if (own && message.seenAt) meta.append(document.createTextNode(' · Đã xem'));
        if (message.id && !message.recalledAt) {
            const addReaction = App.node('button', '☺', 'reaction-add ms-2');
            addReaction.type = 'button';
            addReaction.title = 'Thả cảm xúc';
            addReaction.setAttribute('aria-label', 'Thả cảm xúc cho tin nhắn này');
            addReaction.addEventListener('click', (event) => {
                event.stopPropagation();
                openEmojiPop(addReaction, REACTION_EMOJIS, (emoji) => react(message.id, emoji));
            });
            meta.append(addReaction);
        }
        bubble.append(meta);
        if (message.id && !message.recalledAt && message.messageType !== 'SYSTEM') {
            const actions = App.node('div', undefined, 'chat-message-actions');
            const reply = App.node('button', 'Trả lời', 'btn btn-sm btn-outline-secondary'); reply.type = 'button';
            reply.addEventListener('click', () => selectReply(knownMessages.get(message.id) || message));
            const pin = App.node('button', message.pinned ? 'Bỏ ghim' : 'Ghim', 'btn btn-sm btn-outline-secondary'); pin.type = 'button';
            pin.addEventListener('click', () => changeMessage(message, 'pin', {pinned: !message.pinned}, pin));
            actions.append(reply, pin);
            if (own && Date.now() < Date.parse(message.createdAt) + 300000) {
                const recall = App.node('button', 'Thu hồi', 'btn btn-sm btn-outline-secondary'); recall.type = 'button';
                recall.addEventListener('click', () => changeMessage(message, 'recall', null, recall));
                actions.append(recall);
            }
            bubble.append(actions);
        }
        row.append(bubble);
        const nearBottom = !historyRendering && messagesRoot.scrollHeight - messagesRoot.scrollTop - messagesRoot.clientHeight < 100;
        placeInTimeline(row, message.createdAt || new Date().toISOString(), `MESSAGE-${String(message.id || 0).padStart(20, '0')}`);
        if (animate && !prepend) window.HGMotion?.reveal(row, 0, 160);
        rendered.set(key, row);
        renderReactions(row, message);
        if (!historyRendering) filterMessages();
        if (!historyRendering && !prepend && (!animate || own || nearBottom)) messagesRoot.scrollTop = messagesRoot.scrollHeight;
        return row;
    }

    function loadHistory(page = 0, prepend = false, refresh = false) {
        if (historyTask) {
            return refresh ? historyTask.catch(() => {}).then(() => loadHistory(0, false, true)) : historyTask;
        }
        historyTask = fetchHistory(page, prepend, refresh).finally(() => { historyTask = null; });
        return historyTask;
    }

    async function fetchHistory(page, prepend, refresh) {
        historyLoading = true;
        let history;
        try { history = await App.api(`/api/messages/${matchId}/timeline?page=${page}&size=40`); }
        catch (error) {
            historyLoading = false;
            bufferedMessages.splice(0).forEach((message) => appendMessage(message));
            bufferedCalls.forEach((call) => appendCall(call)); bufferedCalls.clear();
            throw error;
        }
        const previousScrollHeight = messagesRoot.scrollHeight, previousScrollTop = messagesRoot.scrollTop;
        const nearBottom = previousScrollHeight - previousScrollTop - messagesRoot.clientHeight < 100;
        historyRendering = true;
        try {
            if (!prepend && !refresh) { messagesRoot.replaceChildren(); rendered.clear(); renderedCalls.clear(); }
            [...history.items].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id - b.id)
                .forEach((message) => appendMessage(message, true, false));
            (history.calls || []).forEach((call) => appendCall(call, false));
            bufferedMessages.splice(0).forEach((message) => appendMessage(message));
            bufferedCalls.forEach((call) => appendCall(call)); bufferedCalls.clear();
        } finally { historyLoading = false; historyRendering = false; }
        filterMessages();
        if (prepend) messagesRoot.scrollTop = previousScrollTop + messagesRoot.scrollHeight - previousScrollHeight;
        else if (!refresh || nearBottom) messagesRoot.scrollTop = messagesRoot.scrollHeight;
        else messagesRoot.scrollTop = previousScrollTop;
        if (!rendered.size && !renderedCalls.size) {
            const empty = App.node('div', 'Một lời chào có thể mở đầu một câu chuyện hay. Gửi tin nhắn đầu tiên nhé!', 'empty-state');
            empty.dataset.chatEmpty = ''; messagesRoot.append(empty);
        }
        if (!refresh || historyPage === 0) { historyPage = page; historyHasNext = history.hasNext; }
        let older = document.querySelector('[data-chat-older]');
        if (!older) {
            older = App.node('button', 'Xem lịch sử cũ hơn', 'btn btn-sm btn-link d-block mx-auto');
            older.type = 'button'; older.dataset.chatOlder = ''; messagesRoot.prepend(older);
            older.addEventListener('click', async () => {
                if (!historyHasNext) return;
                older.disabled = true;
                try { await loadHistory(historyPage + 1, true); } catch (error) { showError(error); }
                finally { older.disabled = false; }
            });
        }
        older.classList.toggle('d-none', !historyHasNext);
        history.items.forEach(markSeen);
    }

    async function loadChatPartner() {
        const matches = await App.api('/api/matches');
        const match = matches.find((item) => item.id === matchId);
        if (!match) throw new Error('Match không còn hoạt động.');
        partnerId = match.otherUserId;
        const profile = await App.api(`/api/profiles/${partnerId}`);
        document.querySelector('[data-chat-name]').textContent = profile.fullName;
        document.querySelector('[data-chat-avatar]').src = profile.images?.[0]?.url || '/images/profile-placeholder.svg';
        const presence = document.querySelector('[data-chat-presence]');
        const presenceDot = document.querySelector('[data-chat-presence-dot]');
        presence.textContent = `Đã kết nối${profile.currentCity ? ` · ${profile.currentCity}` : ''}`;
        try {
            const snapshot = await App.api('/api/presence/matches');
            const isOnline = (snapshot.onlineUserIds || []).includes(partnerId);
            presenceDot?.classList.toggle('online', isOnline);
            if (isOnline) presence.textContent = 'Đang trực tuyến';
        } catch (_) { /* Presence is a progressive enhancement. */ }
        return profile;
    }

    async function sendText(text) {
        const submittedReply = replyTarget;
        const request = {matchId, clientMessageId: App.requestId(), content: text, replyToId: submittedReply?.id || null};
        // Persist first and surface authorization/network failures before clearing the draft.
        const message = await App.api(`/api/messages/${matchId}`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(request)});
        appendMessage(message);
        if (replyTarget === submittedReply) selectReply(null);
    }

    async function uploadMedia(kind, file, durationMs = null) {
        if (file.size > (kind === 'image' ? 10 : 15) * 1024 * 1024) throw new Error(kind === 'image' ? 'Ảnh tối đa 10 MB.' : 'Bản ghi tối đa 15 MB.');
        const clientMessageId = App.requestId();
        const form = new FormData(); form.append('file', file, file.name || (kind === 'image' ? 'image.png' : 'voice.webm'));
        const query = new URLSearchParams({clientMessageId});
        if (durationMs != null) query.set('durationMs', String(durationMs));
        const message = await App.api(`/api/messages/${matchId}/${kind}?${query}`, {method: 'POST', body: form});
        appendMessage(message);
    }

    async function startRecording(button) {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error('Trình duyệt không hỗ trợ ghi âm.');
        const token = recordingEpoch;
        if (pageSuspended) { button.disabled = false; return; }
        const media = await navigator.mediaDevices.getUserMedia({audio: true});
        // A permission dialog may resolve after navigation or a bfcache restore.
        if (pageSuspended || token !== recordingEpoch) {
            media.getTracks().forEach((track) => track.stop());
            button.disabled = false;
            return;
        }
        microphoneStream = media;
        const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/ogg', 'audio/mp4']
            .find((type) => MediaRecorder.isTypeSupported(type));
        const activeRecorder = new MediaRecorder(media, mimeType ? {mimeType} : undefined);
        recorder = activeRecorder;
        const chunks = [], startedAt = Date.now();
        activeRecorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        activeRecorder.onstop = async () => {
            button.disabled = true;
            media.getTracks().forEach((track) => track.stop());
            if (microphoneStream === media) microphoneStream = null;
            clearTimeout(recordingTimeout);
            button.textContent = 'Đang gửi bản ghi…';
            if (token !== recordingEpoch) { button.disabled = false; button.textContent = 'Ghi âm'; return; }
            const mimeType = activeRecorder.mimeType || chunks[0]?.type || 'audio/webm';
            const blob = new Blob(chunks, {type: mimeType});
            const durationMs = Math.min(Date.now() - startedAt, 600000);
            try {
                if (blob.size) await uploadMedia('voice', new File([blob], `voice-${Date.now()}.${mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'mp4' : 'webm'}`, {type: blob.type}), durationMs);
            } catch (error) { showError(error); }
            finally { button.disabled = false; button.textContent = 'Ghi âm'; }
        };
        activeRecorder.start(); button.disabled = false; button.textContent = 'Dừng và gửi';
        recordingTimeout = setTimeout(() => { if (activeRecorder.state === 'recording') activeRecorder.stop(); }, 600000);
    }

    document.addEventListener('DOMContentLoaded', () => {
        setupSearch(); setupIcebreakers();
        document.querySelector('[data-reply-cancel]').addEventListener('click', () => selectReply(null));
        document.addEventListener('app:call-state', ({detail}) => {
            callAvailable = detail.available;
            messagesRoot.querySelectorAll('[data-call-back]').forEach((button) => { button.disabled = !callAvailable; });
        });
        document.addEventListener('app:call-finished', ({detail}) => receiveCallSummary(detail));
        document.addEventListener('app:call', ({detail}) => {
            if (detail.matchId !== matchId || !CallDetails.terminal.includes(detail.status)) return;
            if (detail.summary) receiveCallSummary(detail.summary);
            else App.api(`/api/calls/${detail.callId}`).then(receiveCallSummary).catch(showError);
        });
        async function initializeChat() {
        try {
            const me = await App.api('/api/auth/me'); currentUserId = me.userId;
            await loadChatPartner();
            await loadHistory();
            App.subscribe('/user/queue/chat', (frame) => {
                const message = JSON.parse(frame.body); if (message.matchId !== matchId) return;
                if (historyLoading) bufferedMessages.push(message); else appendMessage(message);
                markSeen(message);
            });
            App.subscribe('/user/queue/chat-seen', (frame) => {
                const seen = JSON.parse(frame.body); if (seen.matchId !== matchId) return;
                const message = knownMessages.get(seen.messageId);
                if (message) knownMessages.set(message.id, {...message, seenAt: message.seenAt || new Date().toISOString()});
                const row = messagesRoot.querySelector(`[data-message-id="${CSS.escape(String(seen.messageId))}"]`);
                const meta = row?.querySelector('[data-message-meta]'); if (meta && !meta.textContent.includes('Đã xem')) meta.append(document.createTextNode(' · Đã xem'));
            });
            App.subscribe('/user/queue/chat-reaction', (frame) => receiveUpdate(JSON.parse(frame.body)));
            App.subscribe('/user/queue/chat-updated', (frame) => {
                const message = JSON.parse(frame.body);
                if (historyLoading) bufferedMessages.push(message);
                receiveUpdate(message);
            });
            App.subscribe('/user/queue/typing', (frame) => {
                const event = JSON.parse(frame.body); if (event.matchId !== matchId) return;
                document.querySelector('[data-chat-hint]').textContent = event.typing ? 'Đang nhập…' : '';
            });
            App.subscribe('/user/queue/presence', (frame) => {
                const event = JSON.parse(frame.body); if (event.userId !== partnerId) return;
                document.querySelector('[data-chat-presence]').textContent = event.online ? 'Đang trực tuyến' : 'Ngoại tuyến';
                document.querySelector('[data-chat-presence-dot]')?.classList.toggle('online', event.online);
            });
            await loadPins().catch(showError);
            function refreshRealtime() {
                if (realtimeRefresh) return realtimeRefresh;
                realtimeRefresh = App.connectRealtime().then((connected) => {
                    client = connected;
                    if (client?.connected) return Promise.all([loadHistory(0, false, true), loadPins()]);
                }).finally(() => { realtimeRefresh = null; });
                return realtimeRefresh;
            }
            document.addEventListener('app:realtime-ready', () => refreshRealtime().catch(showError));
            // Sending over HTTP remains available while the websocket reconnects.
            refreshRealtime().catch(() => {});
        } catch (error) { showError(error); messagesRoot.replaceChildren(App.node('div', error.message, 'empty-state')); return false; }
        return true;
        }
        let initialized = initializeChat();
        async function ready() {
            const pending = initialized;
            if (await pending) return true;
            if (initialized === pending) initialized = initializeChat();
            return initialized;
        }

        document.querySelector('[data-chat-form]').addEventListener('submit', async (event) => {
            event.preventDefault();
            if (sendingText) return;
            const input = document.getElementById('chat-text'); const text = input.value.trim();
            if (!text) return;
            sendingText = true;
            const button = event.currentTarget.querySelector('[type=submit]'); button.disabled = true;
            App.clearProblem(document.querySelector('[data-page-error]'));
            try {
                if (!await ready()) return;
                await sendText(text); if (input.value.trim() === text) input.value = '';
            }
            catch (error) { showError(error); }
            finally { sendingText = false; button.disabled = false; input.focus(); }
        });
        const textInput = document.getElementById('chat-text');
        textInput.addEventListener('input', () => {
            if (!client?.connected) return;
            if (!typingSent) { typingSent = true; client.publish({destination: '/app/chat.typing', body: JSON.stringify({matchId, typing: true})}); }
            clearTimeout(typingTimer);
            typingTimer = setTimeout(() => {
                typingSent = false;
                if (client?.connected) client.publish({destination: '/app/chat.typing', body: JSON.stringify({matchId, typing: false})});
            }, 900);
        });
        document.querySelector('[data-emoji-compose]').addEventListener('click', (event) => {
            const input = document.getElementById('chat-text');
            openEmojiPop(event.currentTarget, COMPOSE_EMOJIS, (emoji) => { input.value += emoji; input.focus(); });
        });
        document.querySelector('[data-chat-image]').addEventListener('change', async (event) => {
            const file = event.target.files?.[0]; if (!file) return;
            try { if (await ready()) await uploadMedia('image', file); } catch (error) { showError(error); }
            finally { event.target.value = ''; }
        });
        document.querySelector('[data-record-voice]').addEventListener('click', async (event) => {
            const button = event.currentTarget;
            try {
                if (recorder?.state === 'recording') { recorder.stop(); button.disabled = true; }
                else { button.disabled = true; if (!await ready()) { button.disabled = false; return; } await startRecording(button); }
            } catch (error) { button.disabled = false; showError(error); microphoneStream?.getTracks().forEach((track) => track.stop()); microphoneStream = null; }
        });
        document.querySelector('[data-share-location]').addEventListener('click', () => {
            if (!navigator.geolocation) { showError(new Error('Trình duyệt không hỗ trợ vị trí.')); return; }
            navigator.geolocation.getCurrentPosition((position) => {
                if (!confirm('Chia sẻ vị trí hiện tại trong cuộc trò chuyện này? Người kia sẽ thấy điểm trên bản đồ.')) return;
                const payload = {matchId, location: {clientMessageId: App.requestId(), latitude: position.coords.latitude,
                    longitude: position.coords.longitude, label: 'Vị trí được chia sẻ'}};
                App.api(`/api/messages/${matchId}/location`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload.location)})
                    .then((message) => appendMessage(message)).catch(showError);
            }, (error) => showError(new Error(error.code === 1 ? 'Bạn chưa cấp quyền vị trí.' : 'Không lấy được vị trí.')),
            {enableHighAccuracy: false, timeout: 10000, maximumAge: 60000});
        });
        document.querySelector('[data-unmatch]').addEventListener('click', async () => {
            if (!confirm('Hủy kết nối và đóng cuộc trò chuyện này?')) return;
            try { await App.api(`/api/matches/${matchId}`, {method: 'DELETE'}); window.location.assign('/matches'); }
            catch (error) { showError(error); }
        });
        window.addEventListener('pagehide', () => {
            pageSuspended = true; recordingEpoch++;
            clearSearch();
            clearTimeout(typingTimer); clearTimeout(recordingTimeout); typingSent = false;
            if (recorder?.state === 'recording') recorder.stop();
            microphoneStream?.getTracks().forEach((track) => track.stop());
            microphoneStream = null;
        });
        window.addEventListener('pageshow', (event) => {
            if (!event.persisted) return;
            pageSuspended = false;
            if (document.querySelector('[data-chat-search-form]') && document.getElementById('chat-search').value.trim().length >= 2) runSearch();
            if (document.querySelector('[data-icebreakers]')?.open && !icebreakersLoaded) loadIcebreakers();
        });
    });
})();

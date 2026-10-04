/* One call surface on every authenticated page. Media belongs to this tab only. */
(function () {
    document.addEventListener('DOMContentLoaded', initialize);

    function initialize() {
        if (!window.App || !window.StompJs || !document.querySelector('[data-logout]')) return;
        const page = document.querySelector('main');
        const matchId = Number(page?.dataset.matchId) || null;
        const requestedId = Number(page?.dataset.callId) || null;
        const host = document.querySelector('[data-call-host]');
        const panel = document.createElement('aside');
        panel.className = `call-panel${host ? ' call-panel-page' : ''}`;
        panel.dataset.callPanel = '';
        panel.setAttribute('aria-label', 'Bảng điều khiển cuộc gọi');
        panel.tabIndex = -1;
        panel.hidden = !host;
        const icons = {
            phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.5c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.8 2.1Z"/>',
            video: '<rect x="2" y="5" width="13" height="14" rx="3"/><path d="m15 10 7-4v12l-7-4"/>',
            mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',
            sound: '<path d="m11 5-6 4H2v6h3l6 4ZM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
            end: '<path d="M3 15v3h4v-4a12 12 0 0 1 10 0v4h4v-3c0-8-18-8-18 0Z"/>',
            close: '<path d="m6 6 12 12M6 18 18 6"/>',
            minimize: '<path d="M5 12h14"/>'
        };
        const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[name]}</svg>`;
        const control = (key, glyph, label, extra = '') => `<button type="button" class="call-control ${extra}" data-call-${key}>${icon(glyph)}<span>${label}</span></button>`;
        // Only static markup is interpolated here; profile data is assigned as text below.
        panel.innerHTML = `
            <header class="call-header"><div class="call-heading"><span class="call-indicator"></span><span data-call-kind>Cuộc gọi</span><time data-call-timer hidden>00:00</time></div><div class="call-window-actions"><button type="button" class="call-icon-button" data-call-minimize aria-label="Thu gọn cuộc gọi" aria-expanded="true">${icon('minimize')}</button><button type="button" class="call-icon-button" data-call-close aria-label="Đóng bảng cuộc gọi" hidden>${icon('close')}</button></div></header>
            <div class="call-content" id="call-content">
                <div class="call-progress" data-call-progress aria-label="Tiến trình cuộc gọi" hidden><span data-call-step="ring">Đang gọi</span><i aria-hidden="true"></i><span data-call-step="connect">Kết nối</span><i aria-hidden="true"></i><span data-call-step="talk">Trò chuyện</span></div>
                <div class="call-stage"><video class="call-remote" data-remote-video autoplay playsinline hidden></video><audio data-remote-audio autoplay></audio><div class="call-person"><div class="call-avatar-ring"><img data-call-avatar src="/images/profile-placeholder.svg" alt="" width="88" height="88"></div><h2 data-call-name>Kết nối của bạn</h2><p data-call-direction>Sẵn sàng kết nối</p></div><div class="call-self" hidden><video data-local-video autoplay muted playsinline></video><span>Bạn</span></div></div>
                <div class="call-info"><p data-call-status role="status" aria-live="polite">Đang kiểm tra cuộc gọi…</p><p class="call-error" data-call-error role="alert" hidden></p><button type="button" class="btn btn-sm btn-outline-secondary" data-call-play hidden>Chạm để nghe âm thanh</button></div>
                <div class="call-controls" role="group" aria-label="Điều khiển cuộc gọi">
                    ${control('reject', 'end', 'Từ chối', 'call-control-danger')}${control('accept', 'phone', 'Trả lời', 'call-control-accept')}
                    ${control('mute', 'mic', 'Tắt mic')}${control('camera', 'video', 'Tắt camera')}${control('speaker', 'sound', 'Tắt tiếng')}${control('end', 'end', 'Kết thúc', 'call-control-danger')}
                </div>
                <footer class="call-footer"><span>Hẹn Gặp · Gần nhau hơn</span><a data-open-chat hidden>Vào trò chuyện</a></footer>
            </div>`;
        (host || document.body).append(panel);
        const $ = (selector) => panel.querySelector(selector);
        const button = (key) => $(`[data-call-${key}]`);
        const remoteVideo = $('[data-remote-video]');
        const remoteAudio = $('[data-remote-audio]');
        const localVideo = $('[data-local-video]');
        const starts = [...document.querySelectorAll('[data-start-call]')];
        starts.forEach((item) => item.insertAdjacentHTML('afterbegin', icon(item.dataset.startCall === 'VIDEO' ? 'video' : 'phone')));
        let client, userId, call, peer, stream, remote, mediaPromise;
        let state = 'idle', epoch = 0, startBusy = false, actionBusy = false, owned = false;
        let acceptingRequest = false;
        let candidates = [], signalQueue = Promise.resolve(), connectedSent = false;
        let connectedAt = null, timer, ringTimer, recoveryTimer, failureTimer, restartAttempted = false;
        let ringStartedAt = null;
        let previousFocus, mic = true, camera = true, speaker = true;
        const retired = new Set();
        const terminal = ['ENDED', 'REJECTED', 'CANCELLED', 'MISSED', 'FAILED'];
        const endedText = {REJECTED: 'Cuộc gọi đã bị từ chối.', CANCELLED: 'Cuộc gọi đã hủy.', MISSED: 'Không có người trả lời.', FAILED: 'Không thể kết nối. Hãy thử gọi lại.', ENDED: 'Cuộc gọi đã kết thúc.'};
        const post = (url, body, options = {}) => App.api(url, {method: 'POST', headers: {'Content-Type': 'application/json'}, ...(body ? {body: JSON.stringify(body)} : {}), ...options});
        const command = (action, target = call, options) => post(`/api/calls/${target.callId}/${action}`, null, options);
        const live = (token) => token === epoch;
        const report = (error) => { button('error').textContent = error.message || 'Không thể thực hiện thao tác. Hãy thử lại.'; button('error').hidden = false; };
        function send(action, body) {
            if (!client?.connected) throw new Error('Đang kết nối lại. Vui lòng thử sau giây lát.');
            client.publish({destination: `/app/call.${action}`, body: JSON.stringify(body)});
        }
        function render(next, text) {
            state = next;
            panel.dataset.state = next;
            if (text) button('status').textContent = text;
            const incoming = next === 'incoming';
            const mediaReady = Boolean(stream) && owned && ['connecting', 'active', 'reconnecting'].includes(next);
            for (const key of ['accept', 'reject']) button(key).hidden = !incoming;
            for (const key of ['mute', 'speaker']) button(key).hidden = !mediaReady;
            button('camera').hidden = !mediaReady || call?.callType !== 'VIDEO';
            button('end').hidden = !['preparing', 'outgoing', 'connecting', 'active', 'reconnecting', 'elsewhere'].includes(next);
            button('end').querySelector('span').textContent = ['preparing', 'outgoing'].includes(next) ? 'Hủy cuộc gọi' : 'Kết thúc';
            button('close').hidden = !['ended', 'idle'].includes(next);
            button('accept').disabled = actionBusy || !client?.connected;
            button('reject').disabled = actionBusy;
            button('end').disabled = false;
            starts.forEach((item) => {
                item.disabled = startBusy || Boolean(call);
                item.title = client?.connected ? '' : 'Bấm để kết nối lại và bắt đầu cuộc gọi';
            });
            $('.call-controls').hidden = ['idle', 'ended'].includes(next);
            const outgoing = owned && call?.callerId === userId;
            button('progress').hidden = !outgoing || ['idle', 'ended', 'elsewhere'].includes(next);
            const step = ['active', 'reconnecting'].includes(next) ? 'talk' : next === 'connecting' ? 'connect' : 'ring';
            panel.querySelectorAll('[data-call-step]').forEach((element) => {
                if (element.dataset.callStep === step) element.setAttribute('aria-current', 'step');
                else element.removeAttribute('aria-current');
            });
            if (next === 'outgoing') {
                if (!ringTimer) {
                    ringStartedAt = Date.parse(call.createdAt) || Date.now();
                    const tick = () => { button('direction').textContent = `Đang đổ chuông · ${CallDetails.duration((Date.now() - ringStartedAt) / 1000)}`; };
                    tick(); ringTimer = setInterval(tick, 1000);
                }
            } else {
                clearInterval(ringTimer); ringTimer = null;
                if (call) button('direction').textContent = outgoing ? 'Cuộc gọi đi' : 'Cuộc gọi đến';
            }
            document.dispatchEvent(new CustomEvent('app:call-state', {detail: {
                available: !startBusy && !call, state: next
            }}));
        }
        function show() {
            if (panel.hidden) previousFocus = document.activeElement;
            panel.hidden = false;
            panel.classList.remove('is-minimized');
            button('minimize').setAttribute('aria-expanded', 'true');
            button('minimize').setAttribute('aria-label', 'Thu gọn cuộc gọi');
        }
        function identify(value) {
            call = {...call, ...value.summary, ...value};
            button('kind').textContent = call.callType === 'VIDEO' ? 'Cuộc gọi video' : 'Cuộc gọi thoại';
            button('direction').textContent = call.callerId === userId ? 'Cuộc gọi đi' : 'Cuộc gọi đến';
            const link = $('[data-open-chat]');
            link.href = `/chat/${call.matchId}`;
            // Navigating to another document would release the media tracks.
            link.hidden = Boolean(owned) || matchId === call.matchId;
        }
        async function profile(value) {
            const token = epoch;
            button('name').textContent = 'Kết nối của bạn';
            button('avatar').src = '/images/profile-placeholder.svg';
            try {
                const id = value.callerId === userId ? value.calleeId : value.callerId;
                if (!id) return;
                const data = await App.api(`/api/profiles/${id}`);
                if (!live(token)) return;
                button('name').textContent = data.fullName || 'Kết nối của bạn';
                button('avatar').src = data.images?.[0]?.url || '/images/profile-placeholder.svg';
            } catch (_) { /* A missing profile must not interrupt a call. */ }
        }
        function begin(value, isOwned = false) {
            epoch++;
            owned = isOwned;
            actionBusy = false;
            connectedAt = null;
            button('timer').hidden = true;
            button('error').hidden = true;
            identify(value);
            show();
            profile(value);
        }
        function cleanup() {
            epoch++;
            startBusy = false;
            clearInterval(timer); clearInterval(ringTimer); ringTimer = null;
            clearTimeout(recoveryTimer); clearTimeout(failureTimer);
            recoveryTimer = failureTimer = null;
            if (peer) {
                peer.ontrack = peer.onicecandidate = peer.onconnectionstatechange = null;
                peer.close();
            }
            stream?.getTracks().forEach((track) => track.stop());
            peer = stream = remote = mediaPromise = null;
            signalQueue = Promise.resolve();
            candidates = []; connectedSent = false; restartAttempted = false;
            mic = camera = speaker = true;
            acceptingRequest = false;
            for (const key of ['mute', 'camera', 'speaker']) button(key).setAttribute('aria-pressed', 'false');
            button('mute').querySelector('span').textContent = 'Tắt mic';
            button('camera').querySelector('span').textContent = 'Tắt camera';
            button('speaker').querySelector('span').textContent = 'Tắt tiếng';
            [localVideo, remoteVideo, remoteAudio].forEach((element) => { element.srcObject = null; });
            remoteVideo.hidden = true; $('.call-self').hidden = true;
            $('.call-person').hidden = false; button('play').hidden = true;
            remoteAudio.muted = remoteVideo.muted = false;
            panel.classList.remove('has-video');
        }
        function finish(text) {
            if (call?.callId) retired.add(call.callId);
            cleanup(); call = null; owned = false; actionBusy = false;
            render('ended', text);
            const chatLink = $('[data-open-chat]');
            chatLink.hidden = !chatLink.hasAttribute('href') || chatLink.getAttribute('href') === `/chat/${matchId}`;
        }
        function finishedSummary(value) {
            if (!value || !terminal.includes(value.status)) return;
            document.dispatchEvent(new CustomEvent('app:call-finished', {detail: value}));
            if (state !== 'ended') return;
            const description = CallDetails.describe(value, userId);
            button('status').textContent = description.label;
            button('direction').textContent = description.title;
            button('timer').hidden = description.elapsed === null;
            if (description.elapsed !== null) button('timer').textContent = CallDetails.duration(description.elapsed);
        }
        async function stop() {
            const target = call;
            // Stop hardware immediately, including any outstanding permission request.
            finish('Cuộc gọi đã kết thúc.');
            const token = epoch;
            if (!target?.callId) return;
            try {
                const action = target.status === 'RINGING' ? (target.callerId === userId ? 'cancel' : 'reject') : 'end';
                let result;
                try { result = await command(action, target); }
                catch (error) {
                    // The other party may have accepted while the cancel was in flight.
                    if (error.status !== 409 || action === 'end') throw error;
                    result = await command('end', target);
                }
                if (live(token)) finishedSummary(result);
            }
            catch (error) {
                if (!live(token)) return;
                // Keep a retry action if the server could not acknowledge termination.
                retired.delete(target.callId);
                call = target; render('elsewhere', 'Thiết bị đã tắt. Chưa xác nhận được kết thúc cuộc gọi.'); report(error);
            }
        }
        async function fail(error, token) {
            if (!live(token)) return;
            const messages = {NotAllowedError: 'Hãy cho phép microphone/camera trong trình duyệt rồi gọi lại.', NotFoundError: 'Không tìm thấy microphone hoặc camera.', NotReadableError: 'Microphone hoặc camera đang được ứng dụng khác sử dụng.'};
            await stop();
            if (!owned) report(new Error(messages[error.name] || error.message));
        }
        async function getMedia(video, token) {
            if (stream) return stream;
            if (!navigator.mediaDevices?.getUserMedia) throw new Error('Microphone và camera cần HTTPS hoặc localhost.');
            if (!mediaPromise) {
                const pending = navigator.mediaDevices.getUserMedia({audio: {echoCancellation: true, noiseSuppression: true}, video: video ? {width: {ideal: 1280}, height: {ideal: 720}, facingMode: 'user'} : false});
                mediaPromise = pending.then((value) => {
                    if (!live(token)) { value.getTracks().forEach((track) => track.stop()); return null; }
                    stream = value;
                    localVideo.srcObject = value;
                    $('.call-self').hidden = !video;
                    return value;
                });
            }
            return mediaPromise;
        }
        function playRemote() {
            const element = call?.callType === 'VIDEO' ? remoteVideo : remoteAudio;
            const token = epoch;
            element.play().then(() => { if (live(token)) button('play').hidden = true; }).catch(() => {
                if (live(token) && call) button('play').hidden = false;
            });
        }
        async function ensurePeer(token) {
            if (peer) return peer;
            const value = await getMedia(call.callType === 'VIDEO', token);
            if (!live(token) || !value) return null;
            const config = await App.api('/api/webrtc/ice-config');
            if (!live(token)) return null;
            const connection = new RTCPeerConnection({iceServers: config.iceServers || []});
            peer = connection;
            remote = new MediaStream();
            (call.callType === 'VIDEO' ? remoteVideo : remoteAudio).srcObject = remote;
            value.getTracks().forEach((track) => connection.addTrack(track, value));
            connection.ontrack = ({track}) => {
                if (!live(token)) return;
                if (!remote.getTracks().some((item) => item.id === track.id)) remote.addTrack(track);
                if (track.kind === 'video') {
                    remoteVideo.hidden = false;
                    panel.classList.add('has-video');
                    $('.call-person').hidden = true;
                }
                playRemote();
            };
            connection.onicecandidate = ({candidate}) => {
                if (!live(token) || !call) return;
                try { send('ice', {callId: call.callId, candidate: candidate?.candidate ?? null, sdpMid: candidate?.sdpMid ?? null, sdpMLineIndex: candidate?.sdpMLineIndex ?? null}); }
                catch (_) { /* ICE is restarted after signaling reconnects. */ }
            };
            connection.onconnectionstatechange = () => {
                if (!live(token)) return;
                if (connection.connectionState === 'connected') {
                    clearTimeout(recoveryTimer); clearTimeout(failureTimer);
                    recoveryTimer = failureTimer = null;
                    restartAttempted = false;
                    render('active', 'Đã kết nối · Hãy chào nhau nhé');
                    if (!connectedAt) { connectedAt = Date.now(); startTimer(); }
                    if (!connectedSent) {
                        try { send('connected', {callId: call.callId}); connectedSent = true; } catch (_) { }
                    }
                } else if (['disconnected', 'failed'].includes(connection.connectionState)) {
                    render('reconnecting', 'Mạng gián đoạn · Đang kết nối lại…');
                    clearTimeout(recoveryTimer);
                    recoveryTimer = setTimeout(() => enqueue(() => recover(token)), connection.connectionState === 'failed' ? 0 : 5000);
                }
            };
            return connection;
        }
        async function offer(token, restart = false) {
            const connection = await ensurePeer(token);
            if (!connection || !live(token)) return;
            const description = await connection.createOffer({iceRestart: restart});
            if (!live(token)) return;
            await connection.setLocalDescription(description);
            if (live(token)) send('offer', {callId: call.callId, sdp: description.sdp});
        }
        async function recover(token) {
            if (!live(token) || !peer || peer.connectionState === 'connected') return;
            if (!failureTimer) failureTimer = setTimeout(() => fail(new Error('Kết nối bị gián đoạn quá lâu. Hãy gọi lại.'), token), 25000);
            if (client?.connected && !restartAttempted && call.callerId === userId) {
                restartAttempted = true;
                await offer(token, true);
            }
        }
        function startTimer() {
            clearInterval(timer);
            button('timer').hidden = false;
            const tick = () => {
                const seconds = Math.max(0, Math.floor((Date.now() - connectedAt) / 1000));
                button('timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
            };
            tick(); timer = setInterval(tick, 1000);
        }
        async function flush(connection, token) {
            const buffered = candidates; candidates = [];
            for (const candidate of buffered) {
                if (!live(token)) return;
                await connection.addIceCandidate(candidate);
            }
        }
        function enqueue(task) {
            const token = epoch;
            signalQueue = signalQueue.then(() => live(token) ? task() : undefined).catch((error) => fail(error, token));
        }
        function receive(event) {
            if (!userId || retired.has(event.callId)) return;
            if (terminal.includes(event.status)) {
                if (call?.callId === event.callId) { finish(endedText[event.status]); finishedSummary(event.summary || event); }
                return;
            }
            if (call?.callId && call.callId !== event.callId) return;
            if (['CALL_REQUEST', 'CALL_OUTGOING'].includes(event.eventType)) {
                // The initiating tab alone owns outgoing media; other tabs only observe.
                if (!call) begin(event);
                else identify(event);
                if (event.eventType === 'CALL_REQUEST') render('incoming', 'Có người muốn trò chuyện cùng bạn');
                else render(owned ? 'outgoing' : 'elsewhere', owned ? 'Đang đổ chuông · Chờ trả lời…' : 'Cuộc gọi đang mở ở một cửa sổ khác.');
                return;
            }
            if (!call || call.callId !== event.callId) return;
            if (event.eventType === 'CALL_ACCEPT') {
                // Another tab can answer while this one is waiting on device permission.
                if (event.calleeId === userId && owned && !acceptingRequest && state === 'preparing') {
                    cleanup(); owned = false;
                }
                identify(event);
                actionBusy = false;
                if (!owned) { render('elsewhere', 'Cuộc gọi đã được nhận ở một cửa sổ khác.'); return; }
                render('connecting', 'Đang kết nối âm thanh…');
                if (event.callerId === userId) { const token = epoch; enqueue(() => offer(token)); }
            } else if (event.eventType === 'CALL_CONNECTED') {
                identify(event);
                if (owned && peer?.connectionState === 'connected') render('active', 'Đã kết nối · Hãy chào nhau nhé');
            } else if (owned) {
                const token = epoch;
                enqueue(async () => {
                    if (event.eventType === 'WEBRTC_OFFER') {
                        const connection = await ensurePeer(token);
                        if (!connection || !live(token)) return;
                        await connection.setRemoteDescription({type: 'offer', sdp: event.sdp});
                        if (!live(token)) return;
                        await flush(connection, token);
                        if (!live(token)) return;
                        const answer = await connection.createAnswer();
                        if (!live(token)) return;
                        await connection.setLocalDescription(answer);
                        if (live(token)) send('answer', {callId: event.callId, sdp: answer.sdp});
                    } else if (event.eventType === 'WEBRTC_ANSWER' && peer?.signalingState === 'have-local-offer') {
                        const connection = peer;
                        await connection.setRemoteDescription({type: 'answer', sdp: event.sdp});
                        if (live(token)) await flush(connection, token);
                    } else if (event.eventType === 'ICE_CANDIDATE') {
                        const value = event.candidate == null ? null : {candidate: event.candidate, sdpMid: event.sdpMid, sdpMLineIndex: event.sdpMLineIndex};
                        if (peer?.remoteDescription) await peer.addIceCandidate(value);
                        else candidates.push(value);
                    }
                });
            }
        }
        async function synchronize() {
            const token = epoch;
            try {
                const value = call?.callId || requestedId;
                const data = value ? await App.api(`/api/calls/${value}`) : (await App.api('/api/calls/active'))[0];
                if (!live(token) || startBusy || !data) return;
                if (terminal.includes(data.status)) {
                    if (call || host) { if (!call) identify(data); finish(endedText[data.status]); finishedSummary(data); }
                    return;
                }
                if (retired.has(data.callId)) return;
                if (!call) begin(data); else identify(data);
                if (data.status === 'RINGING') render(data.calleeId === userId ? 'incoming' : owned ? 'outgoing' : 'elsewhere', data.calleeId === userId ? 'Có người muốn trò chuyện cùng bạn' : 'Đang đổ chuông · Chờ trả lời…');
                else if (!owned) render('elsewhere', 'Cuộc gọi đang mở ở cửa sổ khác. Nếu cửa sổ đó đã đóng, hãy kết thúc và gọi lại.');
                else if (peer?.connectionState === 'connected') {
                    render('active', 'Đã kết nối · Hãy chào nhau nhé');
                    if (!connectedSent) { send('connected', {callId: call.callId}); connectedSent = true; }
                } else {
                    render('reconnecting', 'Đang khôi phục kết nối…');
                    enqueue(() => offerOrRecover());
                }
            } catch (error) { if (live(token) && (call || host)) report(error); }
        }
        async function offerOrRecover() {
            if (call?.callerId === userId) await offer(epoch, true);
        }
        async function ensureReady() {
            if (!userId) {
                const me = await App.api('/api/auth/me');
                userId = me.userId;
            }
            client = await App.connectRealtime();
            if (!client?.connected) throw new Error('Chưa kết nối được cuộc gọi. Kiểm tra mạng rồi bấm gọi lại.');
        }
        async function startCall(callType) {
            if (!matchId || !['VOICE', 'VIDEO'].includes(callType)) return;
            if (startBusy || call) return;
            startBusy = true;
            begin({matchId, callType, callerId: userId}, true);
            const token = epoch;
            render('preparing', 'Đang kết nối cuộc gọi…'); panel.focus();
            try {
                await ensureReady();
                if (!live(token)) return;
                identify({callerId: userId});
                render('preparing', callType === 'VIDEO'
                    ? 'Cho phép microphone và camera để gọi video…'
                    : 'Cho phép microphone để gọi thoại…');
                const matches = await App.api('/api/matches');
                if (!live(token)) return;
                const partner = matches.find((value) => value.id === matchId);
                if (!partner) throw new Error('Kết nối này không còn hoạt động.');
                identify({calleeId: partner.otherUserId}); profile(call);
                if (!await getMedia(callType === 'VIDEO', token) || !live(token)) return;
                render('preparing', 'Đang gửi yêu cầu gọi…');
                const data = await post('/api/calls', {matchId, clientRequestId: App.requestId(), callType});
                if (!live(token)) { await command('end', data); return; }
                // Events may have already advanced the call while this response was in flight.
                if (!call.callId) identify(data);
                if (state === 'preparing') render('outgoing', 'Đang đổ chuông · Chờ trả lời…');
            } catch (error) { await fail(error, token); }
            finally { if (live(token)) { startBusy = false; render(state); } }
        }
        starts.forEach((item) => item.addEventListener('click', () => startCall(item.dataset.startCall)));
        document.addEventListener('app:start-call', ({detail}) => { if (detail.matchId === matchId) startCall(detail.callType); });
        button('accept').addEventListener('click', async () => {
            if (!call || actionBusy || state !== 'incoming') return;
            const token = epoch;
            actionBusy = true; owned = true;
            render('preparing', 'Đang chuẩn bị thiết bị · Cho phép truy cập để trả lời');
            try {
                if (!await getMedia(call.callType === 'VIDEO', token) || !live(token)) return;
                acceptingRequest = true;
                const data = await command('accept');
                if (!live(token)) return;
                identify(data);
                if (state !== 'active') render('connecting', 'Đang kết nối âm thanh…');
            } catch (error) {
                if (live(token) && error.status === 409) {
                    // Losing an accept race must never hang up the winning tab's call.
                    cleanup(); owned = false; actionBusy = false;
                    render('elsewhere', 'Cuộc gọi đã được xử lý ở một cửa sổ khác.');
                    await synchronize();
                } else await fail(error, token);
            }
            finally { if (live(token)) { actionBusy = false; render(state); } }
        });
        button('reject').addEventListener('click', async () => {
            if (!call || actionBusy) return;
            const token = epoch; actionBusy = true; render(state);
            try { const result = await command('reject'); if (live(token)) { finish('Bạn đã từ chối cuộc gọi.'); finishedSummary(result); } }
            catch (error) { if (live(token)) { actionBusy = false; render(state); report(error); } }
        });
        button('end').addEventListener('click', stop);
        button('mute').addEventListener('click', () => {
            mic = !mic; stream?.getAudioTracks().forEach((track) => { track.enabled = mic; });
            button('mute').setAttribute('aria-pressed', String(!mic));
            button('mute').querySelector('span').textContent = mic ? 'Tắt mic' : 'Bật mic';
        });
        button('camera').addEventListener('click', () => {
            camera = !camera; stream?.getVideoTracks().forEach((track) => { track.enabled = camera; });
            button('camera').setAttribute('aria-pressed', String(!camera));
            button('camera').querySelector('span').textContent = camera ? 'Tắt camera' : 'Bật camera';
            $('.call-self').hidden = !camera;
        });
        button('speaker').addEventListener('click', () => {
            speaker = !speaker; remoteAudio.muted = remoteVideo.muted = !speaker;
            button('speaker').setAttribute('aria-pressed', String(!speaker));
            button('speaker').querySelector('span').textContent = speaker ? 'Tắt tiếng' : 'Bật tiếng';
        });
        button('play').addEventListener('click', playRemote);
        button('minimize').setAttribute('aria-controls', 'call-content');
        button('minimize').addEventListener('click', () => {
            const minimized = panel.classList.toggle('is-minimized');
            button('minimize').setAttribute('aria-expanded', String(!minimized));
            button('minimize').setAttribute('aria-label', minimized ? 'Mở rộng cuộc gọi' : 'Thu gọn cuộc gọi');
        });
        button('close').addEventListener('click', () => {
            panel.hidden = true; previousFocus?.focus();
        });
        panel.addEventListener('keydown', (event) => {
            if (event.key === 'Escape' && !panel.classList.contains('is-minimized')) button('minimize').click();
        });
        document.addEventListener('app:call', ({detail}) => receive(detail));
        document.addEventListener('app:realtime-close', () => {
            if (call && owned && state !== 'preparing') render(state, 'Mất kết nối tín hiệu · Đang kết nối lại…');
            else render(state);
        });
        document.addEventListener('app:realtime-ready', () => {
            ensureReady().then(() => { render(state); return synchronize(); }).catch(report);
        });
        window.addEventListener('pagehide', () => {
            const target = call;
            if (owned && target?.callId) command('end', target, {keepalive: true}).catch(() => {});
            cleanup();
        });
        render('idle');
        (async () => {
            try {
                await ensureReady();
                render(state);
                await synchronize();
            } catch (error) {
                if (host) report(error);
                render(state);
            }
        })();
    }
})();

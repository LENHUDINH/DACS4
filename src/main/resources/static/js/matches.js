document.addEventListener('DOMContentLoaded', () => {
    const root = document.querySelector('[data-match-list]');
    const problem = document.querySelector('[data-page-error]');
    const dialog = document.querySelector('[data-unmatch-dialog]');
    const banner = document.querySelector('[data-undo-banner]');
    const statusSelect = document.querySelector('#matchStatus');
    const sourceSelect = document.querySelector('#matchSource');
    let view = new URLSearchParams(location.search).get('view') === 'history' ? 'history' : 'active';
    let page = 0, revision = 0, pending = false, pendingMatch = null, undoMatch = null, refreshTimer;
    let undoSeconds = 600;
    const online = new Set();
    const date = value => value ? new Date(value).toLocaleString('vi-VN', {dateStyle:'medium', timeStyle:'short'}) : '—';
    const button = (label, style, handler) => {
        const el = App.node('button', label, `btn btn-sm ${style}`); el.type = 'button'; el.addEventListener('click', handler); return el;
    };
    const duration = seconds => seconds >= 86400 ? `${Math.round(seconds / 86400)} ngày` : seconds >= 3600 ? `${Math.round(seconds / 3600)} giờ` : `${Math.round(seconds / 60)} phút`;
    function renderView() {
        document.querySelectorAll('[data-match-view]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.matchView === view)));
        document.querySelector('[data-status-filter-wrap]').hidden = view !== 'history';
        document.querySelector('[data-history-help]').hidden = view !== 'history';
    }
    function countdown() {
        document.querySelectorAll('[data-undo-until]').forEach(el=>{
            const seconds = Math.max(0, Math.ceil((Date.parse(el.dataset.undoUntil) - Date.now()) / 1000));
            const label = seconds > 0 ? `Còn ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2,'0')} để hoàn tác` : 'Đã hết thời gian hoàn tác';
            el.textContent = label;
            const scope = el.closest('[data-undo-scope]');
            if (scope) scope.querySelectorAll('[data-restore]').forEach(btn=>{ btn.disabled = pending || seconds === 0; });
        });
        if (undoMatch) {
            const expired = Date.parse(undoMatch.undoUntil) <= Date.now();
            document.querySelector('[data-quick-undo]').disabled = pending || expired;
            document.querySelector('[data-undo-description]').textContent = expired ? 'Đã hết thời gian hoàn tác. Bạn vẫn có thể xem trong Lịch sử ghép đôi.' : `Có thể hoàn tác đến ${date(undoMatch.undoUntil)}. Tin nhắn cũ vẫn được giữ.`;
        }
    }
    function showUndo(match) {
        undoMatch = match.canUndo ? match : null;
        banner.hidden = !undoMatch; countdown();
    }
    async function mutate(match, restore) {
        if (pending) return;
        pending = true; App.clearProblem(problem); countdown();
        root.querySelectorAll('[data-mutation]').forEach(el=>el.disabled = true);
        try {
            const result = await App.api(`/api/matches/${match.id}${restore ? '/restore' : ''}`, {method: restore ? 'POST' : 'DELETE'});
            if (restore) {
                if (undoMatch?.id === match.id) { undoMatch = null; banner.hidden = true; }
                App.toast('Đã khôi phục kết nối. Bạn có thể tiếp tục cuộc trò chuyện cũ.', 'success');
            } else showUndo(result);
            await load();
        } catch (error) {
            App.renderProblem(problem,error);
            if (restore && undoMatch?.id === match.id) { undoMatch = null; banner.hidden = true; }
            await load();
        } finally { pending = false; root.querySelectorAll('[data-mutation]').forEach(el=>el.disabled = false); countdown(); }
    }
    function timeline(match) {
        const details = App.node('details', undefined, 'connection-timeline');
        details.append(App.node('summary', 'Các mốc kết nối'));
        const list = App.node('ol', undefined, 'connection-events');
        const original = App.node('li'); original.append(App.node('strong','Bắt đầu kết nối'),App.node('time',date(match.createdAt),'d-block small text-secondary'));
        list.append(original); details.append(list);
        const controls = App.node('div');details.append(controls);
        let nextPage = 0, loaded = false, loading = false;
        async function fetchEvents() {
            if (loading) return; loading = true;
            controls.replaceChildren(App.node('span','Đang tải…','small text-secondary'));
            try {
                const response = await App.api(`/api/matches/${match.id}/activities?page=${nextPage}`);
                response.items.forEach(event=>{
                    const item = App.node('li');
                    const labels = {UNMATCHED: event.byMe ? 'Bạn đã hủy kết nối' : 'Người kia đã hủy kết nối', RESTORED: event.byMe ? 'Bạn đã hoàn tác hủy kết nối' : 'Kết nối đã được khôi phục', BLOCKED: 'Kết nối không khả dụng', UNDO_REVOKED: 'Hai bên đã hủy — không thể hoàn tác'};
                    item.append(App.node('strong',labels[event.kind] || 'Cập nhật kết nối'),App.node('time',date(event.createdAt),'d-block small text-secondary'));
                    list.insertBefore(item,original);
                });
                loaded = true; nextPage++;controls.replaceChildren();
                if(response.hasNext) controls.append(button('Xem thêm hoạt động','btn-outline-secondary',fetchEvents));
                else if (!response.items.length && nextPage === 1) controls.append(App.node('p','Chưa có thay đổi nào được ghi nhận từ khi tính năng lịch sử được bật.','small text-secondary mt-2'));
            } catch(error) { controls.replaceChildren(App.node('p',error.message,'small text-danger'),button('Thử lại','btn-outline-secondary',fetchEvents)); }
            finally { loading = false; }
        }
        details.addEventListener('toggle',()=>{ if(details.open && !loaded) fetchEvents(); });
        return details;
    }
    function renderCard(match,profile) {
        const column = App.node('div',undefined,'col-12 col-md-6 col-xl-4');
        const card = App.node('article',undefined,'card app-card h-100 connection-card'); card.dataset.matchId=match.id;card.dataset.undoScope='';
        const body = App.node('div',undefined,'card-body d-flex flex-column p-4');
        const header = App.node('div',undefined,'d-flex align-items-center gap-3 mb-3');
        const avatar = App.node('img',undefined,'profile-photo-small mb-0');avatar.src=profile?.images?.[0]?.url || '/images/profile-placeholder.svg';avatar.alt='';avatar.loading='lazy';
        const title = App.node('div');title.append(App.node('h2',profile?.fullName || (match.canViewProfile ? 'Người bạn đã kết nối' : 'Kết nối không khả dụng'),'h5 mb-1'));
        const state = !match.canViewProfile ? 'Không khả dụng' : match.status === 'ACTIVE' ? 'Đang kết nối' : 'Đã hủy kết nối';
        title.append(App.node('span',state,`connection-state ${match.status === 'ACTIVE' && match.canViewProfile ? 'is-active' : ''}`));header.append(avatar,title);body.append(header);
        body.append(App.node('p',match.source === 'RANDOM' ? '✧ Ghép ngẫu nhiên' : '♡ Cùng thích nhau','small text-rose mb-2'));
        body.append(App.node('p',`Kết nối từ ${date(match.createdAt)}`,'small text-secondary mb-2'));
        if (match.endedAt) body.append(App.node('p',`${match.endedByMe ? 'Bạn đã hủy' : 'Kết nối đã đóng'} · ${date(match.endedAt)}`,'small text-secondary mb-2'));
        if (match.status === 'ACTIVE' && match.canViewProfile) {
            const presence=App.node('span',online.has(match.otherUserId)?'Đang trực tuyến':'Ngoại tuyến','small text-secondary mb-3');presence.dataset.presenceLabel=match.otherUserId;body.append(presence);
        }
        const actions = App.node('div',undefined,'d-flex flex-wrap gap-2 mt-auto pt-2');
        if (match.status === 'ACTIVE' && match.canViewProfile) {
            const chat=App.node('a','Nhắn tin','btn btn-sm btn-rose');chat.href=`/chat/${match.id}`;actions.append(chat);
            const cancel=button('Hủy kết nối','btn-outline-secondary',()=>{pendingMatch=match;dialog.returnValue='cancel';document.querySelector('#unmatch-description').textContent=`Cuộc trò chuyện sẽ tạm đóng. Chỉ bạn có thể hoàn tác trong ${duration(undoSeconds)}, nếu người kia chưa hủy hoặc chặn.`;dialog.showModal();});cancel.dataset.mutation='';actions.append(cancel);
        } else if (match.canUndo) {
            const restore=button('Hoàn tác hủy','btn-rose',()=>mutate(match,true));restore.dataset.restore='';restore.dataset.mutation='';actions.append(restore);
            const hint=App.node('p',undefined,'small text-rose mb-2');hint.dataset.undoUntil=match.undoUntil;body.append(hint);
        } else if(match.status !== 'ACTIVE') body.append(App.node('p',match.undoReason,'small text-secondary mb-2'));
        if (match.canViewProfile) { const link=App.node('a','Xem hồ sơ','btn btn-sm btn-outline-secondary');link.href=`/profiles/${match.otherUserId}`;actions.append(link); }
        if (match.status === 'ACTIVE' && match.canViewProfile) { const mapLink=App.node('a','Bản đồ','btn btn-sm btn-outline-secondary');mapLink.href=`/map/${match.id}`;actions.append(mapLink); }
        body.append(actions);
        if(view==='history') body.append(timeline(match));
        card.append(body);column.append(card);return column;
    }
    async function load() {
        const request = ++revision;renderView();root.setAttribute('aria-busy','true');
        const params=new URLSearchParams({page:String(page),size:'12'});
        const status=view==='active'?'ACTIVE':statusSelect.value;
        if(status)params.set('status',status);if(sourceSelect.value)params.set('source',sourceSelect.value);
        try {
            const response=await App.api(`/api/matches/history?${params}`);
            const profiles=new Map();
            for(let i=0;i<response.items.length;i+=4) await Promise.all(response.items.slice(i,i+4).filter(m=>m.canViewProfile).map(async m=>{try{profiles.set(m.otherUserId,await App.api(`/api/profiles/${m.otherUserId}`));}catch(_){}}));
            if(request!==revision)return;
            if(!response.items.length && page>0){page--;return load();}
            undoSeconds=response.undoWindowSeconds;document.querySelector('[data-undo-window]').textContent=duration(undoSeconds);
            root.replaceChildren();response.items.forEach(match=>root.append(renderCard(match,profiles.get(match.otherUserId))));
            if(!response.items.length) App.emptyState(root,view==='history'?'Chưa có kết nối trong mục này.':'Một cuộc gặp mới đang chờ.',view==='history'?'Thử thay đổi bộ lọc để xem các kết nối khác.':'Khám phá hồ sơ hoặc thử ghép đôi ngẫu nhiên để bắt đầu.','/discovery','Khám phá mọi người');
            document.querySelector('[data-match-count]').textContent=`${response.total} kết nối${view==='history'?' trong lịch sử':''}`;
            document.querySelector('[data-match-page]').textContent=`Trang ${page+1}`;
            document.querySelector('[data-match-prev]').disabled=page===0;document.querySelector('[data-match-next]').disabled=!response.hasNext;
            window.HGMotion?.observe(root);countdown();
        }catch(error){if(request===revision)App.renderProblem(problem,error);}
        finally{if(request===revision)root.setAttribute('aria-busy','false');}
    }
    dialog.addEventListener('close',()=>{if(dialog.returnValue==='confirm' && pendingMatch)mutate(pendingMatch,false);pendingMatch=null;});
    document.querySelectorAll('[data-match-view]').forEach(el=>el.addEventListener('click',()=>{view=el.dataset.matchView;page=0;const url=new URL(location.href);url.searchParams.set('view',view);history.pushState(null,'',url);App.clearProblem(problem);load();}));
    addEventListener('popstate',()=>{view=new URLSearchParams(location.search).get('view')==='history'?'history':'active';page=0;load();});
    [statusSelect,sourceSelect].forEach(el=>el.addEventListener('change',()=>{page=0;load();}));
    document.querySelector('[data-match-prev]').addEventListener('click',()=>{page=Math.max(0,page-1);load();});
    document.querySelector('[data-match-next]').addEventListener('click',()=>{page++;load();});
    document.querySelector('[data-quick-undo]').addEventListener('click',()=>{if(undoMatch)mutate(undoMatch,true);});
    document.querySelector('[data-dismiss-undo]').addEventListener('click',()=>{banner.hidden=true;undoMatch=null;});
    function refresh(){clearTimeout(refreshTimer);refreshTimer=setTimeout(()=>{if(!pending && !dialog.open && !document.hidden)load();},200);}
    document.addEventListener('app:match-state',refresh);addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    App.api('/api/presence/matches').then(data=>{data.onlineUserIds.forEach(id=>online.add(id));document.querySelectorAll('[data-presence-label]').forEach(el=>el.textContent=online.has(Number(el.dataset.presenceLabel))?'Đang trực tuyến':'Ngoại tuyến');}).catch(()=>{});
    App.subscribe('/user/queue/presence',frame=>{const event=JSON.parse(frame.body);if(event.online)online.add(event.userId);else online.delete(event.userId);document.querySelectorAll('[data-presence-label]').forEach(el=>{if(Number(el.dataset.presenceLabel)===event.userId)el.textContent=event.online?'Đang trực tuyến':'Ngoại tuyến';});});
    const timer=setInterval(countdown,1000);addEventListener('pagehide',()=>{clearInterval(timer);clearTimeout(refreshTimer);});
    load();
});

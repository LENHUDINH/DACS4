/* Fictional, browser-only demo. No account, transport, storage or App dependencies. */
(() => {
    'use strict';
    const root = document.querySelector('[data-landing-demo]');
    if (!root) return;
    const people = [
        {name: 'Mai, 25', initial: 'M', palette: 'mint', bio: 'Thích cà phê chậm, những bức ảnh film và đi dạo lúc chiều muộn.', interests: ['Cà phê', 'Nhiếp ảnh', 'Đi dạo'], hello: 'Chào bạn! Quán cà phê bạn thích nhất có gì đặc biệt?', reply: 'Nghe thú vị quá! Mình thích những góc nhỏ yên tĩnh, đủ để ngồi kể chuyện một lúc.'},
        {name: 'Linh, 26', initial: 'L', palette: 'lilac', bio: 'Hay mang theo một cuốn sách. Cuối tuần tìm một triển lãm nhỏ hoặc một bài hát mới.', interests: ['Đọc sách', 'Nghệ thuật', 'Âm nhạc'], hello: 'Chào bạn! Gần đây có cuốn sách hay bài hát nào bạn muốn chia sẻ?', reply: 'Mình sẽ thử tìm xem! Những điều nhỏ như vậy cũng là một cách dễ thương để hiểu nhau.'},
        {name: 'An, 27', initial: 'A', palette: 'peach', bio: 'Thích nấu một bữa ngon, đi bộ khám phá thành phố và lên kế hoạch cho chuyến đi tiếp theo.', interests: ['Nấu ăn', 'Du lịch', 'Đi bộ'], hello: 'Chào bạn! Nếu có một ngày rảnh, bạn muốn đi đâu?', reply: 'Đó có thể là một chuyến đi rất vui. Mình sẽ bắt đầu bằng một quán ăn ngon trên đường!'}
    ];
    const find = selector => root.querySelector(selector);
    const deck = find('[data-demo-deck]');
    const profile = find('[data-demo-profile]');
    const chat = find('[data-demo-chat]');
    const finish = find('[data-demo-finish]');
    const status = find('[data-demo-status]');
    const messages = find('[data-demo-messages]');
    const input = find('#demo-message');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0;
    let mode = 'profile';
    let drag = null;
    let frame = 0;
    let replies = 0;
    const motionReduced = () => reduced.matches || document.documentElement.dataset.motion === 'reduced';

    function cancelDrag() {
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        const previous = drag;
        drag = null;
        if (previous && profile.hasPointerCapture?.(previous.id)) profile.releasePointerCapture(previous.id);
        profile.style.transform = '';
    }
    function appendMessage(text, own = false) {
        const element = document.createElement('p');
        element.className = `demo-message${own ? ' demo-message-own' : ''}`;
        element.textContent = text;
        messages.append(element);
        // Keep a long interactive session small, and leave room for the local answer.
        while (messages.childElementCount > 14) messages.firstElementChild.remove();
        messages.scrollTop = messages.scrollHeight;
        window.HGMotion?.reveal(element, 0, 220);
    }
    function render(focus = false) {
        cancelDrag();
        mode = index < people.length ? 'profile' : 'finish';
        deck.hidden = mode !== 'profile';
        chat.hidden = true;
        finish.hidden = mode !== 'finish';
        find('[data-demo-counter]').textContent = `${Math.min(index + 1, people.length)} / ${people.length}`;
        if (mode === 'finish') {
            status.textContent = 'Bạn đã xem hết 3 hồ sơ hư cấu. Có thể chọn Thử lại.';
            window.HGMotion?.reveal(finish, 0, 240);
            if (focus) finish.querySelector('a').focus({preventScroll: true});
            return;
        }
        const person = people[index];
        find('[data-demo-name]').textContent = person.name;
        find('[data-demo-bio]').textContent = person.bio;
        const portrait = find('[data-demo-portrait]');
        portrait.className = `demo-portrait portrait-${person.palette}`;
        portrait.querySelector('.demo-avatar').textContent = person.initial;
        const tags = find('[data-demo-interests]');
        tags.replaceChildren(...person.interests.map(text => {
            const tag = document.createElement('span'); tag.textContent = text; return tag;
        }));
        status.textContent = `${person.name} là nhân vật hư cấu. Chọn Thích để thử chat.`;
        window.HGMotion?.reveal(profile, 0, 240);
        if (focus) profile.focus({preventScroll: true});
    }
    function choose(like) {
        if (mode !== 'profile') return;
        cancelDrag();
        if (!like) { index++; render(true); return; }
        mode = 'chat';
        deck.hidden = true;
        chat.hidden = false;
        replies = 0;
        input.value = '';
        messages.replaceChildren();
        appendMessage(people[index].hello);
        status.textContent = `Đã kết nối với ${people[index].name} trong bản minh họa. Tin nhắn chỉ hiển thị tại đây.`;
        window.HGMotion?.loveBurst(find('.demo-match-banner'), 6);
        window.HGMotion?.reveal(chat, 0, 280);
        find('#demo-chat-title').focus({preventScroll: true});
    }
    root.querySelectorAll('[data-demo-like], [data-demo-pass], [data-demo-reset]').forEach(button => { button.disabled = false; });
    find('[data-demo-like]').addEventListener('click', () => choose(true));
    find('[data-demo-pass]').addEventListener('click', () => choose(false));
    find('[data-demo-next]').addEventListener('click', () => { if (mode === 'chat') { index++; render(true); } });
    find('[data-demo-reset]').addEventListener('click', () => { index = 0; input.value = ''; messages.replaceChildren(); render(true); });
    find('[data-demo-form]').addEventListener('submit', event => {
        event.preventDefault();
        if (mode !== 'chat') return;
        const text = input.value.trim();
        if (!text || text.length > 200) return;
        appendMessage(text, true);
        input.value = '';
        appendMessage(replies++ === 0 ? people[index].reply : 'Đây là câu trả lời được viết sẵn cho bản minh họa. Khi có tài khoản, bạn sẽ trò chuyện với người dùng thật.');
    });
    profile.addEventListener('keydown', event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        choose(event.key === 'ArrowRight');
    });
    profile.addEventListener('pointerdown', event => {
        if (mode !== 'profile' || event.button !== 0 || event.isPrimary === false || document.hidden) return;
        cancelDrag();
        drag = {id: event.pointerId, startX: event.clientX, startY: event.clientY, x: 0, y: 0};
    });
    profile.addEventListener('pointermove', event => {
        if (!drag || drag.id !== event.pointerId) return;
        drag.x = event.clientX - drag.startX;
        drag.y = event.clientY - drag.startY;
        // Vertical intent belongs to page scrolling; don't consume the gesture.
        if (Math.abs(drag.y) > 24 && Math.abs(drag.y) > Math.abs(drag.x)) { cancelDrag(); return; }
        if (Math.abs(drag.x) > 12 && !profile.hasPointerCapture?.(drag.id)) profile.setPointerCapture?.(drag.id);
        if (frame || motionReduced()) return;
        frame = requestAnimationFrame(() => {
            frame = 0;
            if (!drag || document.hidden) return;
            const offset = Math.max(-130, Math.min(130, drag.x));
            profile.style.transform = `translateX(${offset}px) rotate(${offset / 25}deg)`;
        });
    }, {passive: true});
    profile.addEventListener('pointerup', event => {
        if (!drag || drag.id !== event.pointerId) return;
        const x = event.clientX - drag.startX;
        const y = event.clientY - drag.startY;
        cancelDrag();
        if (Math.abs(x) >= 65 && Math.abs(x) > Math.abs(y) * 1.3) choose(x > 0);
    });
    profile.addEventListener('pointercancel', cancelDrag);
    profile.addEventListener('lostpointercapture', cancelDrag);
    document.addEventListener('visibilitychange', cancelDrag);
    document.addEventListener('hg:motion-change', cancelDrag);
    reduced.addEventListener('change', cancelDrag);
    addEventListener('pagehide', cancelDrag);
    // Native links and history do not need interception, timers, scroll locks or overlays.
    document.querySelectorAll('.landing-mobile-menu a').forEach(link => link.addEventListener('click', () => {
        link.closest('details').open = false;
    }));
    render();
})();

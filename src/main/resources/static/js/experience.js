/* Small reading aids for long pages; no network, realtime, or continuous animation loop. */
(() => {
    'use strict';
    function mount() {
        const main = document.querySelector('main');
        if (!main || document.querySelector('.chat-shell, .call-panel-page') || location.pathname.startsWith('/call/')) return;
        const progress = document.createElement('div');
        progress.className = 'reading-progress';
        progress.setAttribute('aria-hidden', 'true');
        const button = document.createElement('button');
        button.className = 'scroll-top';
        button.type = 'button';
        button.dataset.scrollTop = '';
        button.setAttribute('aria-label', 'Về đầu trang');
        button.title = 'Về đầu trang';
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('aria-hidden', 'true');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'm6 12 6-6 6 6M12 6v13');
        icon.append(path); button.append(icon);
        button.hidden = true;
        document.body.append(progress, button);
        let frame = 0;
        let suspended = false;
        function paint() {
            frame = 0;
            const distance = Math.max(0, document.documentElement.scrollHeight - innerHeight);
            const fraction = distance ? Math.min(1, Math.max(0, scrollY / distance)) : 0;
            progress.style.transform = `scaleX(${fraction.toFixed(4)})`;
            button.hidden = scrollY < Math.max(500, innerHeight * .7) || !distance;
        }
        function schedule() {
            if (!frame && !suspended && !document.hidden) frame = requestAnimationFrame(paint);
        }
        function pause() { if (frame) cancelAnimationFrame(frame); frame = 0; }
        button.addEventListener('click', () => {
            // Return keyboard focus to content before the button disappears on scroll.
            if (!main.id) main.id = 'main-content';
            const temporaryFocus = !main.hasAttribute('tabindex');
            if (temporaryFocus) {
                main.setAttribute('tabindex', '-1');
                main.addEventListener('blur', () => main.removeAttribute('tabindex'), {once: true});
            }
            main.focus({preventScroll: true});
            const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduced';
            window.scrollTo({top: 0, behavior: reduced ? 'instant' : 'smooth'});
        });
        addEventListener('scroll', schedule, {passive: true});
        addEventListener('resize', schedule, {passive: true});
        addEventListener('pagehide', () => { suspended = true; pause(); });
        addEventListener('pageshow', () => { suspended = false; schedule(); });
        document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); else schedule(); });
        schedule();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, {once: true});
    else mount();
})();

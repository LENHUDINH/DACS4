/* Hẹn Gặp motion: progressive enhancement; content is visible without JavaScript. */
(() => {
    'use strict';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    const running = new Set();
    const seen = new WeakSet();
    let nativeTransition = false;
    let observer;

    /** OS preference or the in-app "reduce motion" setting. */
    function motionReduced() {
        return reduced.matches || document.documentElement.dataset.motion === 'reduced';
    }

    function reveal(element, delay = 0, duration = 340) {
        if (!element || reduced.matches || document.hidden || typeof element.animate !== 'function') return;
        // Individual translate leaves transform available for hover and swipe interactions.
        const animation = element.animate([
            {opacity: 0, translate: '0 10px'}, {opacity: 1, translate: '0 0'}
        ], {duration, delay, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards'});
        running.add(animation);
        animation.finished.catch(() => {}).finally(() => running.delete(animation));
    }

    const burstTimes = new WeakMap();
    function loveBurst(target, count = 9) {
        if (!target?.isConnected || typeof target.animate !== 'function' || reduced.matches || document.hidden || location.pathname.startsWith('/call/')) return;
        const rect = target.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > innerHeight || !rect.width || !rect.height) return;
        const now = performance.now();
        if (now - (burstTimes.get(target) ?? -1000) < 700) return;
        burstTimes.set(target, now);
        let layer = document.querySelector('.love-particles');
        if (!layer) {
            layer = document.createElement('div'); layer.className = 'love-particles';
            layer.setAttribute('aria-hidden', 'true'); document.body.append(layer);
        }
        const limit = finePointer.matches ? 24 : 12;
        const amount = Math.min(count, finePointer.matches ? 12 : 7, limit - layer.childElementCount);
        const x = Math.max(20, Math.min(innerWidth - 20, rect.left + rect.width / 2));
        const y = Math.max(20, Math.min(innerHeight - 20, rect.top + rect.height / 2));
        for (let i = 0; i < amount; i++) {
            const particle = document.createElement('span');
            particle.className = 'love-particle'; particle.textContent = ['♥', '♡', '✧'][i % 3];
            particle.style.left = `${x}px`; particle.style.top = `${y}px`;
            particle.style.setProperty('--particle-color', ['#bc4c71', '#db8295', '#ba795c'][i % 3]);
            particle.style.fontSize = `${14 + Math.random() * 12}px`;
            layer.append(particle);
            const dx = (Math.random() - .5) * 170;
            const dy = -55 - Math.random() * 95;
            const rotation = (Math.random() - .5) * 65;
            const animation = particle.animate([
                {transform: 'translate(-50%, -50%) scale(.35)', opacity: 0},
                {opacity: 1, offset: .16},
                {transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) rotate(${rotation}deg) scale(1.1)`, opacity: 0}
            ], {duration: 950 + Math.random() * 350, easing: 'cubic-bezier(.16, .65, .35, 1)', fill: 'both'});
            running.add(animation);
            animation.finished.catch(() => {}).finally(() => {
                running.delete(animation); particle.remove();
                if (!layer.childElementCount) layer.remove();
            });
        }
        if (!layer.childElementCount) layer.remove();
    }

    function observe(root = document) {
        const selector = '.step-card, .app-main > .app-card, .app-main > section.card, .auth-form-inner, [data-match-list] .card-hover, [data-match-list] .connection-card';
        const targets = [...root.querySelectorAll(selector)];
        if (root.matches?.(selector)) targets.unshift(root);
        targets.forEach((element) => {
            if (seen.has(element) || element.matches('.home-hero') || element.closest('.chat-shell, .swipe-deck')) return;
            seen.add(element);
            observer?.observe(element);
        });
    }

    function setupScenes() {
        const scenes = [...document.querySelectorAll('[data-connection-scene]')].map((element) => ({
            element, layers: [...element.querySelectorAll('[data-scene-depth]')], x: 0, y: 0
        }));
        if (!scenes.length) return;
        let frame = 0;
        let sceneObserver;
        if ('IntersectionObserver' in window) {
            sceneObserver = new IntersectionObserver(entries => {
                entries.forEach(entry => entry.target.classList.toggle('scene-in-view', entry.isIntersecting));
            }, {threshold: .05});
            scenes.forEach(scene => sceneObserver.observe(scene.element));
        }
        function visibility() {
            document.documentElement.classList.toggle('motion-paused', document.hidden);
        }
        document.addEventListener('visibilitychange', visibility);
        visibility();
        function paint() {
            frame = 0;
            for (const scene of scenes) {
                const rect = scene.element.getBoundingClientRect();
                const active = !reduced.matches && !document.hidden && rect.bottom > 0 && rect.top < innerHeight;
                const progress = active ? Math.max(0, Math.min(1, -rect.top / Math.max(rect.height, 1))) : 0;
                scene.element.style.setProperty('--scene-night', (progress * .72).toFixed(3));
                for (const layer of scene.layers) {
                    const depth = Number(layer.dataset.sceneDepth);
                    const scale = finePointer.matches ? 1 : .4;
                    const x = active ? scene.x * depth * 10 * scale : 0;
                    const y = active ? (scene.y * 7 + progress * -30) * depth * scale : 0;
                    layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
                }
            }
        }
        function schedule() { if (!frame) frame = requestAnimationFrame(paint); }
        for (const scene of scenes) {
            scene.element.addEventListener('pointermove', (event) => {
                if (!finePointer.matches || reduced.matches || event.pointerType === 'touch') return;
                const rect = scene.element.getBoundingClientRect();
                scene.x = (event.clientX - rect.left) / rect.width * 2 - 1;
                scene.y = (event.clientY - rect.top) / rect.height * 2 - 1;
                schedule();
            }, {passive: true});
            scene.element.addEventListener('pointerleave', () => { scene.x = scene.y = 0; schedule(); });
        }
        addEventListener('scroll', schedule, {passive: true});
        addEventListener('resize', schedule, {passive: true});
        addEventListener('pageshow', schedule);
        document.addEventListener('visibilitychange', schedule);
        reduced.addEventListener('change', schedule);
        finePointer.addEventListener('change', schedule);
        schedule();
    }

    // ---------- Love ambience: drifting hearts, hover hearts, pointer trail ----------
    function loveAmbience() {
        if (motionReduced() || document.querySelector('.love-bg')) return;
        const layer = document.createElement('div');
        layer.className = 'love-bg';
        layer.setAttribute('aria-hidden', 'true');
        const glyphs = ['♥', '♡', '❥', '✧'];
        const colors = ['#bc4c71', '#db8295', '#ba795c', '#e0a2b0'];
        const count = innerWidth < 640 ? 10 : innerWidth < 1100 ? 16 : 22;
        for (let i = 0; i < count; i++) {
            const heart = document.createElement('span');
            heart.className = 'love-heart';
            heart.textContent = glyphs[i % glyphs.length];
            heart.style.left = `${(Math.random() * 98).toFixed(2)}%`;
            heart.style.fontSize = `${(10 + Math.random() * 20).toFixed(1)}px`;
            heart.style.color = colors[i % colors.length];
            heart.style.setProperty('--peak', (0.10 + Math.random() * 0.24).toFixed(2));
            heart.style.setProperty('--sway', `${(Math.random() * 48 - 24).toFixed(0)}px`);
            heart.style.animationDuration = `${(14 + Math.random() * 16).toFixed(1)}s`;
            // A negative delay spreads the hearts mid-flight instead of stacking them at the bottom.
            heart.style.animationDelay = `-${(Math.random() * 26).toFixed(1)}s`;
            layer.append(heart);
        }
        document.body.append(layer);
        reduced.addEventListener('change', () => { if (reduced.matches) layer.remove(); });
    }

    const hoverTimes = new WeakMap();
    const HOVER_TARGETS = '.btn, .swipe-action, .theme-toggle, .nav-link, .mobile-nav a, .step-card';
    function hoverHearts() {
        if (motionReduced() || !finePointer.matches) return;
        document.addEventListener('pointerover', (event) => {
            const target = event.target.closest(HOVER_TARGETS);
            if (!target || !target.isConnected) return;
            const now = performance.now();
            if (now - (hoverTimes.get(target) ?? -1000) < 650) return;
            const rect = target.getBoundingClientRect();
            if (!rect.width || rect.height < 4 || rect.bottom < 0 || rect.top > innerHeight) return;
            hoverTimes.set(target, now);
            const colors = ['#bc4c71', '#db8295', '#ba795c'];
            for (let i = 0; i < 3; i++) {
                const heart = document.createElement('span');
                heart.className = 'hover-heart';
                heart.setAttribute('aria-hidden', 'true');
                heart.textContent = i % 2 ? '♡' : '♥';
                heart.style.left = `${(rect.left + rect.width * (0.15 + Math.random() * 0.7)).toFixed(1)}px`;
                heart.style.top = `${(rect.top + rect.height * 0.12).toFixed(1)}px`;
                heart.style.fontSize = `${(9 + Math.random() * 9).toFixed(1)}px`;
                heart.style.color = colors[i % colors.length];
                heart.style.setProperty('--dx', `${(Math.random() * 46 - 23).toFixed(0)}px`);
                heart.style.animationDelay = `${i * 85}ms`;
                document.body.append(heart);
                setTimeout(() => heart.remove(), 1500);
            }
        }, {passive: true});
    }

    let lastTrail = 0;
    function pointerTrail() {
        if (motionReduced() || !finePointer.matches) return;
        document.addEventListener('pointermove', (event) => {
            if (event.pointerType && event.pointerType !== 'mouse') return;
            const now = performance.now();
            if (now - lastTrail < 240) return;
            lastTrail = now;
            const heart = document.createElement('span');
            heart.className = 'pointer-heart';
            heart.setAttribute('aria-hidden', 'true');
            heart.textContent = '♥';
            heart.style.left = `${event.clientX}px`;
            heart.style.top = `${event.clientY}px`;
            heart.style.fontSize = `${(9 + Math.random() * 6).toFixed(1)}px`;
            document.body.append(heart);
            setTimeout(() => heart.remove(), 1100);
        }, {passive: true});
    }

    // Native document navigation preserves links, forms, browser history and scroll restoration.
    addEventListener('pagereveal', (event) => {
        if (!event.viewTransition) return;
        // A skipped/unsupported transition rejects ready; navigation still succeeds.
        event.viewTransition.ready.catch(() => {});
        if (reduced.matches || location.pathname.startsWith('/call/')) {
            event.viewTransition.skipTransition();
            return;
        }
        nativeTransition = true;
        event.viewTransition.finished.then(() => { nativeTransition = false; }, () => { nativeTransition = false; });
    });
    addEventListener('pageswap', (event) => {
        if (!event.viewTransition) return;
        // A skipped/unsupported transition rejects ready; navigation still succeeds.
        event.viewTransition.ready.catch(() => {});
        const destination = event.activation?.entry?.url;
        if (reduced.matches || location.pathname.startsWith('/call/') || (destination && new URL(destination).pathname.startsWith('/call/'))) {
            event.viewTransition.skipTransition();
        }
    });

    document.addEventListener('DOMContentLoaded', () => {
        const main = document.querySelector('main');
        if (main && !main.id) main.id = 'main-content';
        if ('IntersectionObserver' in window) {
            observer = new IntersectionObserver((entries) => {
                entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
                    observer.unobserve(entry.target);
                    if (!nativeTransition) reveal(entry.target, Math.min(index * 40, 120));
                });
            }, {threshold: .06});
            observe();
        }
        setupScenes();
        loveAmbience();
        hoverHearts();
        pointerTrail();
        if (location.pathname === '/home') {
            let timestamp = 0;
            try {
                timestamp = Number(sessionStorage.getItem('hg-login-welcome'));
                sessionStorage.removeItem('hg-login-welcome');
            } catch (_) { /* Storage is optional. */ }
            if (timestamp > 0 && Date.now() - timestamp >= 0 && Date.now() - timestamp < 120000) {
                const note = document.querySelector('[data-welcome-note]');
                if (note) { note.hidden = false; reveal(note, 0, 450); }
                const hero = document.querySelector('.home-hero');
                hero?.classList.add('is-welcoming');
                loveBurst(hero?.querySelector('.scene-heart'), 7);
                setTimeout(() => hero?.classList.remove('is-welcoming'), 850);
            }
        }
        document.addEventListener('pointerdown', (event) => {
            if (motionReduced() || event.button !== 0) return;
            const button = event.target.closest('.btn, .swipe-action');
            if (!button || button.matches(':disabled, .disabled, [aria-disabled="true"]')) return;
            const rect = button.getBoundingClientRect();
            const size = Math.max(rect.width, rect.height) * 2;
            const ink = document.createElement('span');
            ink.className = 'ripple-ink';
            ink.setAttribute('aria-hidden', 'true');
            Object.assign(ink.style, {width: `${size}px`, height: `${size}px`, left: `${event.clientX - rect.left - size / 2}px`, top: `${event.clientY - rect.top - size / 2}px`});
            button.append(ink);
            setTimeout(() => ink.remove(), 650);
        });
        document.addEventListener('app:notification', () => {
            document.querySelectorAll('[data-unread-count]:not([hidden])').forEach((badge) => reveal(badge, 0, 180));
        });
    });
    function cancelAnimations() { running.forEach((animation) => animation.cancel()); running.clear(); }
    reduced.addEventListener('change', () => { if (reduced.matches) cancelAnimations(); });
    // React to the in-app "reduce motion" switch from the Settings page.
    document.addEventListener('hg:motion-change', (event) => {
        if (event.detail && event.detail.reduced) {
            document.querySelector('.love-bg')?.remove();
            document.querySelectorAll('.hover-heart, .pointer-heart, .love-particle').forEach((el) => el.remove());
            cancelAnimations();
        } else {
            loveAmbience();
        }
    });
    addEventListener('pagehide', cancelAnimations);
    document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimations(); });
    window.HGMotion = {reveal, observe, loveBurst};
})();

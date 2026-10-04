/* Hẹn Gặp motion: progressive enhancement; content is visible without JavaScript. */
(() => {
    'use strict';
    if (window.HGMotion) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
    const running = new Set();
    const decorativeAnimations = new Set();
    const feedback = new Map();
    const presses = new Map();
    const reveals = new WeakMap();
    const seen = new WeakSet();
    let nativeTransition = false;
    let activeTransition;
    let observer;
    let suspended = false;
    let lastTrail = null;
    let lastBlankClick = -1000;
    let immersive = location.pathname === '/chat' || location.pathname.startsWith('/chat/')
        || location.pathname === '/call' || location.pathname.startsWith('/call/');
    const FEEDBACK_LIMIT = 24;
    const HEART_EXCLUSIONS = 'input, textarea, select, option, label, [contenteditable]:not([contenteditable="false"]), video, audio, iframe, canvas, .call-panel, .call-panel-page, [data-no-effects], [data-effects-toggle], [data-scroll-top], [data-logout], [data-unmatch], [data-block], [data-report], [data-revoke-others], [data-verify-revoke], [data-totp-disable], .connection-confirm';
    const CONTROL_TARGETS = 'button, a[href], [role="button"], .btn, .swipe-action';
    const MOTION = {enter: 280, reveal: 420, stagger: 55, ease: 'cubic-bezier(.22, 1, .36, 1)'};

    /** OS preference or the in-app "reduce motion" setting. */
    function motionReduced() {
        return reduced.matches || document.documentElement.dataset.motion === 'reduced';
    }

    function effectsAllowed() {
        return !motionReduced() && document.documentElement.dataset.effects !== 'off'
            && !document.hidden && !suspended && !location.pathname.startsWith('/call/');
    }

    function immersivePage() { return immersive; }

    function eventElement(event) { return event.target instanceof Element ? event.target : null; }
    function unavailable(control) { return control.matches(':disabled, .disabled, [aria-disabled="true"], [aria-busy="true"]'); }

    function removeFeedback(element) {
        const entry = feedback.get(element);
        if (entry) { clearTimeout(entry.timer); feedback.delete(element); }
        const parent = element.parentElement;
        element.remove();
        if (parent?.classList.contains('motion-heart-layer') && !parent.childElementCount) parent.remove();
    }

    function trackFeedback(element, duration, kind = 'heart') {
        if (feedback.size >= FEEDBACK_LIMIT) return false;
        feedback.set(element, {kind, timer: setTimeout(() => removeFeedback(element), duration)});
        return true;
    }

    function heartLayer() {
        let layer = document.querySelector('.motion-heart-layer');
        if (!layer) {
            layer = document.createElement('div');
            layer.className = 'motion-heart-layer';
            layer.setAttribute('aria-hidden', 'true');
            document.body.append(layer);
        }
        return layer;
    }

    function reveal(element, delay = 0, duration = MOTION.reveal) {
        if (!element || motionReduced() || document.hidden || suspended || typeof element.animate !== 'function') return;
        // Repeated realtime updates should replace a reveal, never stack on the same element.
        reveals.get(element)?.cancel();
        // Individual translate leaves transform available for hover and swipe interactions.
        const animation = element.animate([
            {opacity: 0, translate: '0 10px'}, {opacity: 1, translate: '0 0'}
        ], {duration, delay, easing: MOTION.ease, fill: 'backwards'});
        reveals.set(element, animation);
        running.add(animation);
        animation.finished.catch(() => {}).finally(() => {
            running.delete(animation);
            if (reveals.get(element) === animation) reveals.delete(element);
        });
    }

    const burstTimes = new WeakMap();
    function loveBurst(target, count = 9) {
        if (!target?.isConnected || typeof target.animate !== 'function' || !effectsAllowed()) return;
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
            decorativeAnimations.add(animation);
            animation.finished.catch(() => {}).finally(() => {
                running.delete(animation); decorativeAnimations.delete(animation); particle.remove();
                if (!layer.childElementCount) layer.remove();
            });
        }
        if (!layer.childElementCount) layer.remove();
    }

    function observe(root = document) {
        const selector = '[data-reveal], [data-reveal-group] > *, .step-card, .app-main > .app-card, .app-main > section.card, .auth-form-inner, [data-match-list] .card-hover, [data-match-list] .connection-card';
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
            element, layers: [...element.querySelectorAll('[data-scene-depth]')], pointer: null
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
        function paint() {
            frame = 0;
            // Read layout once before writing transforms, even when a page has several scenes.
            const bounds = scenes.map(scene => scene.element.getBoundingClientRect());
            for (const [index, scene] of scenes.entries()) {
                const rect = bounds[index];
                const active = !motionReduced() && !document.hidden && !suspended && rect.bottom > 0 && rect.top < innerHeight;
                const progress = active ? Math.max(0, Math.min(1, -rect.top / Math.max(rect.height, 1))) : 0;
                const pointerX = scene.pointer && rect.width ? (scene.pointer.x - rect.left) / rect.width * 2 - 1 : 0;
                const pointerY = scene.pointer && rect.height ? (scene.pointer.y - rect.top) / rect.height * 2 - 1 : 0;
                scene.element.style.setProperty('--scene-night', (progress * .72).toFixed(3));
                for (const layer of scene.layers) {
                    const depth = Number(layer.dataset.sceneDepth);
                    const scale = finePointer.matches ? 1 : scene.element.matches('.landing-hero-art') ? 0 : .4;
                    const x = active ? Math.max(-1, Math.min(1, pointerX)) * depth * 10 * scale : 0;
                    const y = active ? (Math.max(-1, Math.min(1, pointerY)) * 7 + progress * -30) * depth * scale : 0;
                    layer.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
                }
            }
        }
        function schedule() {
            // Landing artwork is static on touch; scrolling should not read its layout
            // or schedule transform writes when there is no parallax to draw.
            const movingScene = finePointer.matches || scenes.some(scene => !scene.element.matches('.landing-hero-art'));
            if (!frame && movingScene && !motionReduced() && !document.hidden && !suspended) frame = requestAnimationFrame(paint);
        }
        function preferenceChanged() {
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            scenes.forEach(scene => { scene.pointer = null; });
            if (!document.hidden && !suspended) paint();
        }
        for (const scene of scenes) {
            scene.element.addEventListener('pointermove', (event) => {
                if (!finePointer.matches || motionReduced() || document.hidden || suspended || event.pointerType === 'touch') return;
                // Coalesce pointer samples; layout is read once in the animation frame.
                scene.pointer = {x: event.clientX, y: event.clientY};
                schedule();
            }, {passive: true});
            scene.element.addEventListener('pointerleave', () => { scene.pointer = null; schedule(); });
        }
        addEventListener('scroll', schedule, {passive: true});
        addEventListener('resize', schedule, {passive: true});
        addEventListener('pageshow', schedule);
        document.addEventListener('visibilitychange', preferenceChanged);
        reduced.addEventListener('change', preferenceChanged);
        finePointer.addEventListener('change', preferenceChanged);
        document.addEventListener('hg:motion-change', preferenceChanged);
        addEventListener('pagehide', () => {
            if (frame) cancelAnimationFrame(frame);
            frame = 0;
            // A restored document must not reuse the pointer position from its old visit.
            scenes.forEach(scene => { scene.pointer = null; });
        });
        schedule();
    }

    // ---------- Love ambience: drifting hearts, hover hearts, pointer trail ----------
    function loveAmbience() {
        if (!document.body || !effectsAllowed() || document.querySelector('.love-bg')
                || document.querySelector('.landing-page, .chat-shell, .call-panel-page') || location.pathname.startsWith('/call/')) return;
        const layer = document.createElement('div');
        layer.className = 'love-bg';
        layer.setAttribute('aria-hidden', 'true');
        const glyphs = ['♥', '♡', '❥', '✧'];
        const colors = ['#bc4c71', '#db8295', '#ba795c', '#e0a2b0'];
        const count = !finePointer.matches || innerWidth < 640 ? 3 : innerWidth < 1100 ? 8 : 12;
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
    }

    const hoverTimes = new WeakMap();
    const HOVER_TARGETS = 'button, .btn, .swipe-action, .theme-toggle, .nav-link, .mobile-nav a, a.step-card, .landing-button';
    function hoverHearts() {
        document.addEventListener('pointerover', (event) => {
            if (!effectsAllowed() || !finePointer.matches || event.pointerType === 'touch' || immersivePage()) return;
            const target = eventElement(event)?.closest(HOVER_TARGETS);
            if (!target || !target.isConnected) return;
            const hoverCount = [...feedback.values()].filter(entry => entry.kind === 'hover').length;
            if (target.contains(event.relatedTarget) || unavailable(target) || target.closest(HEART_EXCLUSIONS)
                    || feedback.size >= FEEDBACK_LIMIT || hoverCount >= 12) return;
            const now = performance.now();
            if (now - (hoverTimes.get(target) ?? -1000) < 650) return;
            const rect = target.getBoundingClientRect();
            if (!rect.width || rect.height < 4 || rect.bottom < 0 || rect.top > innerHeight) return;
            hoverTimes.set(target, now);
            const colors = ['#bc4c71', '#db8295', '#ba795c'];
            const count = Math.min(3, 12 - hoverCount, FEEDBACK_LIMIT - feedback.size);
            for (let i = 0; i < count; i++) {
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
                trackFeedback(heart, 1500, 'hover');
                document.body.append(heart);
            }
        }, {passive: true});
    }

    function pointerTrail() {
        document.addEventListener('pointermove', (event) => {
            if (!effectsAllowed() || !finePointer.matches || event.buttons > 1 || getSelection()?.isCollapsed === false
                    || eventElement(event)?.closest(`${HEART_EXCLUSIONS}, :disabled, [aria-disabled="true"], [aria-busy="true"]`)) { lastTrail = null; return; }
            if (event.pointerType && event.pointerType !== 'mouse') return;
            const now = performance.now();
            if (lastTrail && (now - lastTrail.time < 110 || Math.hypot(event.clientX - lastTrail.x, event.clientY - lastTrail.y) < 14)) return;
            if (feedback.size >= FEEDBACK_LIMIT || [...feedback.values()].filter(entry => entry.kind === 'trail').length >= 8) return;
            lastTrail = {time: now, x: event.clientX, y: event.clientY};
            const heart = document.createElement('span');
            heart.className = 'pointer-heart';
            heart.setAttribute('aria-hidden', 'true');
            heart.textContent = '♥';
            heart.style.left = `${event.clientX}px`;
            heart.style.top = `${event.clientY}px`;
            heart.style.fontSize = `${(9 + Math.random() * 6).toFixed(1)}px`;
            trackFeedback(heart, 1100, 'trail');
            document.body.append(heart);
        }, {passive: true});
        document.addEventListener('pointerout', event => { if (!event.relatedTarget) lastTrail = null; }, {passive: true});
    }

    function clickHearts(event) {
        if (!effectsAllowed() || event.button !== 0 || !event.detail
                || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || getSelection()?.isCollapsed === false) return;
        const target = eventElement(event);
        // The overlay never captures events; links, text and controls keep native behavior.
        if (!target || target.closest(`${HEART_EXCLUSIONS}, :disabled, [aria-disabled="true"], [aria-busy="true"]`)) return;
        const now = performance.now();
        if (now - lastBlankClick < 220) return;
        lastBlankClick = now;
        const count = Math.min(finePointer.matches ? 6 : 3, FEEDBACK_LIMIT - feedback.size);
        if (!count) return;
        const layer = heartLayer();
        const x = Math.max(12, Math.min(innerWidth - 12, event.clientX));
        const y = Math.max(12, Math.min(innerHeight - 12, event.clientY));
        for (let i = 0; i < count; i++) {
            const heart = document.createElement('span');
            heart.className = 'motion-click-heart';
            heart.textContent = i % 3 === 1 ? '♡' : '♥';
            heart.setAttribute('aria-hidden', 'true');
            heart.style.left = `${x}px`; heart.style.top = `${y}px`;
            heart.style.setProperty('--heart-dx', `${Math.round((i - (count - 1) / 2) * 18 + (Math.random() - .5) * 12)}px`);
            heart.style.setProperty('--heart-dy', `${Math.round(-45 - Math.random() * 48)}px`);
            heart.style.setProperty('--heart-turn', `${Math.round((Math.random() - .5) * 45)}deg`);
            heart.style.setProperty('--heart-size', `${Math.round(13 + Math.random() * 8)}px`);
            heart.style.setProperty('--heart-delay', `${i * 28}ms`);
            heart.style.setProperty('--heart-duration', '900ms');
            trackFeedback(heart, 1200, 'click');
            layer.append(heart);
        }
    }

    function pressFeedback(control, point) {
        if (!control?.isConnected || unavailable(control) || motionReduced() || document.hidden || suspended) return;
        if (presses.size >= FEEDBACK_LIMIT && !presses.has(control)) {
            const first = presses.keys().next().value;
            clearTimeout(presses.get(first)); presses.delete(first); first.classList.remove('is-motion-pressed');
        }
        clearTimeout(presses.get(control));
        control.classList.add('is-motion-pressed');
        presses.set(control, setTimeout(() => { control.classList.remove('is-motion-pressed'); presses.delete(control); }, 240));
        if (!effectsAllowed() || !control.matches('.btn, .swipe-action') || control.closest(HEART_EXCLUSIONS) || immersivePage()) return;
        control.querySelectorAll('.ripple-ink').forEach(removeFeedback);
        if (feedback.size >= FEEDBACK_LIMIT) return;
        const rect = control.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height) * 2;
        if (!size) return;
        const ink = document.createElement('span');
        ink.className = 'ripple-ink';
        ink.setAttribute('aria-hidden', 'true');
        Object.assign(ink.style, {width: `${size}px`, height: `${size}px`, left: `${(point?.x ?? rect.left + rect.width / 2) - rect.left - size / 2}px`, top: `${(point?.y ?? rect.top + rect.height / 2) - rect.top - size / 2}px`});
        trackFeedback(ink, 650, 'ripple');
        control.append(ink);
    }

    function trackTransition(transition) {
        activeTransition = transition;
        // Skipping a transition rejects ready; never turn that into a navigation error.
        transition.ready.catch(() => {});
        const finished = () => {
            if (activeTransition !== transition) return;
            activeTransition = undefined;
            nativeTransition = false;
        };
        transition.finished.then(finished, finished);
    }
    function stopTransition() {
        activeTransition?.skipTransition();
        activeTransition = undefined;
        nativeTransition = false;
    }

    // Native document navigation preserves links, forms, browser history and scroll restoration.
    addEventListener('pagereveal', (event) => {
        if (!event.viewTransition) return;
        trackTransition(event.viewTransition);
        if (motionReduced() || document.hidden || location.pathname.startsWith('/call/')) {
            stopTransition();
            return;
        }
        nativeTransition = true;
    });
    addEventListener('pageswap', (event) => {
        if (!event.viewTransition) return;
        nativeTransition = false;
        trackTransition(event.viewTransition);
        const destination = event.activation?.entry?.url;
        if (motionReduced() || document.hidden || location.pathname.startsWith('/call/') || (destination && new URL(destination).pathname.startsWith('/call/'))) {
            stopTransition();
        }
    });

    document.addEventListener('DOMContentLoaded', () => {
        const tokens = getComputedStyle(document.documentElement);
        for (const key of ['enter', 'reveal', 'stagger']) {
            const value = parseFloat(tokens.getPropertyValue(`--motion-${key}`));
            if (Number.isFinite(value)) MOTION[key] = value;
        }
        MOTION.ease = tokens.getPropertyValue('--motion-ease').trim() || MOTION.ease;
        immersive = immersive || !!document.querySelector('.chat-shell, .call-panel-page');
        const main = document.querySelector('main');
        if (main && !main.id) main.id = 'main-content';
        if ('IntersectionObserver' in window) {
            observer = new IntersectionObserver((entries) => {
                entries.filter((entry) => entry.isIntersecting).forEach((entry, index) => {
                    observer.unobserve(entry.target);
                    entry.target.classList.add('motion-revealed');
                    const group = entry.target.parentElement;
                    const order = group?.hasAttribute('data-reveal-group') ? [...group.children].indexOf(entry.target) : index;
                    if (!nativeTransition) reveal(entry.target, Math.min(order * MOTION.stagger, 220));
                });
            }, {threshold: .06});
            observe();
        }
        // Native details keeps keyboard behavior and works without JavaScript.
        document.addEventListener('toggle', event => {
            if (event.target.matches?.('.landing-faq details[open]')) {
                const answer = event.target.querySelector('p');
                reveal(answer, 0, MOTION.enter);
            }
        }, true);
        setupScenes();
        syncMotionState();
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
            if (event.button !== 0) return;
            pressFeedback(eventElement(event)?.closest(CONTROL_TARGETS), {x: event.clientX, y: event.clientY});
        }, {passive: true});
        document.addEventListener('click', (event) => {
            const control = eventElement(event)?.closest(CONTROL_TARGETS);
            if (control) {
                // Keyboard and assistive activation receive the same accent as pointer taps.
                if (event.detail === 0) pressFeedback(control);
            }
            clickHearts(event);
        }, {passive: true});
        document.addEventListener('app:notification', () => {
            document.querySelectorAll('[data-unread-count]:not([hidden])').forEach((badge) => reveal(badge, 0, 180));
        });
    });
    function cancelAnimations() { running.forEach((animation) => animation.cancel()); running.clear(); }
    function clearDecorations() {
        [...feedback.keys()].forEach(removeFeedback);
        document.querySelectorAll('.hover-heart, .pointer-heart, .motion-heart-layer, .love-particles, .ripple-ink').forEach((el) => el.remove());
        decorativeAnimations.forEach(animation => { animation.cancel(); running.delete(animation); });
        decorativeAnimations.clear();
        lastTrail = null;
        lastBlankClick = -1000;
    }
    function clearFeedback() {
        clearDecorations();
        presses.forEach((timer, control) => { clearTimeout(timer); control.classList.remove('is-motion-pressed'); });
        presses.clear();
        cancelAnimations();
    }
    function syncMotionState() {
        document.documentElement.classList.toggle('motion-paused', document.hidden);
        if (motionReduced() || document.documentElement.dataset.effects === 'off') document.querySelector('.love-bg')?.remove();
        if (motionReduced() || document.hidden) {
            clearFeedback();
            // Outgoing documents become hidden as part of normal navigation. Let the
            // browser finish that transition, unless motion itself was reduced.
            if (motionReduced() || nativeTransition) stopTransition();
        } else if (document.documentElement.dataset.effects === 'off') {
            // Decorative preference never cancels content reveal or page navigation.
            clearDecorations();
        } else {
            loveAmbience();
        }
    }
    reduced.addEventListener('change', syncMotionState);
    // The same lifecycle covers OS preferences, the in-app setting and background tabs.
    document.addEventListener('hg:motion-change', syncMotionState);
    document.addEventListener('hg:effects-change', syncMotionState);
    document.addEventListener('visibilitychange', syncMotionState);
    finePointer.addEventListener('change', () => {
        [...feedback.entries()].filter(([, entry]) => entry.kind === 'trail' || entry.kind === 'hover').forEach(([element]) => removeFeedback(element));
        lastTrail = null;
    });
    addEventListener('pageshow', () => { suspended = false; syncMotionState(); });
    addEventListener('pagehide', () => {
        suspended = true;
        document.documentElement.classList.add('motion-paused');
        clearFeedback();
        // pagehide also accompanies cross-document View Transitions; cancelling the
        // outgoing transition here would disable the transition on every navigation.
        activeTransition = undefined;
        nativeTransition = false;
    });
    window.HGMotion = {reveal, observe, loveBurst};
})();

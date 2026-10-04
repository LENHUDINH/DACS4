/* Appearance bootstrap: theme, font size, and motion preference are applied before first
   paint so the page never flashes the wrong palette. External file so the
   Content-Security-Policy can keep script-src 'self'. */
(function () {
    'use strict';
    // One appearance controller per document, even if a fragment is included twice.
    if (window.HGAppearance) return;
    var THEME_KEY = 'hg-theme';          // 'light' | 'dark' | absent = follow system
    var FONT_KEY = 'hg-font';            // 'small' | 'large' | absent = normal
    var MOTION_KEY = 'hg-reduce-motion'; // '1' | absent
    var EFFECTS_KEY = 'hg-decorative-effects'; // 'off' | absent = enabled
    var STYLE_KEY = 'hg-motion-style'; // 'gentle' | absent = expressive

    function read(key, fallback) { try { return localStorage.getItem(key); } catch (_) { return fallback || null; } }
    function write(key, value) {
        try { if (value === null) { localStorage.removeItem(key); } else { localStorage.setItem(key, value); } } catch (_) { /* storage optional */ }
    }
    function normalizeTheme(mode) { return mode === 'dark' || mode === 'light' ? mode : null; }
    // Keep preferences usable even in private browsers that refuse localStorage.
    var theme = normalizeTheme(read(THEME_KEY));
    var font = read(FONT_KEY);
    var reduceMotion = read(MOTION_KEY) === '1';
    var effectsEnabled = read(EFFECTS_KEY) !== 'off';
    var motionStyle = read(STYLE_KEY) === 'gentle' ? 'gentle' : 'expressive';
    var systemMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    var systemTheme = window.matchMedia('(prefers-color-scheme: dark)');

    function applyTheme(mode) {
        var dark = mode === 'dark' || (!mode && systemTheme.matches);
        var resolved = dark ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', resolved);
        // Bootstrap's switches, selects and menu icons use their own theme attribute.
        document.documentElement.setAttribute('data-bs-theme', resolved);
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', dark ? '#171316' : '#922e46');
    }
    function applyFont(size) {
        if (size === 'small' || size === 'large') {
            document.documentElement.setAttribute('data-font', size);
        } else {
            document.documentElement.removeAttribute('data-font');
        }
    }
    function applyMotion(reduced) {
        if (reduced) {
            document.documentElement.setAttribute('data-motion', 'reduced');
        } else {
            document.documentElement.removeAttribute('data-motion');
        }
        // motion.js owns Web Animations API effects that CSS cannot turn off.
        document.dispatchEvent(new CustomEvent('hg:motion-change', {detail: {reduced: reduced}}));
    }

    function applyEffects(enabled) {
        if (enabled) document.documentElement.removeAttribute('data-effects');
        else document.documentElement.setAttribute('data-effects', 'off');
        document.dispatchEvent(new CustomEvent('hg:effects-change', {detail: {enabled: enabled}}));
    }

    function applyMotionStyle(style) {
        document.documentElement.setAttribute('data-motion-style', style);
        document.dispatchEvent(new CustomEvent('hg:motion-style-change', {detail: {style: style}}));
    }

    applyTheme(theme);
    applyFont(font);
    applyMotion(reduceMotion);
    applyEffects(effectsEnabled);
    applyMotionStyle(motionStyle);

    window.HGAppearance = {
        theme: function () { return theme || 'system'; },
        font: function () { return font || 'normal'; },
        reducedMotion: function () { return reduceMotion; },
        decorativeEffects: function () { return effectsEnabled; },
        motionStyle: function () { return motionStyle; },
        setMotionStyle: function (style) {
            motionStyle = style === 'gentle' ? 'gentle' : 'expressive';
            write(STYLE_KEY, motionStyle === 'gentle' ? motionStyle : null);
            applyMotionStyle(motionStyle);
            paintChoices();
        },
        setTheme: function (mode) {
            theme = normalizeTheme(mode);
            write(THEME_KEY, theme);
            applyTheme(theme);
            paintToggles();
            paintChoices();
        },
        setFont: function (size) {
            font = size === 'small' || size === 'large' ? size : null;
            write(FONT_KEY, font);
            applyFont(font);
            paintChoices();
        },
        setReducedMotion: function (on) {
            reduceMotion = !!on;
            write(MOTION_KEY, reduceMotion ? '1' : null);
            applyMotion(reduceMotion);
            paintChoices();
        },
        setDecorativeEffects: function (on) {
            effectsEnabled = !!on;
            write(EFFECTS_KEY, effectsEnabled ? null : 'off');
            applyEffects(effectsEnabled);
            paintToggles();
            paintChoices();
        }
    };

    window.toggleTheme = function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        window.HGAppearance.setTheme(next);
    };

    // Bind while the head is parsed: a slow deferred script must not leave an
    // already visible theme button waiting for DOMContentLoaded. Delegation also
    // covers buttons mounted later and clicks on their SVG/path children.
    document.addEventListener('click', function (event) {
        var button = event.target instanceof Element ? event.target.closest('[data-theme-toggle]') : null;
        if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
        window.toggleTheme();
    });

    function paintToggles() {
        var dark = document.documentElement.getAttribute('data-theme') === 'dark';
        document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
            var label = dark ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối';
            btn.setAttribute('aria-label', label);
            btn.setAttribute('title', label);
            btn.setAttribute('aria-pressed', String(dark));
            var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('width', '20');
            svg.setAttribute('height', '20');
            svg.setAttribute('aria-hidden', 'true');
            svg.setAttribute('focusable', 'false');
            var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', dark
                ? 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42'
                : 'M20.9 13.3A9 9 0 0 1 10.7 3.1a9 9 0 1 0 10.2 10.2Z');
            svg.appendChild(path);
            btn.replaceChildren(svg);
        });
        document.querySelectorAll('[data-effects-toggle]').forEach(function (btn) {
            btn.setAttribute('aria-pressed', String(effectsEnabled));
            var label = effectsEnabled ? 'Tắt hiệu ứng trái tim' : 'Bật hiệu ứng trái tim';
            btn.setAttribute('aria-label', label);
            btn.setAttribute('title', label);
        });
    }

    function paintChoices() {
        document.querySelectorAll('[data-theme-choice], [data-font-choice], [data-motion-choice]').forEach(function (btn) {
            var active = btn.hasAttribute('data-theme-choice')
                ? btn.dataset.themeChoice === (theme || 'system')
                : btn.hasAttribute('data-motion-choice') ? btn.dataset.motionChoice === motionStyle
                    : btn.dataset.fontChoice === (font || 'normal');
            btn.classList.toggle('active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
        var motionSwitch = document.getElementById('reduceMotion');
        if (motionSwitch) motionSwitch.checked = reduceMotion;
        var effectsSwitch = document.getElementById('decorativeEffects');
        if (effectsSwitch) effectsSwitch.checked = effectsEnabled;
        var status = document.querySelector('[data-motion-status]');
        if (status) status.textContent = reduceMotion || systemMotion.matches
            ? 'Đang giảm chuyển động. Hiệu ứng trái tim được tạm tắt.'
            : effectsEnabled ? (motionStyle === 'gentle' ? 'Nhịp dịu dàng: ít trái tim, chuyển động nhẹ.' : 'Nhịp rực rỡ: trái tim, vòng lan và những điểm sáng.') + ' Thử nút bên dưới hoặc bấm vùng trống.'
                : 'Hiệu ứng trái tim đang tắt. Các phản hồi nút và chuyển trang vẫn hoạt động.';
    }

    function mount() {
        if (!document.querySelector('[data-theme-toggle]')) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'theme-toggle theme-toggle--float';
            btn.setAttribute('aria-label', 'Chuyển giao diện sáng/tối');
            btn.dataset.themeToggle = '';
            document.body.appendChild(btn);
        }
        // Public/auth pages use the same preference without loading the realtime app.
        if (!document.querySelector('[data-effects-toggle]') && !location.pathname.startsWith('/call/')) {
            var effects = document.createElement('button');
            effects.type = 'button';
            effects.className = 'effects-toggle effects-toggle--float';
            effects.dataset.effectsToggle = '';
            var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            svg.setAttribute('viewBox', '0 0 24 24');
            svg.setAttribute('aria-hidden', 'true');
            var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', 'M20.5 5.5a5 5 0 0 0-7 0L12 7l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.5a5 5 0 0 0 0-7Z');
            svg.appendChild(path); effects.appendChild(svg);
            document.body.appendChild(effects);
        }
        document.querySelectorAll('[data-effects-toggle]').forEach(function (btn) {
            btn.addEventListener('click', function () { window.HGAppearance.setDecorativeEffects(!effectsEnabled); });
        });
        document.querySelectorAll('[data-theme-choice]').forEach(function (btn) {
            btn.addEventListener('click', function () { window.HGAppearance.setTheme(btn.dataset.themeChoice); });
        });
        document.querySelectorAll('[data-font-choice]').forEach(function (btn) {
            btn.addEventListener('click', function () { window.HGAppearance.setFont(btn.dataset.fontChoice); });
        });
        document.querySelectorAll('[data-motion-choice]').forEach(function (btn) {
            btn.addEventListener('click', function () { window.HGAppearance.setMotionStyle(btn.dataset.motionChoice); });
        });
        var motionSwitch = document.getElementById('reduceMotion');
        if (motionSwitch) motionSwitch.addEventListener('change', function () { window.HGAppearance.setReducedMotion(motionSwitch.checked); });
        var effectsSwitch = document.getElementById('decorativeEffects');
        if (effectsSwitch) effectsSwitch.addEventListener('change', function () { window.HGAppearance.setDecorativeEffects(effectsSwitch.checked); });
        document.querySelectorAll('[data-motion-preview-trigger]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var status = document.querySelector('[data-motion-status]');
                if (reduceMotion || systemMotion.matches || !effectsEnabled) { paintChoices(); return; }
                var target = document.querySelector('[data-motion-preview-heart]');
                if (window.HGMotion) {
                    window.HGMotion.loveBurst(target, motionStyle === 'gentle' ? 5 : 10);
                    if (status) status.textContent = 'Một chút trái tim dành cho bạn. Đây là hiệu ứng minh họa.';
                } else if (status) status.textContent = 'Hiệu ứng chưa sẵn sàng. Bạn vẫn có thể dùng app bình thường.';
            });
        });
        paintToggles();
        paintChoices();
        systemTheme.addEventListener('change', function () {
            if (!theme) { applyTheme(null); paintToggles(); }
        });
        systemMotion.addEventListener('change', paintChoices);
    }
    // Back/Forward can restore a document whose preference differs from another page.
    function refreshPreferences() {
        theme = normalizeTheme(read(THEME_KEY, theme));
        font = read(FONT_KEY, font);
        reduceMotion = read(MOTION_KEY, reduceMotion ? '1' : null) === '1';
        effectsEnabled = read(EFFECTS_KEY, effectsEnabled ? null : 'off') !== 'off';
        motionStyle = read(STYLE_KEY, motionStyle) === 'gentle' ? 'gentle' : 'expressive';
        applyTheme(theme); applyFont(font); applyMotion(reduceMotion); applyEffects(effectsEnabled); applyMotionStyle(motionStyle);
        paintToggles(); paintChoices();
    }
    window.addEventListener('pageshow', function (event) { if (event.persisted) refreshPreferences(); });
    window.addEventListener('storage', function (event) {
        if (!event.key || [THEME_KEY, FONT_KEY, MOTION_KEY, EFFECTS_KEY, STYLE_KEY].indexOf(event.key) !== -1) refreshPreferences();
    });
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mount);
    } else {
        mount();
    }
})();

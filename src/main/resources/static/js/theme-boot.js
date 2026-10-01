/* Appearance bootstrap: theme, font size, and motion preference are applied before first
   paint so the page never flashes the wrong palette. External file so the
   Content-Security-Policy can keep script-src 'self'. */
(function () {
    'use strict';
    var THEME_KEY = 'hg-theme';          // 'light' | 'dark' | absent = follow system
    var FONT_KEY = 'hg-font';            // 'small' | 'large' | absent = normal
    var MOTION_KEY = 'hg-reduce-motion'; // '1' | absent

    function read(key) { try { return localStorage.getItem(key); } catch (_) { return null; } }
    function write(key, value) {
        try { if (value === null) { localStorage.removeItem(key); } else { localStorage.setItem(key, value); } } catch (_) { /* storage optional */ }
    }
    function systemPrefersDark() { return window.matchMedia('(prefers-color-scheme: dark)').matches; }

    function applyTheme(mode) {
        var dark = mode === 'dark' || (!mode && systemPrefersDark());
        document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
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

    applyTheme(read(THEME_KEY));
    applyFont(read(FONT_KEY));
    applyMotion(read(MOTION_KEY) === '1');

    window.HGAppearance = {
        theme: function () { return read(THEME_KEY) || 'system'; },
        font: function () { return read(FONT_KEY) || 'normal'; },
        reducedMotion: function () { return read(MOTION_KEY) === '1'; },
        setTheme: function (mode) {
            write(THEME_KEY, mode === 'system' ? null : mode);
            applyTheme(mode === 'system' ? null : mode);
            paintToggles();
        },
        setFont: function (size) {
            write(FONT_KEY, size === 'normal' ? null : size);
            applyFont(size === 'normal' ? null : size);
        },
        setReducedMotion: function (on) {
            write(MOTION_KEY, on ? '1' : null);
            applyMotion(on);
        }
    };

    window.toggleTheme = function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        window.HGAppearance.setTheme(next);
    };

    function paintToggles() {
        var glyph = document.documentElement.getAttribute('data-theme') === 'dark' ? '☀' : '☾';
        document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) { btn.textContent = glyph; });
    }

    function mount() {
        var btn = document.querySelector('[data-theme-toggle]');
        if (!btn) {
            btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'theme-toggle theme-toggle--float';
            btn.setAttribute('aria-label', 'Chuyển giao diện sáng/tối');
            btn.dataset.themeToggle = '';
            document.body.appendChild(btn);
        }
        btn.addEventListener('click', function () { window.toggleTheme(); paintToggles(); });
        paintToggles();
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
            if (!read(THEME_KEY)) { applyTheme(null); paintToggles(); }
        });
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', mount);
    } else {
        mount();
    }
})();

/* Account recovery: forgot password, reset password, and email verification.
   Self-contained because the auth pages do not load app.js. External file for CSP. */
(function () {
    'use strict';

    const errorBox = () => document.querySelector('[data-recovery-error]');
    const successBox = () => document.querySelector('[data-recovery-success]');
    function showError(message) {
        const box = errorBox();
        box.textContent = message;
        box.classList.remove('d-none');
        successBox().classList.add('d-none');
    }
    function showSuccess(message) {
        const box = successBox();
        box.textContent = message;
        box.classList.remove('d-none');
        errorBox().classList.add('d-none');
    }
    function cookie(name) {
        const part = document.cookie.split('; ').find((value) => value.startsWith(name + '='));
        return part ? decodeURIComponent(part.substring(name.length + 1)) : null;
    }
    async function token() {
        if (!cookie('XSRF-TOKEN')) {
            await fetch('/api/auth/csrf', {credentials: 'same-origin'});
        }
        return cookie('XSRF-TOKEN');
    }
    async function post(url, body) {
        const csrf = await token();
        const response = await fetch(url, {
            method: 'POST', credentials: 'same-origin',
            headers: {'Content-Type': 'application/json', 'X-XSRF-TOKEN': csrf},
            body: JSON.stringify(body || {})
        });
        if (!response.ok) {
            let message = 'Yêu cầu không thể thực hiện.';
            try {
                const problem = await response.json();
                message = problem.detail || problem.message || message;
            } catch (_) { /* Response may be empty. */ }
            throw new Error(message);
        }
        return response.status === 204 ? null : response.json().catch(() => null);
    }

    document.addEventListener('DOMContentLoaded', () => {
        const forgot = document.querySelector('[data-forgot-form]');
        if (forgot) {
            forgot.addEventListener('submit', async (event) => {
                event.preventDefault();
                const button = forgot.querySelector('button');
                button.disabled = true;
                try {
                    const result = await post('/api/auth/forgot-password', {email: document.getElementById('email').value});
                    if (result && result.link) {
                        showSuccess('Liên kết đặt lại (chế độ demo): ' + result.link);
                    } else {
                        showSuccess('Nếu email tồn tại, liên kết đặt lại đã được gửi.');
                    }
                } catch (error) { showError(error.message); }
                finally { button.disabled = false; }
            });
        }

        const reset = document.querySelector('[data-reset-form]');
        if (reset) {
            const preset = reset.dataset.token || new URLSearchParams(location.search).get('token') || '';
            if (preset) document.getElementById('token').value = preset;
            reset.addEventListener('submit', async (event) => {
                event.preventDefault();
                const button = reset.querySelector('button');
                button.disabled = true;
                try {
                    await post('/api/auth/reset-password', {
                        token: document.getElementById('token').value,
                        newPassword: document.getElementById('newPassword').value,
                        confirmPassword: document.getElementById('confirmPassword').value
                    });
                    showSuccess('Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.');
                    reset.reset();
                } catch (error) { showError(error.message); }
                finally { button.disabled = false; }
            });
        }

        const verify = document.querySelector('[data-verify-panel]');
        if (verify) {
            const run = async () => {
                const value = verify.dataset.token || new URLSearchParams(location.search).get('token') || '';
                if (!value) { showError('Thiếu token xác thực trong liên kết.'); return; }
                try {
                    await post('/api/auth/verify-email', {token: value});
                    showSuccess('Email đã được xác thực. Cảm ơn bạn!');
                } catch (error) { showError(error.message); }
            };
            verify.querySelector('[data-verify-submit]').addEventListener('click', run);
        }
    });
})();

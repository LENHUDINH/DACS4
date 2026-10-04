function readCookie(name) {
    const prefix = `${encodeURIComponent(name)}=`;
    const value = document.cookie.split('; ').find((part) => part.startsWith(prefix));
    return value ? decodeURIComponent(value.substring(prefix.length)) : null;
}

async function ensureCsrfToken() {
    const response = await fetch('/api/auth/csrf', {
        credentials: 'same-origin',
        headers: {Accept: 'application/json'}
    });
    if (!response.ok) {
        throw new Error('Không thể khởi tạo bảo vệ CSRF.');
    }
    return (await response.json()).token;
}

function showAuthError(message) {
    const element = document.querySelector('[data-auth-error]');
    if (element) {
        element.textContent = message;
        element.classList.remove('d-none');
    }
}

function clearAuthError() {
    const element = document.querySelector('[data-auth-error]');
    if (element) {
        element.textContent = '';
        element.classList.add('d-none');
    }
}

async function parseProblem(response) {
    try {
        const body = await response.json();
        if (body.fields) {
            return Object.values(body.fields).join(' ');
        }
        return body.detail || 'Yêu cầu không thể thực hiện.';
    } catch (error) {
        return 'Yêu cầu không thể thực hiện.';
    }
}

document.addEventListener('DOMContentLoaded', () => {
    document.querySelector('[data-password-toggle]')?.addEventListener('click', (event) => {
        const input = document.getElementById('password');
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        event.currentTarget.textContent = visible ? 'Ẩn' : 'Hiện';
        event.currentTarget.setAttribute('aria-pressed', String(visible));
    });
    const registerForm = document.querySelector('[data-register-form]');
    if (registerForm) {
        registerForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            clearAuthError();
            const submit = registerForm.querySelector('button[type="submit"]');
            submit.disabled = true;
            try {
                const token = await ensureCsrfToken();
                const form = new FormData(registerForm);
                if (form.get('password') !== form.get('passwordConfirmation')) throw new Error('Hai mật khẩu chưa trùng nhau.');
                const response = await fetch('/api/auth/register', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {'Content-Type': 'application/json', 'X-XSRF-TOKEN': token},
                    body: JSON.stringify({
                        email: form.get('email'),
                        password: form.get('password'),
                        passwordConfirmation: form.get('passwordConfirmation')
                    })
                });
                if (!response.ok) {
                    throw new Error(await parseProblem(response));
                }
                window.location.assign('/login?registered=1&next=/onboarding');
            } catch (error) {
                showAuthError(error.message);
            } finally {
                submit.disabled = false;
            }
        });
    }

    const loginForm = document.querySelector('[data-login-form]');
    if (loginForm) {
        loginForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            clearAuthError();
            const submit = loginForm.querySelector('button[type="submit"]');
            submit.disabled = true;
            try {
                const token = await ensureCsrfToken();
                const form = new FormData(loginForm);
                const body = new URLSearchParams({
                    email: form.get('email'),
                    password: form.get('password')
                });
                if (form.get('totp')) body.set('totp', form.get('totp'));
                const response = await fetch('/api/auth/login', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {'Content-Type': 'application/x-www-form-urlencoded', 'X-XSRF-TOKEN': token},
                    body
                });
                if (!response.ok) {
                    let problem = null;
                    try { problem = await response.json(); } catch (_) { /* Response may be empty. */ }
                    // The account has two-factor on: reveal the code field and ask again.
                    if (problem && problem.code === 'TOTP_REQUIRED') {
                        const field = document.querySelector('[data-totp-field]');
                        if (field) { field.classList.remove('d-none'); field.querySelector('input')?.focus(); }
                    }
                    throw new Error(problem ? (problem.detail || 'Yêu cầu không thể thực hiện.') : 'Yêu cầu không thể thực hiện.');
                }
                try { sessionStorage.setItem('hg-login-welcome', String(Date.now())); } catch (_) { /* Login does not depend on storage. */ }
                // Only a known local destination is accepted; URLs supplied in a query
                // must never turn the login form into an open redirect.
                const next = new URLSearchParams(window.location.search).get('next');
                window.location.assign(next === '/onboarding' ? '/onboarding' : '/home');
            } catch (error) {
                showAuthError(error.message);
            } finally {
                submit.disabled = false;
            }
        });
    }
});

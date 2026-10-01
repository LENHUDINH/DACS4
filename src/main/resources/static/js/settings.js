document.addEventListener('DOMContentLoaded', async () => {
    const val = (id) => document.getElementById(id);
    const success = (text) => { const box = document.querySelector('[data-page-success]'); box.textContent = text; box.classList.remove('d-none'); };
    const fail = (error) => App.renderProblem(document.querySelector('[data-page-error]'), error);
    const clearMessages = () => {
        App.clearProblem(document.querySelector('[data-page-error]'));
        App.clearProblem(document.querySelector('[data-page-success]'));
    };

    // ---------- Account ----------
    try {
        const me = await App.api('/api/auth/me');
        document.querySelector('[data-account-email]').textContent = me.email;
    } catch (error) { fail(error); }

    // ---------- Preferences (search + privacy + notifications) ----------
    try {
        const preferences = await App.api('/api/preferences/me');
        val('minAge').value = preferences.minAge;
        val('maxAge').value = preferences.maxAge;
        val('maxDistanceKm').value = preferences.maxDistanceKm ?? '';
        val('cityFilter').value = preferences.cityFilter || '';
        val('genderFilter').value = preferences.genderFilter || 'ANY';
        val('onlyWithPhoto').checked = !!preferences.onlyWithPhoto;
        val('profilePaused').checked = !!preferences.profilePaused;
        val('hideOnlineStatus').checked = !!preferences.hideOnlineStatus;
        val('hideDistance').checked = !!preferences.hideDistance;
        val('allowStrangerMessages').checked = !!preferences.allowStrangerMessages;
        val('notifyLikes').checked = !!preferences.notifyLikes;
        val('notifyMatches').checked = !!preferences.notifyMatches;
        val('notifyMessages').checked = !!preferences.notifyMessages;
        val('notifyCalls').checked = !!preferences.notifyCalls;
    } catch (error) { fail(error); }

    async function savePreferences(body, message) {
        clearMessages();
        try {
            await App.api('/api/preferences/me', {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)});
            success(message);
            return true;
        } catch (error) { fail(error); return false; }
    }

    document.querySelector('[data-search-form]').addEventListener('submit', (event) => {
        event.preventDefault();
        savePreferences({
            minAge: Number(val('minAge').value),
            maxAge: Number(val('maxAge').value),
            maxDistanceKm: val('maxDistanceKm').value ? Number(val('maxDistanceKm').value) : null,
            cityFilter: val('cityFilter').value,
            genderFilter: val('genderFilter').value,
            onlyWithPhoto: val('onlyWithPhoto').checked
        }, 'Đã lưu tùy chọn tìm kiếm.');
    });

    document.querySelector('[data-privacy-form]').addEventListener('submit', (event) => {
        event.preventDefault();
        savePreferences({
            profilePaused: val('profilePaused').checked,
            hideOnlineStatus: val('hideOnlineStatus').checked,
            hideDistance: val('hideDistance').checked,
            allowStrangerMessages: val('allowStrangerMessages').checked
        }, 'Đã lưu quyền riêng tư.');
    });

    document.querySelector('[data-notify-form]').addEventListener('submit', (event) => {
        event.preventDefault();
        savePreferences({
            notifyLikes: val('notifyLikes').checked,
            notifyMatches: val('notifyMatches').checked,
            notifyMessages: val('notifyMessages').checked,
            notifyCalls: val('notifyCalls').checked
        }, 'Đã lưu tùy chọn thông báo.');
    });

    // ---------- Change password ----------
    document.querySelector('[data-password-form]').addEventListener('submit', async (event) => {
        event.preventDefault();
        clearMessages();
        const form = event.currentTarget;
        const button = form.querySelector('[type=submit]');
        button.disabled = true;
        try {
            if (val('newPassword').value !== val('confirmNewPassword').value) {
                throw new Error('Hai mật khẩu mới chưa trùng nhau.');
            }
            await App.api('/api/auth/password', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                    currentPassword: val('currentPassword').value,
                    newPassword: val('newPassword').value,
                    confirmPassword: val('confirmNewPassword').value
                })
            });
            form.reset();
            success('Đã đổi mật khẩu thành công.');
        } catch (error) { fail(error); }
        finally { button.disabled = false; }
    });

    // ---------- Blocked accounts ----------
    try {
        const blocks = await App.api('/api/blocks');
        const list = document.querySelector('[data-block-list]');
        if (!blocks.length) list.append(App.node('p', 'Danh sách chặn đang trống.', 'text-secondary mb-0'));
        blocks.forEach((block) => {
            const row = App.node('div', undefined, 'd-flex justify-content-between align-items-center border-bottom py-2');
            row.append(App.node('span', `Người dùng #${block.blockedUserId}`));
            const button = App.node('button', 'Bỏ chặn', 'btn btn-sm btn-outline-secondary');
            button.type = 'button';
            button.addEventListener('click', async () => {
                try {
                    await App.api(`/api/users/${block.blockedUserId}/block`, {method: 'DELETE'});
                    row.remove();
                    success('Đã bỏ chặn. Kết nối cũ không tự khôi phục.');
                } catch (error) { fail(error); }
            });
            row.append(button);
            list.append(row);
        });
    } catch (error) { fail(error); }

    // ---------- Personal incoming-message keywords ----------
    const keywordButton = document.querySelector('[data-keywords-save]');
    try {
        const keywords = await App.api('/api/preferences/me/blocked-keywords');
        val('blockedKeywords').value = keywords.join('\n');
        keywordButton.disabled = false;
    } catch (error) { fail(error); }
    document.querySelector('[data-keywords-form]').addEventListener('submit', async (event) => {
        event.preventDefault(); clearMessages(); keywordButton.disabled = true;
        try {
            const keywords = await App.api('/api/preferences/me/blocked-keywords', {
                method: 'PUT', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({keywords: val('blockedKeywords').value})
            });
            val('blockedKeywords').value = keywords.join('\n');
            success('Đã lưu từ khóa cho tin nhắn mới.');
        } catch (error) { fail(error); }
        finally { keywordButton.disabled = false; }
    });

    // ---------- Active sessions ----------
    const sessionList = document.querySelector('[data-session-list]');
    async function loadSessions() {
        try {
            const sessions = await App.api('/api/security/sessions');
            sessionList.replaceChildren();
            if (!sessions.length) {
                sessionList.append(App.node('p', 'Không có phiên nào đang mở.', 'text-secondary mb-0'));
                return;
            }
            sessions.forEach((session) => {
                const row = App.node('div', undefined, 'd-flex justify-content-between align-items-center gap-2 border-bottom py-2');
                const info = App.node('div');
                info.append(App.node('div', session.current ? 'Thiết bị này (đang dùng)' : `Phiên ${session.sessionId.slice(0, 8)}…`, 'fw-semibold'));
                info.append(App.node('div', session.lastRequest
                    ? `Hoạt động gần nhất: ${new Date(session.lastRequest).toLocaleString('vi-VN')}`
                    : 'Chưa ghi nhận hoạt động', 'small text-secondary'));
                row.append(info);
                if (!session.current) {
                    const revoke = App.node('button', 'Kết thúc', 'btn btn-sm btn-outline-secondary');
                    revoke.type = 'button';
                    revoke.addEventListener('click', async () => {
                        revoke.disabled = true;
                        try {
                            await App.api(`/api/security/sessions/${encodeURIComponent(session.sessionId)}`, {method: 'DELETE'});
                            success('Đã kết thúc phiên đăng nhập.');
                            await loadSessions();
                        } catch (error) { fail(error); revoke.disabled = false; }
                    });
                    row.append(revoke);
                }
                sessionList.append(row);
            });
        } catch (error) { fail(error); }
    }

    document.querySelector('[data-revoke-others]').addEventListener('click', async () => {
        if (!confirm('Đăng xuất khỏi mọi thiết bị khác?')) return;
        try {
            await App.api('/api/security/sessions', {method: 'DELETE'});
            success('Đã kết thúc các phiên khác.');
            await loadSessions();
        } catch (error) { fail(error); }
    });

    // ---------- Security audit trail ----------
    const AUDIT_LABELS = {
        LOGIN_SUCCESS: 'Đăng nhập thành công',
        LOGIN_FAILED: 'Đăng nhập thất bại',
        PASSWORD_CHANGED: 'Đổi mật khẩu',
        SESSION_REVOKED: 'Kết thúc một phiên',
        SESSION_REVOKED_ALL: 'Kết thúc mọi phiên khác'
    };
    try {
        const audit = await App.api('/api/security/audit?size=15');
        const list = document.querySelector('[data-audit-list]');
        if (!audit.items.length) {
            list.append(App.node('p', 'Chưa có hoạt động bảo mật nào.', 'text-secondary mb-0'));
        }
        audit.items.forEach((event) => {
            const row = App.node('div', undefined, 'd-flex justify-content-between gap-2 border-bottom py-1');
            const left = App.node('div');
            left.append(App.node('span', AUDIT_LABELS[event.action] || event.action, 'fw-semibold'));
            if (event.detail) left.append(App.node('span', ` · ${event.detail}`, 'small text-secondary'));
            row.append(left);
            row.append(App.node('span', new Date(event.createdAt).toLocaleString('vi-VN'), 'small text-secondary text-nowrap'));
            list.append(row);
        });
    } catch (error) { fail(error); }

    loadSessions();

    // ---------- Email verification & two-factor ----------
    const emailStatus = document.querySelector('[data-email-status]');
    const totpStatus = document.querySelector('[data-totp-status]');
    const totpSetup = document.querySelector('[data-totp-setup]');
    const totpDisableWrap = document.querySelector('[data-totp-disable-wrap]');
    const backupWrap = document.querySelector('[data-backup-codes-wrap]');
    const displayBackupCodes = (codes) => { const box = document.querySelector('[data-backup-codes]'); box.replaceChildren(); const pre = App.node('pre', codes.join('\n'), 'p-3 rounded bg-body-secondary'); box.append(pre); box.classList.remove('d-none'); backupWrap.classList.remove('d-none'); };
    const showBackup = (codes) => { displayBackupCodes(codes); success('Đã bật 2FA. Hãy lưu các mã dự phòng đang hiển thị.'); };

    async function loadAccountSecurity() {
        try {
            const state = await App.api('/api/account/security');
            emailStatus.textContent = state.emailVerified ? 'Đã xác thực' : 'Chưa xác thực';
            totpStatus.textContent = state.totpEnabled ? 'Đang bật' : 'Đang tắt';
            totpDisableWrap.classList.toggle('d-none', !state.totpEnabled);
            backupWrap.classList.toggle('d-none', !state.totpEnabled);
            document.querySelector('[data-totp-start]').classList.toggle('d-none', state.totpEnabled);
        } catch (error) { fail(error); }
    }

    document.querySelector('[data-resend-verification]').addEventListener('click', async () => {
        clearMessages();
        try {
            const result = await App.api('/api/account/verification/resend', {method: 'POST'});
            success(result.link ? `Liên kết xác thực (chế độ demo): ${result.link}` : 'Đã gửi lại liên kết xác thực.');
        } catch (error) { fail(error); }
    });

    document.querySelector('[data-totp-start]').addEventListener('click', async () => {
        clearMessages();
        try {
            const setup = await App.api('/api/account/2fa/setup', {method: 'POST'});
            document.querySelector('[data-totp-secret]').textContent = setup.secret;
            totpSetup.classList.remove('d-none');
            totpSetup.dataset.url = setup.otpauthUrl;
        } catch (error) { fail(error); }
    });

    document.querySelector('[data-totp-enable]').addEventListener('click', async () => {
        clearMessages();
        try {
            const codes = await App.api('/api/account/2fa/enable', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({code: val('totpCode').value})
            });
            totpSetup.classList.add('d-none');
            showBackup(codes);
            await loadAccountSecurity();
        } catch (error) { fail(error); }
    });

    document.querySelector('[data-backup-regenerate]').addEventListener('click', async () => {
        clearMessages();
        try {
            const codes = await App.api('/api/account/2fa/backup-codes', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({code: val('totpBackupCode').value})
            });
            val('totpBackupCode').value = '';
            displayBackupCodes(codes);
            success('Mã dự phòng cũ đã bị thu hồi. Lưu mã mới ngay.');
        } catch (error) { fail(error); }
    });

    document.querySelector('[data-totp-disable]').addEventListener('click', async () => {
        clearMessages();
        try {
            await App.api('/api/account/2fa/disable', {
                method: 'POST', headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({code: val('totpDisableCode').value})
            });
            success('Đã tắt xác thực 2 lớp.');
            await loadAccountSecurity();
        } catch (error) { fail(error); }
    });

    loadAccountSecurity();
    try {
        const reports = await App.api('/api/reports/me');
        const root = document.querySelector('[data-report-history]');
        root.setAttribute('aria-busy', 'false'); root.replaceChildren();
        if (!reports.length) root.append(App.node('p', 'Bạn chưa gửi báo cáo nào.', 'small text-secondary mb-0'));
        reports.forEach((report) => {
            const labels = {OPEN: 'Đang chờ xem xét', REVIEWED: 'Đang được xem xét', RESOLVED: 'Đã xử lý', DISMISSED: 'Không vi phạm'};
            const row = App.node('div', undefined, 'border-bottom py-2');
            row.append(App.node('div', `${report.reason} · ${labels[report.status] || report.status}`, 'fw-semibold'));
            row.append(App.node('time', new Date(report.createdAt).toLocaleString('vi-VN'), 'small text-secondary'));
            root.append(row);
        });
    } catch (error) { fail(error); }


    // ---------- Appearance (stored on this device) ----------
    const appearance = window.HGAppearance;
    if (appearance) {
        const paint = () => {
            document.querySelectorAll('[data-theme-choice]').forEach((b) => b.classList.toggle('active', b.dataset.themeChoice === appearance.theme()));
            document.querySelectorAll('[data-font-choice]').forEach((b) => b.classList.toggle('active', b.dataset.fontChoice === appearance.font()));
            val('reduceMotion').checked = appearance.reducedMotion();
        };
        document.querySelectorAll('[data-theme-choice]').forEach((b) =>
            b.addEventListener('click', () => { appearance.setTheme(b.dataset.themeChoice); paint(); }));
        document.querySelectorAll('[data-font-choice]').forEach((b) =>
            b.addEventListener('click', () => { appearance.setFont(b.dataset.fontChoice); paint(); }));
        val('reduceMotion').addEventListener('change', (event) => appearance.setReducedMotion(event.target.checked));
        paint();
    }
});

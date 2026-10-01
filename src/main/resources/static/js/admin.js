/* Moderation console: report queue and moderation-flagged messages. Admin only. */
(function () {
    const reportList = document.querySelector('[data-report-list]');
    if (!reportList) return;
    const sensitiveList = document.querySelector('[data-sensitive-list]');
    const success = (text) => { const box = document.querySelector('[data-page-success]'); box.textContent = text; box.classList.remove('d-none'); };
    const fail = (error) => App.renderProblem(document.querySelector('[data-page-error]'), error);
    const clear = () => {
        App.clearProblem(document.querySelector('[data-page-error]'));
        App.clearProblem(document.querySelector('[data-page-success]'));
    };

    const REASONS = {
        HARASSMENT: 'Quấy rối', SPAM: 'Spam', FAKE_PROFILE: 'Hồ sơ giả',
        INAPPROPRIATE_CONTENT: 'Nội dung không phù hợp', OTHER: 'Khác'
    };
    const STATUSES = {OPEN: 'Đang mở', REVIEWED: 'Đã xem', RESOLVED: 'Đã xử lý', DISMISSED: 'Bỏ qua'};

    async function loadReports() {
        clear();
        try {
            const status = document.getElementById('reportStatusFilter').value;
            const query = status ? `?status=${encodeURIComponent(status)}` : '';
            const reports = await App.api(`/api/admin/reports${query}`);
            reportList.replaceChildren();
            if (!reports.length) {
                reportList.append(App.node('div', 'Không có báo cáo nào ở trạng thái này.', 'empty-state'));
                return;
            }
            reports.forEach((report) => reportList.append(makeReportRow(report)));
        } catch (error) { fail(error); }
    }

    function makeReportRow(report) {
        const card = App.node('article', undefined, 'card app-card');
        const body = App.node('div', undefined, 'card-body');
        const head = App.node('div', undefined, 'd-flex flex-wrap justify-content-between gap-2');
        head.append(App.node('strong', `#${report.id} · ${REASONS[report.reason] || report.reason}`));
        head.append(App.node('span', STATUSES[report.status] || report.status, 'badge text-bg-secondary'));
        body.append(head);
        body.append(App.node('p', `Người báo cáo #${report.reporterId} → bị báo cáo #${report.reportedId}`, 'small text-secondary mb-1'));
        if (report.details) body.append(App.node('p', report.details, 'small mb-2'));
        body.append(App.node('p', new Date(report.createdAt).toLocaleString('vi-VN'), 'small text-secondary mb-2'));

        const actions = App.node('div', undefined, 'd-flex flex-wrap gap-2');
        [['REVIEWED', 'Đánh dấu đã xem'], ['RESOLVED', 'Đã xử lý'], ['DISMISSED', 'Bỏ qua']].forEach(([value, label]) => {
            const button = App.node('button', label, 'btn btn-sm btn-outline-secondary');
            button.type = 'button';
            button.disabled = report.status === value;
            button.addEventListener('click', async () => {
                button.disabled = true;
                try {
                    await App.api(`/api/admin/reports/${report.id}/status`, {
                        method: 'POST', headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({status: value})
                    });
                    success(`Đã cập nhật báo cáo #${report.id}.`);
                    await loadReports();
                } catch (error) { fail(error); button.disabled = false; }
            });
            actions.append(button);
        });
        body.append(actions);
        card.append(body);
        return card;
    }

    async function loadSensitive() {
        clear();
        try {
            const messages = await App.api('/api/admin/messages?limit=50');
            sensitiveList.replaceChildren();
            if (!messages.length) {
                sensitiveList.append(App.node('div', 'Chưa có tin nhắn nào bị gắn cờ.', 'empty-state'));
                return;
            }
            messages.forEach((message) => {
                const card = App.node('article', undefined, 'card app-card');
                const body = App.node('div', undefined, 'card-body');
                body.append(App.node('div', `#${message.id} · match #${message.matchId} · người gửi #${message.senderId}`, 'small text-secondary mb-1'));
                body.append(App.node('p', message.content || '(không có nội dung văn bản)', 'mb-2'));
                if (message.moderationNote) body.append(App.node('p', message.moderationNote, 'small text-rose mb-2'));
                const clearButton = App.node('button', 'Bỏ gắn cờ', 'btn btn-sm btn-outline-secondary');
                clearButton.type = 'button';
                clearButton.addEventListener('click', async () => {
                    clearButton.disabled = true;
                    try {
                        await App.api(`/api/admin/messages/${message.id}/clear`, {method: 'POST'});
                        success(`Đã bỏ gắn cờ tin nhắn #${message.id}.`);
                        await loadSensitive();
                    } catch (error) { fail(error); clearButton.disabled = false; }
                });
                body.append(clearButton);
                card.append(body);
                sensitiveList.append(card);
            });
        } catch (error) { fail(error); }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const verify = async (verified) => {
            const userId = Number(document.getElementById('verifyUserId').value);
            if (!userId) { fail(new Error('Nhập mã người dùng cần xác thực.')); return; }
            clear();
            try {
                await App.api(`/api/admin/users/${userId}/verify`, {
                    method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({verified})
                });
                success(verified ? `Đã cấp huy hiệu xác thực cho #${userId}.` : `Đã thu hồi huy hiệu của #${userId}.`);
            } catch (error) { fail(error); }
        };
        document.querySelector('[data-verify-grant]').addEventListener('click', () => verify(true));
        document.querySelector('[data-verify-revoke]').addEventListener('click', () => verify(false));
        document.getElementById('reportStatusFilter').addEventListener('change', loadReports);
        document.querySelector('[data-report-reload]').addEventListener('click', loadReports);
        document.querySelector('[data-message-reload]').addEventListener('click', loadSensitive);
        loadReports();
        loadSensitive();
    });
})();

document.addEventListener('DOMContentLoaded', async () => {
    const userId = document.querySelector('[data-user-id]').dataset.userId;
    const questions = document.querySelector('[data-public-questions]');
    ProfileQuestions.load(questions, `/api/profiles/${userId}/questions`);
    try {
        const profile = await App.api(`/api/profiles/${userId}`);
        const images = profile.images || [];
        document.querySelector('[data-public-carousel]').replaceChildren(
            App.photoCarousel(images, {alt: `Ảnh của ${profile.fullName}`})
        );
        const nameNode = document.querySelector('[data-public-name]');
        nameNode.replaceChildren(document.createTextNode(profile.fullName));
        if (profile.verified) {
            const badge = App.node('span', '✓', 'verified-badge ms-1 align-middle');
            badge.title = 'Hồ sơ đã xác thực';
            badge.setAttribute('aria-label', 'Hồ sơ đã xác thực');
            nameNode.append(badge);
        }
        const gender = {MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác'}[profile.gender] || profile.gender;
        document.querySelector('[data-public-summary]').textContent = `${profile.age} tuổi · ${gender} · ${profile.currentCity}${profile.heightCm ? ` · ${profile.heightCm} cm` : ''}${profile.weightKg ? ` · ${profile.weightKg} kg` : ''}`;
        document.querySelector('[data-public-hometown]').textContent = profile.hometown || 'Chưa cập nhật';
        document.querySelector('[data-public-distance]').textContent = profile.distanceKm == null ? 'Chưa có dữ liệu khoảng cách' : `Khoảng ${profile.distanceKm} km`;
        document.querySelector('[data-public-bio]').textContent = profile.bio || 'Chưa có giới thiệu.';
        profile.interests.forEach((interest) => document.querySelector('[data-public-interests]').append(App.node('span', interest.name, 'interest-pill')));

        document.querySelector('[data-like]').addEventListener('click', async (event) => {
            const button = event.currentTarget; button.disabled = true;
            try {
                const result = await App.api(`/api/likes/${userId}`, {method: 'POST'});
                document.querySelector('[data-like-result]').textContent = result.state === 'MATCHED' ? 'Đã ghép đôi! Mở danh sách kết nối để trò chuyện.' : 'Đã gửi lượt thích.';
                if (result.matchId) document.querySelector('[data-like-result]').append(' ', Object.assign(document.createElement('a'), {href: `/chat/${result.matchId}`, textContent: 'Mở cuộc trò chuyện'}));
                if (result.state === 'MATCHED') { App.heartBurst(22); App.toast('Bạn vừa có một kết nối mới!', 'success'); }
                else App.toast('Đã gửi lượt thích.', 'success');
            } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); button.disabled = false; }
        });
        document.querySelector('[data-block]').addEventListener('click', async () => {
            if (!confirm('Chặn hồ sơ này? Hai bên sẽ không thể nhắn tin hoặc ghép đôi.')) return;
            try { await App.api(`/api/users/${userId}/block`, {method: 'POST'}); window.location.assign('/discovery'); }
            catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
        });
        document.querySelector('[data-report]').addEventListener('click', async () => {
            const details = prompt('Mô tả ngắn lý do báo cáo (không bắt buộc):');
            if (details === null) return;
            try {
                await App.api(`/api/users/${userId}/reports`, {method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({clientRequestId: App.requestId(), reason: 'OTHER', details})});
                const success = document.querySelector('[data-page-success]'); success.textContent = 'Đã gửi báo cáo.'; success.classList.remove('d-none');
            } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
        });
    } catch (error) { App.renderProblem(document.querySelector('[data-page-error]'), error); }
});

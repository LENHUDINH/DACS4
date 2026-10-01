/* "Who liked me": people who liked the current user and have not matched yet. */
(function () {
    const root = document.querySelector('[data-likes-list]');
    if (!root) return;

    document.addEventListener('DOMContentLoaded', async () => {
        try {
            const items = await App.api('/api/likes/received');
            root.setAttribute('aria-busy', 'false');
            root.replaceChildren();
            if (!items.length) {
                App.emptyState(root, 'Chưa có lượt thích nào.',
                    'Khi ai đó thích hồ sơ của bạn, họ sẽ xuất hiện ở đây.',
                    '/discovery', 'Khám phá mọi người');
                return;
            }
            items.forEach((item) => root.append(makeCard(item)));
        } catch (error) {
            App.renderProblem(document.querySelector('[data-page-error]'), error);
        }
    });

    function makeCard(item) {
        const column = App.node('div', undefined, 'col-12 col-md-6 col-lg-4');
        const card = App.node('article', undefined, 'card app-card card-hover h-100');
        const body = App.node('div', undefined, 'card-body');
        const header = App.node('div', undefined, 'd-flex align-items-center gap-3 mb-3');
        const image = App.node('img', undefined, 'profile-photo-small mb-0');
        image.src = item.imageUrl || '/images/profile-placeholder.svg';
        image.alt = `Ảnh của ${item.fullName}`;
        image.loading = 'lazy';
        header.append(image);
        const nameWrap = App.node('div');
        const name = App.node('h2', undefined, 'h5 mb-0 d-flex align-items-center gap-1');
        name.append(App.node('span', item.fullName + (item.age ? `, ${item.age}` : '')));
        if (item.verified) {
            const badge = App.node('span', '✓', 'verified-badge');
            badge.title = 'Hồ sơ đã xác thực';
            badge.setAttribute('aria-label', 'Hồ sơ đã xác thực');
            name.append(badge);
        }
        nameWrap.append(name);
        if (item.currentCity) nameWrap.append(App.node('div', item.currentCity, 'small text-secondary'));
        header.append(nameWrap);
        body.append(header);
        body.append(App.node('p', item.likedAt
            ? `Đã thích ${new Date(item.likedAt).toLocaleString('vi-VN')}`
            : 'Đã gửi lượt thích', 'small text-secondary'));

        const actions = App.node('div', undefined, 'd-flex flex-wrap gap-2');
        const likeBack = App.node('button', 'Thích lại', 'btn btn-sm btn-rose');
        likeBack.type = 'button';
        likeBack.addEventListener('click', async () => {
            likeBack.disabled = true;
            try {
                const result = await App.api(`/api/likes/${item.userId}`, {method: 'POST'});
                if (result.state === 'MATCHED') {
                    App.heartBurst(20);
                    App.toast(`Bạn và ${item.fullName} đã ghép đôi!`, 'success');
                    const chat = App.node('a', 'Mở cuộc trò chuyện', 'btn btn-sm btn-outline-danger');
                    chat.href = `/chat/${result.matchId}`;
                    actions.replaceChildren(chat);
                } else {
                    App.toast('Đã gửi lượt thích.', 'success');
                }
            } catch (error) {
                likeBack.disabled = false;
                App.renderProblem(document.querySelector('[data-page-error]'), error);
            }
        });
        const view = App.node('a', 'Xem hồ sơ', 'btn btn-sm btn-outline-secondary');
        view.href = `/profiles/${item.userId}`;
        actions.append(likeBack, view);
        body.append(actions);
        card.append(body);
        column.append(card);
        return column;
    }
})();

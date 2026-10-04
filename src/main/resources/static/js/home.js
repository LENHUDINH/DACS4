document.addEventListener('DOMContentLoaded', async () => {
    const summary = document.querySelector('[data-home-profile]');
    const checks = document.querySelector('[data-profile-checklist]');
    let profile = null;
    App.api('/api/onboarding/me').then((state) => {
        const banner = document.querySelector('[data-onboarding-resume]');
        if (banner && !state.completed) {
            banner.hidden = false;
            document.querySelector('[data-onboarding-summary]').textContent = `Tiếp tục ở bước ${state.currentStep}/4. Các thông tin đã lưu được giữ lại.`;
        }
    }).catch(() => { /* The existing profile checklist remains available when progress cannot load. */ });
    try { profile = await App.api('/api/profile/me'); }
    catch (error) { if (error.status !== 404) App.renderProblem(document.querySelector('[data-page-error]'), error); }
    const steps = [
        {label: 'Thông tin cơ bản', done: Boolean(profile?.fullName && profile?.birthday && profile?.currentCity)},
        {label: 'Ít nhất một ảnh', done: Boolean(profile?.images?.length)},
        {label: 'Giới thiệu về bạn', done: Boolean(profile?.bio?.trim())},
        {label: 'Sở thích', done: Boolean(profile?.interests?.length)}
    ];
    steps.forEach((step) => checks.append(App.node('li', `${step.done ? '✓' : '○'} ${step.label}`, step.done ? 'complete' : '')));
    const percent = steps.filter((step) => step.done).length * 25;
    const progress = document.querySelector('[data-profile-progress]');
    progress.setAttribute('aria-valuenow', percent);
    progress.firstElementChild.style.width = `${percent}%`;
    if (profile) {
        const welcome = document.querySelector('[data-welcome-name]');
        if (welcome) welcome.textContent = `Chào ${profile.fullName || 'bạn'}, một kết nối mới đang chờ.`;
        document.querySelector('[data-home-greeting]').textContent = `Chào ${profile.fullName}, hôm nay bạn thế nào?`;
        summary.textContent = steps[1].done ? `${profile.age} tuổi · ${profile.currentCity}. Hồ sơ đã sẵn sàng để được khám phá.` : 'Chỉ còn một bước: thêm ảnh để bắt đầu tìm kết nối.';
        if (steps[1].done) {
            const link = document.querySelector('[data-home-profile-link]');
            link.href = '/profile'; link.textContent = 'Xem hồ sơ của bạn →';
        }
    } else {
        summary.textContent = 'Thêm thông tin và một bức ảnh để mọi người có thể tìm thấy bạn.';
        const link = document.querySelector('[data-home-profile-link]');
        link.href = '/onboarding'; link.textContent = 'Bắt đầu tạo hồ sơ →';
    }
    App.api('/api/matches').then((matches) => {
        document.querySelector('[data-home-matches]').textContent = `${matches.length} kết nối của bạn →`;
    }).catch(() => {});
});

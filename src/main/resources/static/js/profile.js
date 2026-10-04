document.addEventListener('DOMContentLoaded', async () => {
    const questions = document.querySelector('[data-profile-questions]');
    ProfileQuestions.load(questions, '/api/profile/me/questions');
    try {
        const profile = await App.api('/api/profile/me');
        document.querySelector('[data-avatar-carousel]').replaceChildren(
            App.photoCarousel(profile.images || [], {alt: 'Ảnh đại diện'})
        );
        document.querySelector('[data-profile-name]').textContent = profile.fullName;
        document.querySelector('[data-profile-summary]').textContent = `${profile.age} tuổi · ${({MALE: 'Nam', FEMALE: 'Nữ', OTHER: 'Khác'})[profile.gender] || ''} · ${profile.currentCity}${profile.heightCm ? ` · ${profile.heightCm} cm` : ''}${profile.weightKg ? ` · ${profile.weightKg} kg` : ''}`;
        document.querySelector('[data-profile-hometown]').textContent = profile.hometown || 'Chưa cập nhật';
        document.querySelector('[data-profile-bio]').textContent = profile.bio || 'Chưa có giới thiệu.';
        const interests = document.querySelector('[data-profile-interests]');
        profile.interests.forEach((interest) => interests.append(App.node('span', interest.name, 'interest-pill')));
        if (!profile.images?.length) {
            document.querySelector('[data-avatar-carousel]').append(
                App.node('p', 'Chưa có ảnh. Thêm ảnh để hồ sơ xuất hiện trong khám phá.', 'small text-secondary mt-2 mb-0')
            );
        }
    } catch (error) {
        const target = document.querySelector('[data-page-error]');
        App.renderProblem(target, error);
        if (error.status === 404) target.append(document.createTextNode(' '), Object.assign(document.createElement('a'), {href: '/profile/edit', textContent: 'Tạo hồ sơ'}));
    }
});

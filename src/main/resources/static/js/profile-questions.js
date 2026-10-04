(function () {
    function render(root, answers) {
        if (!root) return;
        root.replaceChildren();
        if (!answers.length) {
            root.append(App.node('p', 'Chưa có câu trả lời cá tính.', 'text-secondary small mb-0'));
            return;
        }
        answers.forEach((answer) => {
            const card = App.node('article', undefined, 'personality-answer');
            card.append(App.node('h3', answer.label, 'h6 text-rose'), App.node('p', answer.answer, 'mb-0'));
            root.append(card);
        });
    }
    function editor(root, catalog, saved = []) {
        root.replaceChildren();
        const fields = App.node('fieldset'); fields.setAttribute('aria-label', 'Câu hỏi cá tính');
        const rows = App.node('div', undefined, 'd-grid gap-3');
        const add = App.node('button', '＋ Thêm câu hỏi', 'btn btn-outline-secondary mt-3');
        add.type = 'button';
        let sequence = 0;
        function sync() {
            add.disabled = rows.children.length >= 3;
            const selected = [...rows.querySelectorAll('select')].map(el => el.value).filter(Boolean);
            rows.querySelectorAll('select').forEach(select => {
                [...select.options].forEach(option => { option.disabled = !!option.value && option.value !== select.value && selected.includes(option.value); });
            });
        }
        function addRow(value = {}) {
            if (rows.children.length >= 3) return;
            const id = `question-${root.dataset.questionEditor || 'profile'}-${++sequence}`;
            const row = App.node('div', undefined, 'personality-editor-row');
            const label = App.node('label', 'Câu hỏi', 'form-label'); label.htmlFor = id;
            const select = App.node('select', undefined, 'form-select'); select.id = id; select.required = true;
            const empty = App.node('option', 'Chọn một câu hỏi'); empty.value = ''; select.append(empty);
            catalog.forEach(question => {
                const option = App.node('option', question.label); option.value = question.questionKey; select.append(option);
            });
            select.value = value.questionKey || '';
            const answerLabel = App.node('label', 'Câu trả lời của bạn', 'form-label mt-3'); answerLabel.htmlFor = `${id}-answer`;
            const textarea = App.node('textarea', undefined, 'form-control'); textarea.id = answerLabel.htmlFor;
            textarea.rows = 2; textarea.maxLength = 180; textarea.required = true; textarea.value = value.answer || '';
            const footer = App.node('div', undefined, 'd-flex justify-content-between align-items-center mt-2');
            const counter = App.node('small', undefined, 'text-secondary'); counter.id = `${id}-count`;
            textarea.setAttribute('aria-describedby', counter.id);
            const updateCounter = () => { counter.textContent = `${textarea.value.length}/180`; };
            textarea.addEventListener('input', updateCounter); updateCounter();
            const remove = App.node('button', 'Xóa câu hỏi', 'btn btn-sm btn-link text-secondary'); remove.type = 'button';
            remove.addEventListener('click', () => { row.remove(); sync(); add.focus(); });
            [select, textarea].forEach(input => {
                const clear = () => { input.removeAttribute('aria-invalid'); input.setCustomValidity(''); };
                input.addEventListener('input', clear); input.addEventListener('change', clear);
            });
            select.addEventListener('change', sync); footer.append(counter, remove);
            row.append(label, select, answerLabel, textarea, footer); rows.append(row); sync();
            return select;
        }
        saved.forEach(addRow);
        add.addEventListener('click', () => { addRow()?.focus(); });
        fields.append(rows, add); root.append(fields); sync();
        function invalid(field, message) {
            field.setAttribute('aria-invalid', 'true'); field.setCustomValidity(message); field.focus();
            const error = new Error(message); error.validationField = field; throw error;
        }
        return {
            setDisabled(disabled) { fields.disabled = disabled; },
            read() {
                rows.querySelectorAll('select,textarea').forEach(input => { input.removeAttribute('aria-invalid'); input.setCustomValidity(''); });
                const seen = new Set();
                const answers = [...rows.children].map(row => {
                    const select = row.querySelector('select'), textarea = row.querySelector('textarea');
                    const questionKey = select.value, answer = textarea.value.trim();
                    if (!questionKey || !answer) invalid(!questionKey ? select : textarea, 'Chọn câu hỏi và nhập câu trả lời, hoặc xóa câu hỏi chưa dùng.');
                    if (seen.has(questionKey)) invalid(select, 'Mỗi câu hỏi chỉ được chọn một lần.');
                    if (answer.length > 180) invalid(textarea, 'Câu trả lời cần từ 1 đến 180 ký tự.');
                    if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/.test(answer)) invalid(textarea, 'Câu trả lời chứa ký tự không hợp lệ.');
                    seen.add(questionKey); return {questionKey, answer};
                });
                return answers;
            }
        };
    }
    async function load(root, url) {
        root.replaceChildren(App.node('p', 'Đang tải câu trả lời…', 'text-secondary small'));
        try { render(root, await App.api(url)); }
        catch (error) {
            const retry = App.node('button', 'Thử lại', 'btn btn-sm btn-outline-secondary'); retry.type = 'button';
            retry.addEventListener('click', () => load(root, url));
            root.replaceChildren(App.node('p', error.message, 'small text-secondary'), retry);
        }
    }
    window.ProfileQuestions = {render, editor, load};
})();

# Hoàn thiện animation — 04/10/2026

Áp dụng UI/UX Pro Max trong `skill-agent/ui-ux-pro-max-skill-main/.claude/skills/ui-ux-pro-max/SKILL.md`; tra cứu `motion timing reduced motion` trong dữ liệu UX cục bộ. Giữ màu sắc, bố cục và nội dung hiện có của Hẹn Gặp.

## Chuyển động chung

- Dùng token CSS chung: nhấn 110 ms, phản hồi nhanh 160 ms, xuất hiện 280 ms, reveal 420 ms, stagger 55 ms và easing chung. JavaScript đọc token CSS cho reveal; chuyển trang tiếp tục do trình duyệt quản lý.
- Trái tim theo chuột chạy cả khi giữ nút trái và kéo; click lên chữ, hình và nút cũng sinh trái tim. Overlay không nhận pointer, không chặn sự kiện, không đo layout trong trail. Tối đa 24 feedback và 8 trái tim trail; tự dọn sau khi chạy, khi tắt hiệu ứng, ẩn tab hoặc rời trang.
- Giữ yên lặng trong ô nhập liệu, vùng chọn chữ, media/cuộc gọi, thao tác an toàn tài khoản và control disabled/busy. Không tạo trail bằng cử chỉ touch; tap có burst nhỏ hơn.
- Trang giới thiệu: nội dung hero, artwork, hành trình, tính năng và FAQ xuất hiện lần lượt, mỗi phần chạy một lần khi vào viewport. Đường kết nối, sóng giọng nói và hover biểu tượng thêm điểm nhấn; câu trả lời FAQ có reveal khi mở.
- Tôn trọng giảm chuyển động của hệ điều hành/app và tùy chọn tắt trái tim. Nội dung vẫn hiện khi không có JavaScript.
- Ở 320 px, nút đăng ký trên header được đưa về menu/hero để giữ điều khiển giao diện 44 px và tránh tràn ngang.

## Kiểm tra

Runner: `scripts/ui-motion-browser-test.cjs`, Chrome headless với template/CSS/JS thật và API fixture. Kiểm tra drag/click, giới hạn và cleanup, demo ghép đôi/chat, disabled/form, reduced motion, theme, Back/Forward, keyboard, storage bị chặn, không JavaScript và các chiều rộng 320/360/768/1024/1440 px. Kết quả và ảnh nằm trong `target/ui-motion-20261004/results.json` và cùng thư mục.

Kiểm tra này không xác nhận backend, database hoặc WebRTC thật. Chưa khởi động lại instance server đang chạy. `node --check` và `git diff --check` cũng được chạy cho bản cuối.

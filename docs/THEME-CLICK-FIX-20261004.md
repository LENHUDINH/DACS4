# Sửa nút sáng/tối — 04/10/2026

Server local đang phục vụ JAR cũ: trang không có cache token cho `theme-boot.js`, và nút trong navbar vẫn nằm trong `#mainNav` bị thu gọn trên mobile. Click trên các trang public trong context mới hoạt động; lỗi người dùng báo không tái hiện trên các trang public desktop đó.

## Thay đổi

- Nút theme dùng một listener click được đăng ký ngay khi script trong head chạy, không chờ `DOMContentLoaded` hoặc các deferred script khác. Click trên SVG và nút được thêm sau đó đều hoạt động; bỏ listener trực tiếp để tránh toggle hai lần.
- SVG có kích thước 20 × 20 ngay trong markup. Đổi cache token trong cả hai head fragment.
- Cập nhật bản server hiện tại bằng bản vá giới hạn trong ba resource của JAR: `static/js/theme-boot.js`, `static/css/app.css`, `templates/fragments/layout.html`. Nút navbar được chuyển ra ngoài collapse, có kích thước tối thiểu 44 px; trạng thái Bootstrap/ARIA cũng đồng bộ.
- Giữ nguyên toàn bộ bytecode Java và mọi resource khác. Bản sao trước khi vá: `target/theme-click-runtime-backup.jar`. Chỉ restart Java app; không restart tunnel.

## Bằng chứng

- `scripts/ui-motion-browser-test.cjs`: 18 kiểm tra pass, không có lỗi JavaScript. Bổ sung tình huống giữ deferred script chưa tải, click trước DOMContentLoaded, click SVG sau mount và nút được thêm động.
- `target/theme-live-check.cjs`: 12 kiểm tra pass ở 1440/390/320 px, gồm click/tap, Space, ARIA, Bootstrap theme, lưu localStorage và reload. Landing/login/register là trang server thật; navbar dùng fragment trích từ JAR đang deploy cùng asset server thật, không đăng nhập hoặc đọc dữ liệu tài khoản.
- Kết quả: `target/theme-live-results.json`, `target/ui-motion-20261004/results.json`.
- `node --check` và `git diff --check` pass.

## Sửa tiếp lỗi chỉ xảy ra sau đăng nhập

Tái hiện trực tiếp trong tab Chrome đang đăng nhập ở trang Khám phá: DOM chứa hai script `theme-boot.js` và hai script `motion.js`; click theme giữ nguyên trạng thái. Fragment `head(title)` trùng tên với thẻ HTML `head`, khiến Thymeleaf chọn cả hai phần đầu trang trong layout. Hai handler toggle chạy liên tiếp và trả theme về giá trị ban đầu. Kiểm tra navbar fixture trước đó không chạy đúng quá trình chọn fragment nên chưa phát hiện lỗi này.

- Đổi tên fragment thành `appHead(title)` và cập nhật toàn bộ 16 template sử dụng; public pages giữ `publicHead`.
- Theme và motion có guard để chỉ khởi tạo một controller trong mỗi document. Đổi cache token hai script.
- Áp dụng bản sửa resource lên JAR đang chạy, giữ nguyên bytecode Java. Bản sao trước lượt sửa này: `target/theme-auth-runtime-backup.jar`. Restart Java app làm phiên đăng nhập cũ hết hiệu lực; cần đăng nhập lại.
- `SharedHeadRenderingTest`: 18 test pass bằng **Thymeleaf thật**, bao gồm 15 trang navbar sau đăng nhập và 3 trang public; xác nhận script chỉ xuất hiện một lần.
- `scripts/authenticated-theme-browser-test.cjs`: **20 kiểm tra pass**, đăng nhập thật bằng tài khoản demo rồi kiểm tra 10 trang ở 1440/390 px: home, discovery, random-match, matches, likes, notifications, profile, profile/edit, settings, onboarding. Xác nhận click/tap/Space, Bootstrap theme và lưu lựa chọn qua reload; chặn feature mutations và realtime trong test. Không có lỗi JavaScript. Kết quả `target/authenticated-theme-results.json`.
- Runner UI/motion: **19 kiểm tra pass**, thêm tình huống cố ý tải theme script hai lần mà click vẫn chỉ toggle một lần.

## Kiểm chứng qua link HTTPS và nút Cài đặt

Sau khi người dùng cho phép đăng nhập demo trên đúng link HTTPS, kiểm tra thêm màu nền/body và navbar thực tế, chờ transition màu hoàn tất. Không chỉ kiểm tra thuộc tính `data-theme`.

Bản runtime còn đặt handler các nút Sáng/Tối trong Cài đặt ở cuối chuỗi API bất đồng bộ. Đã chuyển riêng phần khởi tạo appearance của runtime `settings.js` sang listener DOMContentLoaded đồng bộ, cập nhật cache token `20261004-appearance-ready` và restart riêng Java. Source hiện hành đã giao các control này cho `theme-boot.js`; template source cũng được cập nhật cache token. Bản sao trước lượt vá runtime: `target/theme-settings-runtime-backup.jar`.

Lượt cuối qua `https://frame-exploration-administered-belkin.trycloudflare.com`: **22 kiểm tra pass**, không có lỗi JavaScript — 10 trang sau đăng nhập × desktop/mobile, cộng hai kiểm tra nút Sáng/Tối trong Cài đặt khi giữ API tài khoản chưa trả kết quả. File kết quả ghi rõ `base` HTTPS: `target/authenticated-theme-results.json`. Ảnh navbar/giao diện tối: `target/authenticated-theme-discovery-dark.png`.

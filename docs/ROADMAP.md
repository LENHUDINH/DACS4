# Định hướng phát triển Hẹn Gặp

Danh mục tính năng và kế hoạch phát triển, cập nhật **29/09/2026** sau khi hoàn thành 5 hạng mục A–E.
Mỗi việc ghi rõ **giá trị**, **công sức** và **phụ thuộc** để chọn theo thời gian còn lại.

---

## Cập nhật — 04/10/2026

Đã bổ sung landing/demo công khai, chuyển cảnh, onboarding 4 bước lưu tiến độ,
câu hỏi cá tính (1.1), gợi ý mở lời theo sở thích chung (1.2) và tìm toàn bộ lịch
sử chat phía server (mở rộng 3.4). Các mục tương ứng trong danh mục cũ bên dưới
không còn là việc cần tạo mới. CI Maven, script E2E và hướng dẫn sao lưu cũng đã
có nền tảng; cần mở rộng/kiểm tra khi triển khai, không tạo lại.

Xem [tính năng và kết quả kiểm thử](FEATURES-20261004.md), cùng
[prompt cho đợt kế tiếp](PROMPT-NEXT-ITERATION.md). Danh mục ngày 29–30/09 được
giữ để tham khảo lịch sử; không dùng tỷ lệ “hợp nhau” thiếu căn cứ ở mục 2.9.

---

## Tiến độ triển khai — 30/09/2026

Đợt tiếp theo đã bổ sung **5.1 chặn từ khóa cá nhân**, **3.1 trả lời bằng văn bản**
(trích dẫn tin văn bản/ảnh/voice/vị trí), **3.2 thu hồi trong 5 phút**, **3.3 ghim/bỏ ghim**
và **3.4 tìm kiếm trong các tin đã tải**. Hai bên nhận thay đổi ghim/thu hồi qua realtime;
trích dẫn và API media đều xử lý tin đã thu hồi. Từ khóa áp dụng cho tin mới, không sửa tin cũ.

**Triển khai:** áp dụng `database/migrations/008-chat-actions-keywords.sql` trước khi chạy bản mới.
Migration đã được kiểm tra trên `dating_app_test`; chưa áp dụng vào database demo đang sử dụng.
Đã qua 38 unit test, 2 integration test và 7 luồng kiểm tra trình duyệt ở 390px/1440px.
Xem `docs/OPERATIONS.md` để triển khai và kiểm thử lại.

---

### Đợt Khám phá — 30/09/2026

- **2.1:** lọc nhiều sở thích, khớp ít nhất một mục, tối đa 10 mục.
- **2.2:** lọc hoạt động trong 24/72/168 giờ; gồm người đang online hoặc có `last_seen_at`
  trong khoảng đã chọn. Người ẩn trạng thái không xuất hiện khi bật bộ lọc này.
- **2.5 (phần bỏ qua):** hoàn tác tối đa 50 lượt bỏ qua trong lần mở trang hiện tại.
  Lịch sử xóa khi áp dụng bộ lọc, tải lại hoặc gửi lượt thích thành công. Hoàn tác Like chưa triển khai.
- Đồng thời sửa phân trang dừng sớm ở trang toàn hồ sơ đã thích, hồ sơ trùng sau lỗi Like,
  phản hồi bộ lọc đến sai thứ tự và việc hồ sơ tạm ẩn vẫn xuất hiện trong Khám phá.

Không cần migration mới. Đã qua **46 unit test, 2 integration test và 7 kịch bản trình duyệt
với API giả lập**, gồm kiểm tra tràn ngang 390px/1440px. Kết quả nằm ở `target/discovery-checks/`.

---

## 1. Hiện trạng (đã có — KHÔNG làm lại)

| Mảng | Đã có |
|---|---|
| **Trang** | 18 trang: đăng nhập/đăng ký, quên–đặt lại mật khẩu, xác thực email, trang chủ, hồ sơ, chỉnh sửa hồ sơ, hồ sơ công khai, khám phá (vuốt), ghép ngẫu nhiên, kết nối, lượt thích, chat, gọi, bản đồ khoảng cách, thông báo, cài đặt 6 tab, kiểm duyệt |
| **Tính năng** | Hồ sơ nhiều ảnh + carousel, khám phá thẻ vuốt, Like/Match, ghép ngẫu nhiên, chat realtime (text/ảnh/voice/vị trí/seen/typing), reaction emoji, gọi thoại–video WebRTC, chặn/báo cáo, thông báo, khoảng cách làm mờ, "Ai đã thích bạn", huy hiệu xác thực |
| **An ninh** | CSP/HSTS/Referrer/Permissions, rate limiting, chống brute-force, audit log, quản lý phiên, RBAC Admin, xác thực email, quên mật khẩu (token 1 lần, hash SHA-256), 2FA TOTP |
| **Kiểm duyệt** | Lọc từ khoá tiếng Việt (bỏ dấu + teencode), bắt link/SĐT, che nội dung nhạy cảm, hàng đợi duyệt, cấp/thu hồi huy hiệu |
| **Giao diện** | Sáng/tối, 3 cỡ chữ, giảm chuyển động, font Inter tự host, trục cuộn trái tim, hiệu ứng tình yêu, animation, responsive |
| **Hạ tầng** | launchd chạy nền, tự hồi phục, chống ngủ `caffeinate`, Cloudflare Tunnel, 20 bảng, 17 unit test |

## 2. Hạn chế đang tồn tại

| # | Hạn chế | Ảnh hưởng |
|---|---|---|
| L1 | Link đổi khi restart máy / mất mạng lâu | Người nhận link cũ không vào được |
| L2 | Chưa có SMTP thật (`app.mail.dev-mode=true`) | Email xác thực/đặt lại không gửi thật |
| L3 | Chưa có TURN server | Gọi video có thể lỗi giữa Wi-Fi ↔ 4G |
| L4 | Queue/presence trong bộ nhớ | Chỉ chạy 1 instance mỗi database |
| L5 | Migration DB thủ công | Dễ quên khi triển khai máy mới |
| L6 | Kiểm duyệt ảnh mới ở mức báo cáo thủ công | Ảnh xấu phải chờ admin |
| L7 | Chưa có test E2E | Sửa giao diện dễ hỏng ngầm |
| L8 | Chưa đa ngôn ngữ | Chỉ có tiếng Việt |
| L9 | Chưa có sao lưu tự động | Mất máy là mất dữ liệu |
| L10 | Chưa có API docs | Khó tích hợp, khó chấm điểm kỹ thuật |

---

## 3. Danh mục tính năng cần thêm

### 3.1 Hồ sơ & danh tính

| # | Tính năng | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| 1.1 | **Câu hỏi tính cách** (prompts: "Điều mình tìm kiếm…", "Ngày hoàn hảo của mình…") | Cao | Vừa | Bảng `profile_prompts`, chọn từ danh mục |
| 1.2 | **Câu mở đầu gợi ý** (icebreakers) dựa trên sở thích chung | Cao | Nhỏ | Suy ra từ `interests` đã có |
| 1.3 | **Video giới thiệu ngắn** (≤ 30 giây) | Vừa | Vừa | Cần upload + xử lý video |
| 1.4 | **Liên kết mạng xã hội** (Instagram/Spotify) có kiểm soát | Vừa | Nhỏ | Chỉ hiện cho người đã match |
| 1.5 | **Nghề nghiệp / học vấn / chiều cao hiển thị nổi bật** | Vừa | Nhỏ | Mở rộng `profiles` |
| 1.6 | **Xác minh ảnh bằng selfie** | Cao | Lớn | So khớp khuôn mặt, hoặc duyệt thủ công |
| 1.7 | **Huy hiệu hoạt động** (phản hồi nhanh, hồ sơ đầy đủ, được yêu thích) | Vừa | Vừa | Tính từ dữ liệu sẵn có |
| 1.8 | **Xem trước hồ sơ như người khác thấy** | Vừa | Nhỏ | Chỉ là chế độ xem |
| 1.9 | **Sắp xếp lại thứ tự ảnh bằng kéo thả** | Vừa | Nhỏ | Đã có `sortOrder` |
| 1.10 | **Kiểm tra hồ sơ đạt chuẩn** (checklist + điểm %) | Vừa | Nhỏ | Mở rộng checklist ở trang chủ |

### 3.2 Khám phá & ghép đôi

| # | Tính năng | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| 2.1 | **Lọc theo sở thích** (chọn nhiều sở thích) | Cao | Vừa | Nâng chất lượng gợi ý |
| 2.2 | **Lọc theo "hoạt động gần đây"** (chỉ người mới online) | Vừa | Nhỏ | Dùng `last_seen_at` |
| 2.3 | **Super Like** (lượt thích đặc biệt, giới hạn mỗi ngày) | Cao | Vừa | Bảng đếm theo ngày |
| 2.4 | **Boost hồ sơ** (đẩy lên đầu 30 phút) | Vừa | Vừa | Cần hàng đợi ưu tiên |
| 2.5 | **Hoàn tác lượt vuốt** (undo) | Vừa | Nhỏ | Đã có mẫu undo unmatch |
| 2.6 | **Lượt thích kèm lời nhắn** (comment khi like) | Cao | Vừa | Tăng tỉ lệ match |
| 2.7 | **"Ai đã xem hồ sơ tôi"** | Vừa | Vừa | Cân nhắc quyền riêng tư |
| 2.8 | **Top Picks hằng ngày** (3–5 hồ sơ chọn sẵn) | Cao | Vừa | Chạy theo lịch |
| 2.9 | **Ghép theo sở thích chung** (điểm tương hợp) | Cao | Vừa | Hiện % tương hợp |
| 2.10 | **Chế độ xem lưới / danh sách** cho khám phá | Nhỏ | Nhỏ | Nút chuyển chế độ |
| 2.11 | **Ghép theo "đang online cùng lúc"** | Vừa | Nhỏ | Dùng presence đã có |
| 2.12 | **Xem lại người đã bỏ qua** | Nhỏ | Nhỏ | |

### 3.3 Nhắn tin

| # | Tính năng | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| 3.1 | **Trả lời tin nhắn** (reply) | Cao | Nhỏ | Thêm `reply_to_id` |
| 3.2 | **Thu hồi tin nhắn** (trong 5 phút) | Cao | Vừa | Cần realtime xoá hai bên |
| 3.3 | **Ghim tin nhắn** trong hội thoại | Vừa | Nhỏ | |
| 3.4 | **Tìm kiếm trong hội thoại** | Cao | Nhỏ | Lọc phía client trước |
| 3.5 | **Gửi sticker / GIF** | Vừa | Vừa | Cần bộ sticker tĩnh |
| 3.6 | **Chuyển giọng nói thành chữ** (voice-to-text) | Vừa | Lớn | Cần dịch vụ ngoài |
| 3.7 | **Dịch tin nhắn** | Nhỏ | Lớn | Cần dịch vụ ngoài |
| 3.8 | **Tin nhắn tự biến mất** (disappearing) | Vừa | Vừa | |
| 3.9 | **Nhắc nhở trả lời** nếu quá 24 giờ | Nhỏ | Nhỏ | |
| 3.10 | **Trả lời nhanh** (câu soạn sẵn) | Nhỏ | Nhỏ | |
| 3.11 | **Báo "đang gõ" cho cả hai phía** (đã có, bổ sung trạng thái gửi/đã nhận) | Nhỏ | Nhỏ | |
| 3.12 | **Chia sẻ ảnh nhiều cái một lúc** | Vừa | Nhỏ | |

### 3.4 Gọi thoại & video

| # | Tính năng | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| 4.1 | **TURN server** (coturn) | Cao | Vừa | Xử lý L3 |
| 4.2 | **Đổi camera trước/sau** | Vừa | Nhỏ | |
| 4.3 | **Chia sẻ màn hình** | Nhỏ | Vừa | |
| 4.4 | **Lịch sử cuộc gọi** (đã gọi, nhỡ, thời lượng) | Vừa | Nhỏ | Đã có bảng `calls` |
| 4.5 | **Gọi lại nhanh từ lịch sử** | Nhỏ | Nhỏ | |
| 4.6 | **Hiệu ứng làm mờ nền** | Nhỏ | Lớn | |
| 4.7 | **Âm báo cuộc gọi đến** (chuông) | Vừa | Nhỏ | |
| 4.8 | **Chỉ báo chất lượng mạng** trong cuộc gọi | Nhỏ | Nhỏ | Dùng `getStats()` |

### 3.5 An toàn & tin cậy

| # | Tính năng | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| 5.1 | **Chặn theo từ khoá cá nhân** | Vừa | Nhỏ | Ô đã có trong Cài đặt |
| 5.2 | **Lịch sử xử lý báo cáo** cho người đã báo | Vừa | Nhỏ | |
| 5.3 | **Tự động tạm ẩn hồ sơ** khi bị ≥3 báo cáo | Cao | Vừa | Thể hiện kiểm duyệt thật |
| 5.4 | **Nút báo động / chia sẻ vị trí với người thân** | Vừa | Vừa | |
| 5.5 | **Check-in hẹn gặp an toàn** (nhắc trước/ sau buổi hẹn) | Vừa | Vừa | |
| 5.6 | **Xác minh danh tính nâng cao** | Vừa | Lớn | |
| 5.7 | **Cảnh báo khi chia sẻ thông tin nhạy cảm** | Vừa | Nhỏ | Đã có lọc, thêm nhắc nhở |
| 5.8 | **Danh sách thiết bị đăng nhập có tên** | Vừa | Nhỏ | Mở rộng mục phiên |
| 5.9 | **Xuất dữ liệu cá nhân** (JSON) | Vừa | Nhỏ | |
| 5.10 | **Xoá tài khoản có thời gian chờ** (30 ngày) | Vừa | Vừa | |

### 3.6 Tiện ích & cá nhân hoá

| # | Tính năng | Giá trị | Công sức |
|---|---|---|---|
| 6.1 | **Chế độ "không làm phiền"** theo giờ | Vừa | Nhỏ |
| 6.2 | **Âm thanh thông báo** tuỳ chọn | Nhỏ | Nhỏ |
| 6.3 | **Chọn màu chủ đề** (ngoài hồng mận) | Nhỏ | Vừa |
| 6.4 | **Chuỗi ngày hoạt động** (streak) | Nhỏ | Vừa |
| 6.5 | **Câu hỏi hằng ngày** để tăng tương tác | Vừa | Vừa |
| 6.6 | **Gói VIP (demo)**: xem ai thích mình, không giới hạn | Vừa | Vừa |
| 6.7 | **Mời bạn bè** bằng link giới thiệu | Nhỏ | Nhỏ |
| 6.8 | **Trung tâm trợ giúp / FAQ** trong app | Vừa | Nhỏ |

### 3.7 Giao diện & trải nghiệm

| # | Việc | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| 7.1 | **Skeleton loading** thay vòng xoay | Cao | Nhỏ | |
| 7.2 | **Onboarding 3 bước** cho người mới | Cao | Vừa | |
| 7.3 | **PWA**: cài như app, màn hình chờ, offline shell | Cao | Vừa | Xử lý L7 phần nào |
| 7.4 | **Thông báo đẩy web** (Web Push) | Vừa | Vừa | |
| 7.5 | **Kéo để làm mới** trên điện thoại | Vừa | Nhỏ | |
| 7.6 | **Xem ảnh toàn màn hình** có zoom | Cao | Nhỏ | |
| 7.7 | **Trạng thái rỗng có minh hoạ** | Vừa | Nhỏ | |
| 7.8 | **Bố cục máy tính bảng** (chat 2 cột) | Vừa | Vừa | |
| 7.9 | **Chế độ tối theo giờ / tự động** | Nhỏ | Nhỏ | |
| 7.10 | **Kiểm tra trợ năng** (aria, bàn phím, tương phản) | Cao | Vừa | |
| 7.11 | **Chia sẻ hồ sơ** (share sheet + copy link) | Vừa | Nhỏ | |
| 7.12 | **Bộ lọc dạng bottom sheet** trên điện thoại | Vừa | Nhỏ | |
| 7.13 | **Cử chỉ vuốt quay lại** trên điện thoại | Nhỏ | Nhỏ | |
| 7.14 | **Đa ngôn ngữ Việt/Anh** | Vừa | Lớn | Xử lý L8 |
| 7.15 | **Hiệu ứng chuyển trang** mượt hơn (view transition) | Nhỏ | Nhỏ | Đã có nền tảng |

### 3.8 An ninh bổ sung

| # | Việc | Giá trị | Công sức |
|---|---|---|---|
| 8.1 | **Mã dự phòng cho 2FA** (backup codes) | Cao | Nhỏ |
| 8.2 | **Đổi email có xác thực hai bước** | Vừa | Vừa |
| 8.3 | **Cảnh báo đăng nhập từ thiết bị lạ** (qua email) | Vừa | Vừa |
| 8.4 | **Rate limit theo người dùng** (không chỉ theo IP) | Vừa | Nhỏ |
| 8.5 | **Giới hạn tần suất gửi tin nhắn** | Vừa | Nhỏ |
| 8.6 | **Quét phụ thuộc lỗ hổng** (OWASP dependency-check) | Vừa | Nhỏ |
| 8.7 | **Nhật ký bảo mật cho admin** (xem toàn hệ thống) | Vừa | Nhỏ |
| 8.8 | **Chính sách mật khẩu mạnh hơn** + kiểm tra mật khẩu rò rỉ | Nhỏ | Vừa |

### 3.9 Kiểm duyệt bổ sung

| # | Việc | Giá trị | Công sức |
|---|---|---|---|
| 9.1 | **Kiểm duyệt ảnh tự động** (NSFW) | Vừa | Lớn |
| 9.2 | **Phát hiện spam theo hành vi** (gửi trùng, nhiều người lạ) | Vừa | Vừa |
| 9.3 | **Bảng thống kê kiểm duyệt** cho admin (biểu đồ) | Vừa | Vừa |
| 9.4 | **Mẫu câu trả lời nhanh** cho admin | Nhỏ | Nhỏ |
| 9.5 | **Khoá/mở khoá tài khoản** từ trang admin | Vừa | Nhỏ |
| 9.6 | **Lịch sử vi phạm của người dùng** | Vừa | Nhỏ |
| 9.7 | **Báo cáo định kỳ** (tuần/tháng) | Nhỏ | Vừa |

### 3.10 Hạ tầng & kỹ thuật

| # | Việc | Giá trị | Công sức | Ghi chú |
|---|---|---|---|---|
| 10.1 | **Link cố định thật** (tên miền + Named Tunnel, hoặc ngrok tĩnh) | Rất cao | Nhỏ | Xử lý L1 |
| 10.2 | **SMTP thật** (Gmail/Resend) → tắt `dev-mode` | Cao | Nhỏ | Xử lý L2 |
| 10.3 | **Flyway/Liquibase** thay migration thủ công | Cao | Vừa | Xử lý L5 |
| 10.4 | **Sao lưu tự động** DB + uploads theo lịch | Cao | Nhỏ | Xử lý L9 |
| 10.5 | **Nén ảnh + thumbnail + WebP** | Cao | Vừa | |
| 10.6 | **Health check + metrics** (`/actuator/health`) | Vừa | Nhỏ | |
| 10.7 | **CI GitHub Actions** (build + 17 test mỗi push) | Cao | Nhỏ | |
| 10.8 | **E2E tự động** (Playwright) cho luồng chính | Cao | Vừa | Xử lý L7 |
| 10.9 | **Tài liệu API** (OpenAPI/Swagger) | Vừa | Nhỏ | Xử lý L10 |
| 10.10 | **Redis** cho queue/presence → nhiều instance | Vừa | Lớn | Xử lý L4 |
| 10.11 | **Xoay vòng log** (tránh đầy đĩa) | Vừa | Nhỏ | |
| 10.12 | **Theo dõi lỗi** (Sentry hoặc tương đương) | Vừa | Nhỏ | |
| 10.13 | **Cấu hình theo môi trường** (dev/staging/prod) | Vừa | Nhỏ | |
| 10.14 | **Đóng gói Docker** để triển khai máy khác | Vừa | Vừa | |
| 10.15 | **Tăng độ phủ test** (mục tiêu 40+ test) | Cao | Vừa | |

---

## 4. Lộ trình đề xuất

### Giai đoạn 1 — "Ổn định để dùng thật" (1–2 ngày)
| Việc | Vì sao trước |
|---|---|
| 10.1 Link cố định | Hết cảnh gửi link cũ cho người khác |
| 10.2 SMTP thật | Email xác thực/đặt lại hoạt động đúng |
| 4.1 TURN server | Gọi video được giữa các mạng khác nhau |
| 10.7 CI build + test | Chặn lỗi trước khi demo |
| 10.4 Sao lưu tự động | Không mất dữ liệu |
| 8.1 Mã dự phòng 2FA | Tránh tự khoá tài khoản |
| 7.1 Skeleton loading | Cảm giác nhanh, chuyên nghiệp |
| 5.1 + 5.2 Chặn từ khoá, lịch sử báo cáo | Nhỏ mà hữu ích |

### Giai đoạn 2 — "Cải tiến trải nghiệm" (3–5 ngày)
| Việc |
|---|
| 3.1 Reply · 3.2 Thu hồi · 3.3 Ghim · 3.4 Tìm kiếm trong chat |
| 2.5 Hoàn tác lượt vuốt · 2.1 Lọc theo sở thích · 2.2 Hoạt động gần đây |
| 7.2 Onboarding · 7.3 PWA · 7.6 Xem ảnh toàn màn hình |
| 10.5 Nén ảnh + thumbnail |
| 4.4 Lịch sử cuộc gọi · 4.7 Âm báo cuộc gọi đến |

### Giai đoạn 3 — "Nổi bật khi bảo vệ" (3–5 ngày)
| Việc |
|---|
| 1.1 Câu hỏi tính cách · 1.2 Câu mở đầu gợi ý |
| 2.3 Super Like · 2.6 Lượt thích kèm lời nhắn · 2.8 Top Picks |
| 5.3 Tự động tạm ẩn hồ sơ khi bị báo cáo nhiều |
| 9.3 Bảng thống kê kiểm duyệt · 9.5 Khoá/mở khoá tài khoản |
| 7.10 Trợ năng · 10.8 E2E tự động |

### Giai đoạn 4 — "Mở rộng" (dài hạn)
| Việc |
|---|
| 1.3 Video giới thiệu · 1.6 Xác minh selfie |
| 3.5 Sticker/GIF · 3.8 Tin nhắn tự biến mất |
| 2.9 Điểm tương hợp · 2.7 Ai đã xem hồ sơ |
| 10.10 Redis đa instance · 10.14 Docker |
| 7.14 Đa ngôn ngữ · 5.4 Nút báo động |

---

## 5. Ưu tiên nếu chỉ còn ít thời gian

**Bắt buộc trước khi bảo vệ:**
1. **10.1 Link cố định** — nếu không, người chấm mở link cũ sẽ không vào được
2. **10.2 SMTP thật** — hoặc nói rõ với hội đồng đây là chế độ demo
3. **5.3 Tự động tạm ẩn hồ sơ** — chứng minh kiểm duyệt là thật, không hình thức
4. **7.1 Skeleton + 7.2 Onboarding** — ấn tượng đầu tiên khi chấm

**Nên có để ghi điểm:**
- 3.1 Reply + 3.2 Thu hồi tin nhắn — thao tác trực tiếp, dễ thấy
- 7.3 PWA — mở trên điện thoại trông như app thật
- 10.8 E2E — có bằng chứng kiểm thử tự động
- 9.3 Thống kê kiểm duyệt — admin trông chuyên nghiệp

**Để sau:**
- 1.6 Xác minh khuôn mặt, 10.10 Redis, 7.14 Đa ngôn ngữ — công sức lớn, ít thời gian demo

---

## 6. Rủi ro & lưu ý

| Rủi ro | Cách giảm |
|---|---|
| Một số việc cần **tài nguyên ngoài** (tên miền, SMTP, VPS) | Phương án miễn phí: ngrok tĩnh, Gmail app password, coturn chạy tại nhà |
| Sửa giao diện dễ phá bố cục đã tối ưu | Chạy lại kiểm tra tràn ngang 2 kích thước sau mỗi lần sửa CSS |
| Đổi schema dễ quên migration | Ưu tiên 10.3 Flyway sớm |
| Nhiều agent sửa cùng repo | Chỉ để **một** bên làm chính, dừng bên còn lại |
| Máy chạy nền bị ngủ / hết pin | Giữ `caffeinate` (đã bật) và **cắm sạc** |
| Thêm quá nhiều tính năng làm loãng | Mỗi giai đoạn chỉ chọn 5–8 việc, làm xong mới sang việc khác |

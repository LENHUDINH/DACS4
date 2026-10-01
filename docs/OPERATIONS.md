# Vận hành demo

## Backup hằng ngày trên macOS

1. Sao chép `config/backup.env.example` thành `config/backup.env`, đặt tài khoản DB chỉ có quyền đọc cần thiết cho `mysqldump`, và chỉnh `APP_UPLOAD_DIR` đúng thư mục upload đang chạy. Giữ file này riêng tư (`chmod 600 config/backup.env`); Git đã bỏ qua nó.
2. Chạy `scripts/backup.sh` một lần để xác nhận kết nối database và tạo bản sao trong `logs/backups/automatic`.
3. Chạy `scripts/install-backup-job.sh` để cài lịch launchd chạy lúc đăng nhập và mỗi 24 giờ. File dump giữ lại 14 ngày; bảo vệ thư mục backup như dữ liệu tài khoản.

Khôi phục phải thực hiện có chủ ý vào đúng database đích. Kiểm tra dump và uploads trước khi dùng để ghi đè dữ liệu.

## Dịch vụ cần cấp trước khi bật production

- **SMTP:** đã có tích hợp JavaMailSender. Khi có nhà cung cấp, đặt `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `APP_MAIL_FROM`, `APP_PUBLIC_URL` và `APP_MAIL_DEV_MODE=false`. Hiện chưa có credential nên chế độ demo vẫn ghi email vào `email_outbox`.
- **TURN:** chưa có TURN URI/credential; cấu hình `WEBRTC_TURN_URLS`, `WEBRTC_TURN_USERNAME`, `WEBRTC_TURN_CREDENTIAL` khi có dịch vụ. STUN hiện tại không bảo đảm kết nối trên mọi mạng.
- **Link cố định:** cần domain và tài khoản Cloudflare Named Tunnel hoặc ngrok tĩnh. Tunnel tạm thời đang đổi địa chỉ khi khởi động lại.

## Cập nhật chat và từ khóa cá nhân (migration 008)

Trước khi khởi động bản mới, sao lưu database đích rồi chạy:

```sh
mysql -h 127.0.0.1 -u YOUR_DB_USER -p YOUR_DATABASE < database/migrations/008-chat-actions-keywords.sql
```

Script chỉ thêm cột và khóa ngoại, có thể chạy lại. Bản cài mới dùng `database/dating_app.sql`
đã có các cột tương ứng. Database demo chưa được thay đổi trong đợt phát triển này.

- Cài đặt → An toàn: tối đa 20 từ/cụm từ (50 ký tự/mục, 1000 ký tự toàn danh sách).
  Bỏ dấu, bỏ phân biệt hoa/thường và so khớp nguyên từ; chặn tin văn bản mới và nhãn vị trí
  chứa từ khóa của người nhận trước khi lưu/gửi thông báo. Danh sách chỉ chủ tài khoản được đọc/sửa.
- Trả lời: chọn “Trả lời” ở tin rồi gửi văn bản; API nhận `replyToId`, bắt buộc cùng hội thoại.
- Thu hồi: người gửi được thu hồi trong 5 phút. API trả nội dung rỗng/tombstone cho cả hai phía,
  không trả tọa độ, URL media hay phản ứng; đường dẫn media cũ trả 404. Bản gốc vẫn giữ trong
  database/storage phục vụ kiểm duyệt, không phải xóa vật lý và không thể xóa bản đã tải về thiết bị.
- Ghim: hai thành viên đều có thể ghim/bỏ ghim, danh sách tồn tại sau khi tải lại trang.
- Tìm kiếm: lọc các tin đã tải, không phân biệt dấu/hoa thường; tải lịch sử cũ hơn để mở rộng phạm vi.

API bổ sung:

| Phương thức | Đường dẫn | Mục đích |
|---|---|---|
| GET/PUT | `/api/preferences/me/blocked-keywords` | Xem/lưu danh sách cá nhân; PUT nhận `{"keywords":"từ một\ntừ hai"}` |
| POST | `/api/messages/{matchId}` | Gửi văn bản, thêm `replyToId` tùy chọn |
| POST | `/api/messages/{matchId}/{messageId}/recall` | Thu hồi |
| PUT | `/api/messages/{matchId}/{messageId}/pin` | Ghim/bỏ ghim với `{"pinned":true/false}` |
| GET | `/api/messages/{matchId}/pinned` | Danh sách tin ghim |

Client nhận `/user/queue/chat-updated` sau khi transaction commit; `revision` ngăn bản cập nhật
cũ ghi đè tin đã thu hồi. Luồng HTTP vẫn hoạt động khi không có WebSocket.

Kiểm thử:

```sh
./mvnw -Pintegration verify
PLAYWRIGHT_MODULE=/path/to/playwright-core E2E_TEST_BASE_URL=http://127.0.0.1:8094 E2E_ALLOW_TEST_DATA=1 node scripts/chat-actions-smoke.cjs
```

Chỉ chạy script trình duyệt trên app nối `dating_app_test`; script tạo hai tài khoản giả.
Kết quả và ảnh chụp được ghi trong `target/chat-actions-checks/`.

## Bộ lọc Khám phá và hoàn tác bỏ qua

Không cần migration bổ sung cho đợt này. Nếu chưa triển khai đợt chat trước đó, vẫn phải áp dụng migration 008.

`GET /api/discovery` hỗ trợ thêm:

- `interestIds=1&interestIds=2`: tối đa 10 ID hợp lệ; khớp ít nhất một sở thích.
  Danh mục lấy từ `GET /api/interests`. Bỏ tham số để không giới hạn sở thích.
- `activeWithinHours=24`, `72` hoặc `168`: lọc người đang online hoặc hoạt động trong khoảng đã chọn.
  Người đã ẩn trạng thái trực tuyến không xuất hiện khi bật bộ lọc này; không trả thời điểm chính xác.
- Bộ lọc mới được áp dụng trước phân trang và vẫn tuân theo chặn tài khoản, ghép đôi,
  tuổi, khoảng cách, quyền tạm ẩn hồ sơ và tiêu chí hai chiều.

Nút “Hoàn tác bỏ qua” khôi phục hồ sơ vừa bỏ qua và giữ hồ sơ tiếp theo trong hàng đợi.
Tối đa 50 lượt được giữ trong bộ nhớ trang; áp dụng bộ lọc, tải lại trang/danh sách hoặc
Like thành công sẽ xóa lịch sử này. Chức năng không hủy lượt Like hoặc kết nối đã tạo.

```sh
./mvnw -Pintegration verify
PLAYWRIGHT_MODULE=/path/to/playwright-core node scripts/discovery-smoke.cjs
```

Script trình duyệt dùng template/CSS/JS thật với API giả lập để chủ động tạo lỗi và phản hồi
đến sai thứ tự; không tạo tài khoản hoặc thay đổi database. Ảnh chụp/kết quả ở `target/discovery-checks/`.

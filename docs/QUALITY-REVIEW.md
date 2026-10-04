# Rà soát UI/UX và độ ổn định — 03/10/2026

## Thay đổi

- Điều hướng mobile có 5 mục, biểu tượng SVG và số thông báo chưa đọc. Bổ sung nhãn
  Thích/Bỏ qua, vùng chạm lớn hơn và trạng thái tải nằm trong khung hồ sơ.
- Giữ bảng màu rose và font Lora/Inter/Dancing Script đã đóng gói. Sửa các phần tử
  `hidden` bị CSS flex/grid làm hiện lại; nút và nội dung dài phù hợp màn hình nhỏ hơn.
- Gom cập nhật parallax theo frame; dừng hiệu ứng và công việc chờ khi tab ẩn.
  Chế độ giảm chuyển động của hệ điều hành và cài đặt app đều được tôn trọng.
  Trang chat/gọi không tạo nền trái tim trang trí.
- Realtime chờ kết nối thực sự sẵn sàng, dùng lại một STOMP client, phục hồi sau
  timeout và quay lại trang bằng Back. Gửi chat liên tiếp không tạo yêu cầu trùng;
  đồng bộ lại giữ lịch sử cũ, vị trí đọc và trạng thái đã xem.
- Hủy cấp quyền micro hoặc rời trang dọn thiết bị, không gửi bản ghi âm ngoài ý muốn.
  Gọi thoại/video có thể thử lại sau lỗi kết nối hoặc quyền thiết bị.
- Gộp tải thông báo khi sự kiện đến dồn dập; giữ danh sách hiện có khi tải lại lỗi.
- Khám phá xử lý ứng viên theo lô, dừng khi đủ trang và phần tử kế tiếp; gom truy vấn
  liên quan. Ảnh hồ sơ được khóa theo người dùng khi sửa, dồn lại thứ tự sau khi xóa.
  Phản ứng của các tin ghim được tải theo nhóm.
- Nén tài nguyên CSS/JS/SVG. Bộ giám sát cho server 60 giây khởi động và không đổi
  tunnel chỉ vì ứng dụng chưa sẵn sàng.

## Kiểm thử

- Maven package: **59 unit test đạt**, không bỏ qua test.
- JSDOM: **34 ca đạt** — 5 tương tác UI, 8 khởi tạo cuộc gọi, 10 realtime/chat,
  10 vòng đời animation và 1 nhóm thông báo.
- Bộ giám sát: **3 ca đạt**, mô phỏng khởi động chậm, kẹt khởi động và mất đáp ứng
  sau khi đã chạy tốt; không khởi động tiến trình/database trong test.
- Toàn bộ JavaScript qua kiểm tra cú pháp; `git diff --check` sạch.
- Kiểm tra HTTP qua tunnel HTTPS đạt: đăng nhập/đăng xuất, 9 trang chính,
  trang chat và API khám phá, thông báo, hồ sơ, cuộc gọi đang hoạt động, kết nối,
  lịch sử chat và tin ghim. Không gửi tin nhắn hoặc tạo kết nối mới.
- Kiểm tra trực quan trên Safari desktop: đăng nhập, trang chủ và khám phá hiển thị
  dấu tiếng Việt đúng. Khi tăng zoom để kích hoạt bố cục hẹp, thanh điều hướng
  5 mục và huy hiệu thông báo hiển thị đúng; đây chưa phải kiểm tra trên điện thoại thật.
- Đo tài nguyên cục bộ: `app.css` từ **46.428 byte** còn **11.431 byte** khi gzip
  (giảm khoảng 75% dữ liệu truyền cho riêng tệp này).

Chạy lại kiểm thử frontend bằng một bản cài jsdom bên ngoài repository:

```sh
export JSDOM_MODULE=/path/to/node_modules/jsdom
node scripts/ui-interactions-test.cjs
node scripts/call-launcher-test.cjs
node scripts/realtime-lifecycle-test.cjs
node scripts/motion-lifecycle-test.cjs
node scripts/notifications-test.cjs
python3 scripts/supervisor-test.py
./mvnw --batch-mode --no-transfer-progress package
```

`scripts/http-smoke.cjs` kiểm tra trang/API qua HTTPS với tài khoản demo có sẵn
(`PUBLIC_TEST_URL`, `DEMO_EMAIL`, `DEMO_PASSWORD`); ngoài đăng nhập/đăng xuất chỉ gửi GET,
không tạo Like, Match hoặc tin nhắn. Script này kiểm tra phản hồi server, không render UI.

## Giới hạn xác minh

JSDOM giả lập mạng/thiết bị và không đo bố cục hoặc tốc độ vẽ thật. Kết quả trên
không thay thế kiểm tra camera/micro hai thiết bị, Safari/Chrome mobile, gọi xuyên mạng
cần TURN, hay thử tải đông người. Test backend dùng mock, chưa đo số SQL và cạnh tranh
cập nhật ảnh trên MariaDB thật. Trang khám phá rất sâu hoặc lọc hiếm vẫn có thể quét
nhiều lô; chưa có cam kết số người dùng đồng thời.

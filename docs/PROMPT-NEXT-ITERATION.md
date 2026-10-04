# Prompt phát triển Hẹn Gặp — vòng tiếp theo

Sao chép nội dung bên dưới để giao một đợt phát triển mới. Các mục này chưa được
triển khai trong đợt landing/onboarding; đối chiếu lại mã trước khi bắt đầu.

---

Hãy tiếp tục phát triển website **Hẹn Gặp trong repository hiện tại**. Đọc
`AGENTS.md` nếu có, cấu trúc dự án, README, `docs/FEATURES-20261004.md`, hướng dẫn
vận hành và các thay đổi đang có. Giữ chỉnh sửa của người dùng. Triển khai từng
hạng mục đến khi có UI, nghiệp vụ, lưu dữ liệu và kiểm thử hoạt động đầy đủ;
không chỉ tạo mockup hoặc viết kế hoạch.

## Bối cảnh và phạm vi

- Giữ Java Spring Boot, Spring Security, Thymeleaf, Bootstrap, JavaScript thuần,
  MariaDB, WebSocket/STOMP và WebRTC. Không chuyển sang framework khác.
- Giữ CSRF, phân quyền, session và luồng đăng nhập/đăng xuất hiện tại; không mở
  API tài khoản hoặc media riêng cho khách để thuận tiện demo.
- Giữ phong cách lãng mạn hiện đại rose/kem, dark mode tinh tế, khoảng trắng
  thoáng và bộ font tiếng Việt đóng gói. Mở rộng hệ thống motion hiện tại.
- Đã có: landing công khai và demo hư cấu, chuyển cảnh đăng nhập/đăng ký,
  onboarding 4 bước có lưu tiến độ, tối đa 3 câu hỏi cá tính, gợi ý mở lời từ sở
  thích chung, tìm toàn bộ lịch sử chat phía server và mở đoạn hội thoại quanh
  kết quả. Cũng đã có carousel ảnh, Like/Match, chặn/báo cáo, chat text/ảnh/voice/
  vị trí/reply/recall/pin/reaction, gọi thoại/video và lịch sử cuộc gọi. Không
  tạo lại các chức năng này.
- Đã có CI Maven và các script kiểm thử frontend/trình duyệt; mở rộng nền tảng
  đó. Không xem danh mục roadmap cũ là bằng chứng một tính năng còn thiếu.
- Không bịa đánh giá, số người dùng, chỉ số chất lượng hay phần trăm “hợp nhau”.

## 1. Xem ảnh toàn màn hình và sắp xếp ảnh hồ sơ

**Gallery:** mở ảnh hồ sơ và ảnh chat từ UI hiện có. Có trước/sau, đếm ảnh, zoom
và nút đóng; hỗ trợ cảm ứng và bàn phím. Escape đóng, focus ở trong hộp xem ảnh
và trở về đúng phần tử mở khi đóng. Không tạo URL media công khai hoặc bỏ kiểm
tra quyền. Có trạng thái tải, ảnh lỗi và thử lại; ảnh chat đã thu hồi hoặc không
còn được phép xem phải có trạng thái phù hợp. Không làm mất bản nháp chat.

**Thứ tự ảnh:** thêm kéo thả và nút di chuyển trước/sau dễ dùng bằng bàn phím.
Lưu thứ tự thật bằng API, tận dụng `sortOrder`, khóa chủ sở hữu và quy ước avatar
hiện tại. API nhận đúng toàn bộ tập ID ảnh đang có; từ chối ID trùng, thiếu, thừa
hoặc thuộc người khác. Cập nhật trong transaction, không phá unique thứ tự ảnh.
Upload/xóa/đổi avatar đồng thời phải được xử lý rõ, không âm thầm ghi đè thay đổi
mới. Lỗi lưu giữ bản nháp thứ tự và cho thử lại/tải lại.

Tiêu chí: thứ tự tồn tại sau tải lại; hồ sơ và khám phá dùng đúng avatar; người
khác không sửa hoặc đọc ảnh ngoài quyền; đóng gallery/Back/Forward không để lại
khóa cuộn. Chuyển ảnh dùng transform/opacity nhẹ khoảng 180–250 ms, không chạy
animation khi người dùng giảm chuyển động.

## 2. Lời mời hẹn giữa hai người đã kết nối

Thêm một luồng nhỏ trong chat: **Đề xuất buổi hẹn → người nhận đồng ý/từ chối →
người gửi có thể hủy**. Form gồm lời nhắn ngắn, ngày giờ kèm múi giờ rõ ràng và
địa điểm nhập bằng chữ, không tự lấy GPS. Có xem lại chi tiết và trạng thái thật
sau khi tải lại; dùng thông báo trong app và realtime hiện có.

- Chỉ thành viên match đang hoạt động và không bị chặn được đọc/tạo/thay đổi.
  Chỉ người nhận được đồng ý/từ chối lời mời `PENDING`; người gửi được hủy lời
  mời `PENDING`. Khi `ACCEPTED`, cả hai được hủy trước giờ hẹn. `DECLINED`,
  `CANCELLED`, `EXPIRED` không quay về chờ. Lời mời còn chờ quá giờ chuyển thành
  hết hạn; không tự coi một lời mời đã đồng ý là buổi hẹn đã diễn ra.
- Validation độ dài, ngày giờ trong tương lai, thời gian hợp lệ và múi giờ;
  lưu thời điểm theo quy ước UTC hiện có, hiển thị lại đúng giờ địa phương.
- Có chống gửi lặp và kiểm soát cập nhật đồng thời. Hai thao tác cạnh tranh chỉ
  có một kết quả hợp lệ; trả lỗi xung đột dễ hiểu và cập nhật UI từ server.
- Khi block/unmatch, lời mời không còn khả dụng; không phát thông báo trùng,
  không rò rỉ dữ liệu match khác hoặc nội dung vào log.
- Migration chỉ bổ sung schema/index cần thiết, không xóa dữ liệu thật. Không
  tự gửi email/SMS, đặt chỗ, thu phí hoặc chia sẻ với người thứ ba.

UI có loading, empty, error, retry và success. Nút gửi nói rõ đó là lời đề xuất;
không trình bày đề xuất chưa được đồng ý như một lịch hẹn đã xác nhận.

## 3. Chất lượng cuộc gọi có căn cứ

Mở rộng `call.js` bằng `RTCPeerConnection.getStats()`: hiển thị thông tin kết nối
ngắn gọn và các số đo khả dụng như độ trễ, jitter, packet loss. Ghi rõ quy tắc
diễn giải/đơn vị; thiếu mẫu thì hiện “Chưa có dữ liệu”, không đoán số.

Lấy mẫu định kỳ nhẹ trong cuộc gọi, không chồng request; dừng khi kết thúc,
`pagehide` hoặc tab ẩn và tiếp tục hợp lý khi quay lại. Thay peer/phiên gọi hoặc
bộ đếm reset không dùng mẫu cũ. Không hiển thị IP, candidate hoặc credential.
Cảnh báo mạng dao động không nhấp nháy liên tục và không làm gián đoạn âm thanh.

Giữ luồng xin quyền camera/microphone, retry và ICE recovery đang có. Đối chiếu
cấu hình STUN/TURN hiện tại; nếu thiếu TURN, báo chính xác giới hạn kiểm tra giữa
các mạng, không dùng credential giả hoặc tuyên bố đã xác nhận gọi qua 4G.

## 4. Animation và chất lượng UI xuyên suốt

- Responsive từ 360 px đến desktop, không tràn ngang hoặc bị navbar che nút.
  Vùng chạm tối thiểu 44 px, focus rõ, label/aria phù hợp, dark/light dễ đọc.
- Gallery có chuyển cảnh gọn; thứ tự ảnh đổi mượt; xác nhận lời mời có tick hoặc
  ánh sáng nhẹ. Không phát tim liên tục, autoplay media hay intro bắt chờ.
- Dùng transform/opacity, giới hạn phần tử hiệu ứng, dừng khi tab ẩn; tôn trọng
  cả `prefers-reduced-motion` và tùy chọn giảm chuyển động trong app.
- Giữ View Transitions và điều hướng thường, không trì hoãn để đợi animation.
  Back/Forward giữ dữ liệu form/bản nháp, không để overlay hoặc khóa cuộn.
- Ảnh có tỷ lệ/kích thước giữ chỗ. Skeleton không nhấp nháy; mọi thao tác có
  phản hồi tải/thất bại/thử lại. Landing tiếp tục không tải module realtime/call.

## 5. Kiểm thử, CI và bàn giao

Mở rộng CI hiện có để chạy các bộ frontend đã có, pin dependency kiểm thử bằng
lockfile và hướng dẫn một lệnh chạy lại. Sửa các script E2E đang chờ URL đăng
ký/đăng nhập cũ để phù hợp luồng `next=/onboarding`; dùng lại script phù hợp.

E2E phải chạy trên database và uploads riêng, có guard từ chối schema public,
tài khoản hư cấu và dọn riêng dữ liệu do test tạo. Không dựa vào dữ liệu tài
khoản thật. Kiểm tra landing → đăng ký/đăng nhập → onboarding tiếp tục sau →
sửa câu hỏi → match/chat search, rồi gallery/thứ tự ảnh/lời mời hẹn. Thêm test
nghiệp vụ cho ownership, CSRF, validation, trạng thái cạnh tranh và mẫu thống kê
cuộc gọi; không thêm test chỉ lặp lại CSS hoặc implementation.

Kiểm tra trực quan bằng trình duyệt ở desktop/360 px, light/dark, bàn phím,
reduced motion, mạng chậm, lỗi API và Back/Forward. Sửa lỗi console và bố cục
phát hiện được; lưu screenshot/log khi kiểm thử lỗi. Cuộc gọi thiết bị/mạng thật
chỉ báo đạt khi đã thử thật, tách rõ kết quả dùng thiết bị giả lập.

Chạy các kiểm thử hiện có và kiểm thử mới phù hợp. Bàn giao: những gì đã hoạt
động, migration/cấu hình cần thiết, lệnh kiểm thử, kết quả và phần chưa xác minh.
Không tự commit hoặc push Git. Nếu thiếu dịch vụ/credential bên ngoài, hoàn
thiện phần độc lập trước và báo rõ phần phụ thuộc còn thiếu.

**Thứ tự ưu tiên:** gallery → lưu thứ tự ảnh → lời mời hẹn → chất lượng gọi →
CI/E2E. Mỗi mục cần hoạt động và kiểm tra xong trước khi mở rộng sang mục kế tiếp.

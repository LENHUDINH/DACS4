# Hẹn Gặp — Website ghép đôi và trò chuyện

Đợt phát triển 04/10/2026: xem [landing, onboarding, câu hỏi cá tính, tìm chat và kết quả kiểm thử](docs/FEATURES-20261004.md).

Prompt cho đợt tiếp theo: [gallery ảnh, thứ tự ảnh, lời mời hẹn, chất lượng gọi và CI/E2E](docs/PROMPT-NEXT-ITERATION.md).

Link HTTPS của phiên đang chạy nằm trong `logs/current-link.txt`; các link trong báo cáo theo ngày là link lịch sử và có thể đã hết hiệu lực.

Đợt rà soát UI/UX và độ ổn định 03/10/2026: xem [thay đổi, kiểm thử và giới hạn xác minh](docs/QUALITY-REVIEW.md).

Đồ án Java Spring Boot minh họa mô hình **Client–Server** cho dữ liệu và nghiệp vụ, kết hợp **WebRTC Peer-to-Peer** cho cuộc gọi thoại/video. Giao diện được render bằng Thymeleaf, HTML, CSS, JavaScript và Bootstrap.

**Trạng thái ngày 27/09/2026:** theo lựa chọn của người dùng, đã tạo `dating_app_public` trên XAMPP, nạp 10 tài khoản demo cùng hồ sơ/ảnh/sở thích, và khởi động app bằng profile HTTPS `share`. Database `dating_app` cũ bị lỗi 1932 được giữ nguyên. Build đạt 17 unit test; 6 nhóm kiểm tra qua public HTTPS/WSS đã pass, gồm đăng nhập, ảnh, Like/Match, chat/seen và incoming call/reject. Link của phiên hiện tại: <https://molecules-version-powell-trace.trycloudflare.com> (thay đổi khi chạy lại tunnel).

Các module chính từ đăng nhập đến gọi WebRTC đã được triển khai. Kiểm thử Chrome với hai phiên đăng nhập độc lập đã xác nhận Like/Match, random matching, chat realtime, ảnh, ghi âm, vị trí, voice/video và ICE trực tiếp `host → host`. Camera, microphone và GPS trong kiểm thử tự động là thiết bị/dữ liệu giả lập; cần thử thiết bị thật và mạng demo trước buổi bảo vệ. Lượt kiểm thử đầy đủ ngày 24/09 dùng database riêng `dating_app_test`; lượt kiểm tra link công khai ngày 27/09 dùng cặp tài khoản demo số 05 trong `dating_app_public`.

## Công nghệ

| Thành phần | Lựa chọn |
|---|---|
| Java | 21 LTS |
| Spring Boot | 3.5.16 |
| Maven | Maven Wrapper 3.9.16 |
| Backend | Spring MVC, Spring Security, Spring Data JPA, Hibernate, Validation |
| Database | MySQL-compatible service trong XAMPP; máy phát triển hiện dùng MariaDB 10.4.28 |
| JDBC | MariaDB Connector/J 3.5.8 |
| Frontend | Thymeleaf, HTML5, CSS3, JavaScript thuần, Bootstrap 5.3.8 |
| Realtime | Spring WebSocket/STOMP và STOMP.js 7.3.0 |
| Voice/video | Browser WebRTC API, Spring STOMP chỉ làm signaling |
| Upload | Apache Tika Core 3.3.2, lưu file ngoài JAR/classpath |

Spring Boot quản lý version cho các dependency Spring/Hibernate. Chạy website không cần Node.js, Docker, Redis hay cài Maven toàn hệ thống. Node.js/Playwright chỉ là công cụ kiểm thử trình duyệt tùy chọn.

## Chuẩn bị database bằng XAMPP

Máy hiện tại đã dùng **`dating_app_public`**, ảnh tại **`uploads/public`**. Hai file runtime root `application-local.properties` và `application-share.properties` lưu lựa chọn này và được Git ignore; không cần import lại. `dating_app` cũ không phải database đang phục vụ web. Hướng dẫn dưới đây dùng khi cài mới, với tên database chuẩn của schema snapshot.

1. Mở XAMPP và khởi động MySQL/MariaDB trên cổng `3306`.
2. Mở phpMyAdmin, kiểm tra `dating_app` chưa có dữ liệu cần giữ. Nếu đã có database cùng tên, sao lưu và kiểm tra schema trước khi import; `dating_app.sql` dành cho một database mới/rỗng và không drop database cũ.
3. Import `database/dating_app.sql`. Script tạo database `dating_app`, các bảng, khóa và index. Hibernate dùng `ddl-auto=validate`, vì vậy ứng dụng không tự sửa schema.
4. Chọn database `dating_app`, rồi import `database/demo-data.sql` để thêm danh mục sở thích giả lập. File này không thêm tài khoản người dùng.

Cấu hình local mặc định khớp XAMPP đã kiểm tra:

```text
Host: localhost
Port: 3306
Database: dating_app
Username: root
Password: (để trống)
```

Project dùng MariaDB driver vì dịch vụ MySQL trong bộ XAMPP của máy phát triển báo engine MariaDB. Nếu môi trường khác có Oracle MySQL, hãy kiểm tra driver/engine và các ràng buộc SQL trước khi đổi cấu hình.

## Build và chạy

Cần cài JDK 21. Mở IDE tại thư mục có `pom.xml`; chọn JDK 21 cho Project SDK, Maven importer và Maven runner.

macOS/Linux:

```sh
./mvnw --version
./mvnw clean test
./mvnw spring-boot:run
```

Windows PowerShell:

```powershell
java -version
.\mvnw.cmd clean test
.\mvnw.cmd spring-boot:run
```

Sau khi server khởi động, mở <http://localhost:8080>, đăng ký hai tài khoản bằng giao diện và tạo hồ sơ cho cả hai. Không có tài khoản demo hard-code trong SQL.

Lượt chạy ngày 24/09/2026: bản JAR đã khởi động thành công ở cổng 8080 với `dating_app` trên XAMPP 3306, Hibernate schema validation đạt; trang đăng nhập và CSS trả HTTP 200. Đây là kết quả lịch sử; ngày 27/09 instance mới dùng `dating_app_public`. Sau khi tắt server hoặc khởi động lại máy, dùng launcher ở phần chia sẻ Internet để lấy link mới.

Các biến môi trường có thể dùng để ghi đè cấu hình:

| Biến | Giá trị mặc định | Mục đích |
|---|---|---|
| `DB_URL` | `jdbc:mariadb://localhost:3306/dating_app` | JDBC URL |
| `DB_USERNAME` | `root` | Tài khoản database |
| `DB_PASSWORD` | Rỗng | Mật khẩu database |
| `SERVER_PORT` | `8080` | Cổng HTTP |
| `APP_UPLOAD_DIR` | `./uploads` | Thư mục file runtime, ngoài classpath |
| `WEBSOCKET_ALLOWED_ORIGINS` | localhost/127.0.0.1 trên HTTP/HTTPS | Origin được phép mở `/ws`, phân cách bằng dấu phẩy |
| `WEBRTC_STUN_URLS` | `stun:stun.l.google.com:19302` | Danh sách STUN URL |
| `WEBRTC_TURN_URLS` | Rỗng | TURN URL tùy chọn |
| `WEBRTC_TURN_USERNAME` | Rỗng | TURN username tùy chọn |
| `WEBRTC_TURN_CREDENTIAL` | Rỗng | TURN credential tùy chọn |
| `APP_MAIL_DEV_MODE` | `true` | Lưu email vào outbox; chuyển `false` khi đã cấu hình SMTP |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` | `localhost`, `587`, rỗng, rỗng | Máy chủ SMTP và thông tin đăng nhập |
| `APP_MAIL_FROM` | Rỗng | Địa chỉ gửi đã xác minh ở nhà cung cấp SMTP |
| `APP_PUBLIC_URL` | `http://localhost:8080` | URL công khai dùng trong link email |

Ví dụ ghi đè tài khoản và đường dẫn upload trên macOS/Linux:

```sh
export DB_USERNAME=root
export DB_PASSWORD=''
export APP_UPLOAD_DIR="$PWD/uploads"
./mvnw spring-boot:run
```

Các request thay đổi dữ liệu cần CSRF. Đăng ký tài khoản trong website; password được hash BCrypt. Ảnh profile giới hạn 10 MiB, ảnh tin nhắn 10 MiB, voice 15 MiB và tối đa 10 phút. Media được đọc qua endpoint có xác thực và kiểm tra quyền; MySQL giữ metadata/path, không giữ nội dung file.

## Chia sẻ web cho điện thoại và máy tính khác

### Link HTTPS dùng thử từ máy đang chạy XAMPP

Phương án này giữ Java, database và ảnh trên máy hiện tại; Cloudflare Tunnel cung cấp đường dẫn HTTPS công khai. Người nhận không cần cài phần mềm hoặc dùng cùng Wi-Fi. Quick Tunnel dành cho phát triển/demo, không có cam kết uptime và URL thay đổi khi tạo phiên mới. Máy chủ phải bật, có Internet và XAMPP hoạt động. [Tài liệu Quick Tunnels](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/).

Chuẩn bị JDK 21, Python 3, XAMPP, database đọc được và `cloudflared`. Máy hiện tại đã có binary chính thức tại `.tools/cloudflared` (macOS ARM64); thư mục này không được commit. Trên máy khác cài theo [hướng dẫn Cloudflare](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/), hoặc đặt `CLOUDFLARED_BIN` tới executable đã cài.

Từ root project:

```sh
./mvnw --batch-mode --no-transfer-progress package
python3 scripts/share-public.py
```

Launcher kiểm tra JAR còn mới và cổng trống, tạo tunnel rồi chạy một Java instance với profile `share`. Khi app khởi động được sẽ in `https://...trycloudflare.com`; mở và gửi chính link này cho người khác. Nếu app dừng vì lỗi database, launcher tự dừng tunnel. Log nằm ở `logs/public-YYYYMMDD-HHMMSS/`. Ctrl+C dừng Java/tunnel do launcher tạo, XAMPP vẫn chạy.

Nếu ứng dụng local cũ đang chạy trên 8080, dừng nó trước. Hệ thống queue/call dùng memory nên chỉ chạy một Java instance trên mỗi database. Khi có cấu hình database/upload riêng đã được xác nhận, truyền `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `APP_UPLOAD_DIR` bằng biến môi trường trước khi chạy launcher. Không truyền mật khẩu trên command line hoặc commit vào Git.

Profile `share` bật Secure session cookie, xử lý `X-Forwarded-Proto` từ proxy loopback và chỉ bind `127.0.0.1`. Launcher chỉ cho phép WebSocket từ đúng hostname HTTPS được cấp. Frontend dùng URL tương đối và tự chuyển `/ws` thành WSS theo trang đang mở. Dùng link HTTPS để đăng nhập; HTTP localhost không phải địa chỉ truy cập cho profile này. [Spring Boot: chạy sau proxy](https://docs.spring.io/spring-boot/3.5/how-to/webserver.html#howto.webserver.use-behind-a-proxy-server).

### Kết quả và cách mở lại phiên demo trên máy này

Đã chạy `scripts/check-public-demo.cjs` qua link Internet: hai phiên Chrome độc lập (desktop và viewport mobile), session cookie Secure/HttpOnly, CSRF cookie Secure, WSS kết nối được, ảnh trả 200, mutual Like tạo Match, tin nhắn tới bên kia realtime và có seen receipt, cuộc gọi đến/từ chối được chuyển tiếp; không có uncaught JavaScript error. Kết quả/screenshot ở `target/public-checks/`. Đây là kiểm tra trình duyệt mô phỏng mobile, chưa phải kiểm tra điện thoại thật hoặc kết nối media qua mạng 4G.

Cặp `demo.nam05@example.test` và `demo.nu05@example.test` đã có Match/tin nhắn demo do kiểm tra. Các tài khoản 01–04 có thể dùng để thử ghép mới. Mật khẩu mẫu vẫn là `DemoMatch2026!`.

Sau khi tắt máy: bật MySQL trong XAMPP, mở terminal tại root project và chạy `python3 scripts/share-public.py`. Cấu hình runtime đã lưu database `dating_app_public` và storage `uploads/public`; launcher sẽ in link HTTPS mới. Giữ máy thức và có mạng trong thời gian chia sẻ. Chỉ cần build lại khi sửa source/config trong `src/main`.

Bản sao demo ngày 27/09 ở `logs/backups/dating_app_public-20260927.sql` và `logs/backups/uploads-public-20260927.tgz`; SQL chứa schema/dữ liệu lúc backup, file tar chứa ảnh cùng metadata seed. Đây là snapshot bộ demo, không tự backup những thay đổi về sau. Chỉ phục hồi SQL khi đã xác nhận đúng database đích vì dump có lệnh thay bảng; không import đè dữ liệu mới cần giữ.

### Cuộc gọi giữa các mạng và thiết bị

HTTPS cho phép trình duyệt xin quyền camera, microphone và vị trí. Người dùng vẫn cần tự cấp quyền. Chat/ảnh/voice message đi qua server; luồng âm thanh/video trực tiếp của cuộc gọi dùng WebRTC.

STUN đã có sẵn, nhưng không bảo đảm gọi được giữa mọi mạng Wi-Fi/4G/NAT. Khi có dịch vụ TURN, đặt ba biến `WEBRTC_TURN_URLS`, `WEBRTC_TURN_USERNAME`, `WEBRTC_TURN_CREDENTIAL` theo nhà cung cấp trước khi khởi động. TURN không tự được cung cấp bởi tunnel; hiện chưa có thông tin TURN để cấu hình. Chỉ dùng credential TURN dành riêng cho demo, có giới hạn/hạn dùng; khi triển khai lâu dài cần cấp credential ngắn hạn cho phiên đăng nhập.

Chưa xác nhận camera/microphone thật trên iOS/Android, mạng di động hoặc TURN. Cần kiểm tra các thiết bị mục tiêu trước khi khẳng định tất cả thiết bị đều gọi được.

### Chạy lâu dài 24/7

Cần một máy chủ luôn bật, quyền triển khai, domain/HTTPS và database/upload storage bền vững. Chưa có VPS/domain được cung cấp trong phiên làm việc này. Sau khi có máy chủ, cấu hình một Java instance, reverse proxy HTTPS, database chỉ truy cập nội bộ, tài khoản DB riêng, backup cả SQL và uploads, và TURN cho mạng khó kết nối. Giữ stack Java/Spring/MySQL-compatible; việc đưa database khỏi XAMPP local cần thống nhất với yêu cầu môn học trước khi chuyển dữ liệu.

### Sự cố database phát hiện ngày 27/09/2026

`information_schema.tables` vẫn liệt kê 15 bảng, nhưng `INNODB_SYS_TABLES` không có entry cho `dating_app/%`; đọc `users` và `calls` báo lỗi 1932. Đây là dấu hiệu metadata bảng và InnoDB không khớp, chưa đủ bằng chứng để kết luận nguyên nhân hoặc mất dữ liệu vĩnh viễn. Hibernate validate có thể đi qua metadata, nhưng app dừng khi truy vấn bảng thực tế ở startup.

Người dùng đã chọn tạo database demo mới. Đã nạp schema v1 và danh mục vào `dating_app_public`, tạo lại 10 hồ sơ mẫu; bảng users/profiles/profile_images đều đọc được và có 10 bản ghi sau khi seed. Không DROP hoặc ghi đè `dating_app`, không thay `ibdata1`. Database mới không chứa tài khoản/chat cũ. Storage/seed manifest mới nằm ở `uploads/public`, độc lập với ảnh/manifest cũ.

## Giao diện, hiệu ứng chuyển động và tính năng bổ sung (27/09/2026)

Các bổ sung dưới đây giữ nguyên kiến trúc Java/Spring/Thymeleaf; đã build, chạy qua link HTTPS công khai và 17/17 unit test vẫn đạt.

### Hiệu ứng chuyển động & tối ưu giao diện

- **Hệ token màu + chuyển động** trong `src/main/resources/static/css/app.css`: reveal khi cuộn trang, fade/rise khi tải, micro-interaction cho nút (nhấn/ripple), nâng thẻ khi hover, bong bóng chat trượt vào, toast trượt vào, hiệu ứng trái tim bay khi match, vòng xoay "orbit" ở trang chủ.
- Tôn trọng `prefers-reduced-motion`: toàn bộ animation tự tắt khi người dùng bật giảm chuyển động.
- Có lưới an toàn: nội dung không bao giờ bị ẩn vĩnh viễn nếu IntersectionObserver lỡ bỏ sót phần tử.
- **Chế độ tối (dark mode)**: script trong `fragments/layout.html` áp `data-theme` trước khi vẽ trang (không nhấp nháy), lưu lựa chọn vào `localStorage` khóa `hg-theme`, mặc định theo `prefers-color-scheme`. Nút chuyển nằm trên navbar và tự thêm nút nổi ở trang đăng nhập/đăng ký.
- **Toast thông báo**: `App.toast(message, type)` trong `app.js`, tự hiện khi có thông báo realtime (tin nhắn/kết nối/cuộc gọi).

### Tính năng mới

- **Thẻ khám phá kiểu vuốt** (`/discovery`): bộ bài một thẻ, kéo phải để thích / kéo trái để bỏ qua, hỗ trợ nút và phím `←`/`→`, ảnh dạng carousel trong thẻ, hiệu ứng "Thích/Bỏ qua" khi kéo, chúc mừng khi ghép đôi.
- **Carousel nhiều ảnh hồ sơ**: helper dùng chung `App.photoCarousel(images)` với chấm chỉ mục, mũi tên và thao tác vuốt; áp dụng cho hồ sơ công khai, hồ sơ của bạn và thẻ khám phá. Backend đã hỗ trợ tối đa 6 ảnh, đặt ảnh đại diện và thứ tự từ trước.
- **Trạng thái online/offline**: endpoint mới `GET /api/presence/matches` trả về danh sách người đang online trong các kết nối đang hoạt động; giao diện hiển thị chấm xanh (có nhịp) ở danh sách Kết nối và tiêu đề cuộc trò chuyện, cập nhật realtime qua `/user/queue/presence`.
- **Emoji + reactions trong chat**: thả hoặc nhấp lại một emoji để thêm/bỏ cảm xúc trên từng tin nhắn, hiển thị chip cảm xúc kèm số lượng; có bảng chọn emoji để chèn vào ô soạn tin. Đồng bộ hai chiều qua `/user/queue/chat-reaction`. REST: `POST /api/messages/{matchId}/{messageId}/reactions`; STOMP: `/app/chat.react`.

**Lưu ý migration database:** tính năng reactions cần bảng `message_reactions`. `database/dating_app.sql` mới đã có sẵn bảng này cho cài đặt mới. Với database đã tạo trước đó (gồm `dating_app_public` hiện tại), chạy một lần `database/migrations/20260927_add_message_reactions.sql`. Hibernate dùng `ddl-auto=validate` nên app sẽ không tự thêm bảng; thiếu bảng thì app dừng khi khởi động.

Emoji hợp lệ (server kiểm tra, khớp `ChatService.ALLOWED_REACTIONS`): ❤️ 😂 😍 😮 😢 👍 🔥 👏 🎉 😊 😅 🙌.

## Kiến trúc và luồng demo

```mermaid
flowchart LR
    A[Browser A] -->|HTTP, REST, STOMP| S[Spring Boot]
    B[Browser B] -->|HTTP, REST, STOMP| S
    S -->|JPA / Hibernate| D[(MySQL / MariaDB)]
    S -->|Upload/download có ACL| F[(Thư mục uploads)]
    A <-->|SDP / ICE qua STOMP| S
    B <-->|SDP / ICE qua STOMP| S
    A <-->|WebRTC media P2P khi kết nối trực tiếp| B
```

- **Client–Server:** đăng ký/đăng nhập, hồ sơ, tìm kiếm, Like/Match, hàng chờ, lịch sử chat, upload, notification, Block/Report và quyền truy cập.
- **Realtime:** WebSocket endpoint `/ws`; client gửi lệnh tới `/app/chat.*` và `/app/call.*`; server gửi dữ liệu tới các user queue riêng dưới `/user/queue/*`. Giao diện gửi text qua HTTP để biết kết quả lưu trước khi xóa bản nháp, người nhận vẫn nhận realtime qua STOMP. Subscription được đăng ký lại khi kết nối phục hồi; chat tải lại lịch sử sau reconnect.
- **Peer-to-Peer:** server xác thực và chuyển SDP Offer/Answer cùng ICE Candidate. Sau signaling, WebRTC truyền media giữa browser nếu ICE thương lượng được đường trực tiếp. TURN có thể relay media khi mạng cần; khi đó phải trình bày là relay qua TURN, không phải direct P2P.

Hồ sơ cần tên, ngày sinh đủ 18 tuổi, giới tính, đối tượng muốn tìm, khu vực và ít nhất một ảnh mới được tìm ghép. Chia sẻ vị trí trong chat yêu cầu nhấn nút và xác nhận. Discovery chỉ hiển thị khoảng cách ước tính, không trả tọa độ chính xác của người khác.

Các trang có sẵn: `/login`, `/register`, `/home`, `/profile`, `/profile/edit`, `/profiles/{userId}`, `/discovery`, `/random-match`, `/matches`, `/chat/{matchId}`, `/call/{callId}`, `/notifications`, `/settings`.

REST API thường dùng:

| Nhóm | Endpoint chính |
|---|---|
| Auth | `GET /api/auth/csrf`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout` |
| Hồ sơ | `GET/PUT /api/profile/me`, `GET /api/profiles/{userId}`, `GET/PUT /api/preferences/me`, `POST /api/profile/images` |
| Discovery | `GET /api/discovery`, `POST /api/likes/{userId}`, `GET /api/matches`, `DELETE /api/matches/{matchId}` |
| Ghép ngẫu nhiên | `POST /api/matching/start`, `GET /api/matching/status`, `POST /api/matching/cancel` |
| Chat | `GET/POST /api/messages/{matchId}`, `POST /api/messages/{matchId}/location`, `POST /api/messages/{matchId}/image`, `POST /api/messages/{matchId}/voice` |
| Cuộc gọi | `GET /api/calls/active`, `GET /api/calls/{callId}`, `GET /api/webrtc/ice-config`; thao tác gọi/signaling dùng STOMP |
| An toàn | `POST/DELETE /api/users/{userId}/block`, `GET /api/blocks`, `POST /api/users/{userId}/reports` |

Contract chi tiết và cách hoạt động nằm trong [PLAN.md](PLAN.md). Mỗi cặp Like hai chiều tạo một Match; Match random được tạo khi hai user cùng ở trạng thái tìm và thỏa preferences hai chiều. Queue chạy trong bộ nhớ một instance và hết hạn sau 120 giây; restart server sẽ xóa các lượt đang chờ.

## Kịch bản demo

### 10 tài khoản mẫu đã tạo trên XAMPP local

Đã tạo lại qua API ngày 27/09/2026 trong `dating_app_public`, gồm 5 nam và 5 nữ. Mỗi hồ sơ có ngày sinh (22–26 tuổi tại thời điểm tạo), chiều cao, cân nặng, quê quán, giới thiệu, 3 sở thích và một ảnh đại diện minh họa riêng. Tên hiển thị có `(Demo)` và giới thiệu ghi rõ hồ sơ giả lập.

**Mật khẩu chung: `DemoMatch2026!`** — chỉ dành cho các tài khoản demo local này.

| Email | Tên | Giới tính |
|---|---|---|
| demo.nam01@example.test | Nguyễn Minh Khang | Nam |
| demo.nam02@example.test | Trần Gia Huy | Nam |
| demo.nam03@example.test | Lê Hoàng Nam | Nam |
| demo.nam04@example.test | Phạm Đức Anh | Nam |
| demo.nam05@example.test | Võ Nhật Minh | Nam |
| demo.nu01@example.test | Nguyễn Ngọc Linh | Nữ |
| demo.nu02@example.test | Trần Thảo Vy | Nữ |
| demo.nu03@example.test | Lê Khánh An | Nữ |
| demo.nu04@example.test | Phạm Bảo Ngọc | Nữ |
| demo.nu05@example.test | Đặng Mai Chi | Nữ |

Các tài khoản chọn tìm mọi giới tính, tuổi 18–99, không giới hạn khoảng cách/thành phố. Vị trí mẫu là tâm thành phố Đà Nẵng, không phải địa chỉ nhà thật. Nếu tài khoản của bạn không thấy các hồ sơ, kiểm tra bộ lọc tuổi, thành phố và khoảng cách trong Cài đặt/Khám phá.

Mở Chrome thường cho tài khoản của bạn và cửa sổ ẩn danh cho một tài khoản demo. Like hai chiều để tạo Match, hoặc cùng mở Ghép ngẫu nhiên và bấm tìm kiếm. Tài khoản demo không tự online, tự thích lại hoặc tự trả lời tin nhắn. Không cần import thêm SQL.

Script tạo dữ liệu: `scripts/create-demo-accounts.cjs`; dùng Playwright Core bên ngoài project như phần kiểm thử browser, chạy với `CREATE_DEMO_ACCOUNTS=1`. Script mặc định chỉ kết nối localhost, dùng API đăng ký/hồ sơ/upload, lưu tiến độ mặc định trong `uploads/demo-seed/accounts.json`; instance mới dùng `DEMO_SEED_DIR=uploads/public/demo-seed` để tách khỏi database cũ. Chỉ chạy seed bằng profile local; profile share dùng cookie HTTPS. Nếu gặp email có sẵn ngoài manifest, script dừng thay vì ghi đè. Giữ manifest cùng database; không chạy lại sau khi xóa manifest nếu các email này vẫn tồn tại.

### Luồng trình diễn

1. Khởi động XAMPP và ứng dụng, đăng ký User A và User B ở hai cửa sổ/trình duyệt độc lập.
2. Hoàn thiện hồ sơ: A chọn tìm nam, B chọn tìm nữ; đặt tuổi/khoảng cách phù hợp, đặt vị trí gần nhau nếu muốn lọc khoảng cách, thêm ít nhất một ảnh.
3. Thử Discovery → Like A sang B rồi Like B sang A; mở Matches và chat.
4. Trong chat gửi text, ảnh, voice và vị trí. Kiểm tra notification và quyền Unmatch/Block.
5. Để thử Random Match, tạo thêm C và D chưa từng ghép với nhau; hoàn thiện hồ sơ, chọn `ANY`, để khoảng cách không giới hạn nếu chưa đặt vị trí, rồi nhấn “Bắt đầu tìm kiếm” ở cả hai trang `/random-match`. Baseline hiện không tái mở cặp đã Unmatch/Block.
6. Để thử voice/video, cả hai browser cần kết nối realtime. Nhấn gọi ở chat, chấp nhận ở browser còn lại và cho phép microphone/camera.
7. Xác nhận P2P bằng WebRTC `getStats()`/selected candidate pair. Nếu candidate `relay` được chọn thì TURN đang chuyển tiếp media. Gọi từ hai thiết bị qua LAN cần HTTPS/WSS và cấu hình chính xác `WEBSOCKET_ALLOWED_ORIGINS`; localhost HTTP chỉ phù hợp demo trên cùng máy.

## Kiểm thử và trạng thái

```sh
./mvnw clean test
for file in src/main/resources/static/js/*.js; do node --check "$file"; done
```

Unit test hiện có 17 test: Auth 4, Age 2, Distance 4, MatchingCoordinator 2, CallService 1, IntegrationDatabaseGuard 3 và WebSocketPrincipal 1. Test mới xác nhận handler STOMP dùng danh tính từ session, không lấy userId trong payload, và dọn security context sau xử lý. Maven verify đã đạt 17/17 unit test và 1/1 integration test; JavaScript cũng qua `node --check`.

Integration test `DatabaseSchemaIT` khởi động Spring context, xác nhận Hibernate schema validation và kết nối MariaDB. Profile `integration` mặc định chỉ dùng `dating_app_test`; `IntegrationDatabaseGuard` từ chối URL trỏ sang schema khác. Lệnh `TEST_DB_URL='jdbc:mariadb://127.0.0.1:3308/dating_app_test' TEST_DB_USERNAME=root ./mvnw --batch-mode --no-transfer-progress -Pintegration verify` đã pass trên MariaDB tạm 10.4.28 với schema riêng này. Để chạy tại máy demo, cần tạo/import snapshot vào một database test riêng rồi dùng `TEST_DB_URL`, `TEST_DB_USERNAME`, `TEST_DB_PASSWORD` và `TEST_APP_UPLOAD_DIR`; không trỏ profile test vào `dating_app`.

Kiểm thử browser ngày 24/09/2026 đạt 13 nhóm kiểm tra: đăng ký/đăng nhập, lưu hồ sơ và avatar, giao diện desktop/mobile, mutual Like, text/seen/typing, ảnh/ghi âm/vị trí, reconnect, video, voice, từ chối cuộc gọi, responsive 360 px, random matching và quyền truy cập/chặn. Không có lỗi JavaScript chưa được xử lý. WebRTC ghi nhận candidate `host → host` và dữ liệu nhận được; kết quả chỉ chứng minh P2P trong môi trường cùng máy này.

Để chạy lại browser test, mở app ở cổng riêng với `DB_URL` trỏ vào `dating_app_test`, rồi dùng Node.js và Chrome đã cài:

```sh
npm install --prefix /tmp/dacs4-browser-tools playwright-core
PLAYWRIGHT_MODULE=/tmp/dacs4-browser-tools/node_modules/playwright-core \
E2E_TEST_BASE_URL=http://localhost:18083 E2E_ALLOW_TEST_DATA=1 \
node scripts/browser-smoke.cjs
```

Script mặc định dùng Chrome macOS tại `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`; môi trường khác đặt `CHROME_EXECUTABLE` tới executable tương ứng. `E2E_ALLOW_TEST_DATA=1` xác nhận tạo bốn tài khoản giả; chỉ trỏ tới instance/database thử nghiệm. Kết quả và screenshot nằm ở `target/ui-checks/` (`results.json`, `webrtc.json`). Không cần cài npm package vào project. Nếu browser test thất bại, xem `failure.json`; kết quả cũ trong thư mục không thay thế exit code của lần chạy mới.

Còn cần kiểm thử mic/camera/GPS thật, hai thiết bị qua HTTPS, mạng cần TURN và tình huống nhiều tab cùng điều khiển một cuộc gọi. Đây không phải các trường hợp đã được xác nhận bằng fake media.

## Cấu trúc chính

```text
database/                  SQL schema v1 và danh mục demo
scripts/browser-smoke.cjs   Kiểm thử Chrome tùy chọn trên database riêng
src/main/java/com/datingapp/
  controller/               REST và page controller
  dto/                      Request/response tách khỏi entity
  entity/ repository/        JPA mapping và truy vấn
  service/                   Nghiệp vụ/transaction/authorization
  security/ config/          Session, CSRF, Spring config
  websocket/                 STOMP, queue, presence, WebRTC signaling
  storage/                   Kiểm tra và lưu file runtime
src/main/resources/
  templates/                 Thymeleaf pages/fragments
  static/                    CSS, JavaScript, Bootstrap, STOMP.js
PLAN.md                      Master plan, schema/API/security/phase notes
README.md                    Hướng dẫn chạy và demo
```

Upload files nằm ngoài `src/main/resources/static` và được bỏ qua bởi Git. Không commit dữ liệu người dùng, file uploads, TURN secrets hoặc credentials database.


## Giao diện chuyển động lấy cảm hứng từ scenery

Cảnh SVG nhiều lớp ở đăng nhập/đăng ký và trang chủ được render ngay bởi Thymeleaf. `fragments/scenery.html` dùng chung cho các trang; không cần tải ảnh, font hoặc thư viện chuyển động bên ngoài. `motion.css` định nghĩa cảnh hoàng hôn, dark mode, phản hồi hover/focus/press, quỹ đạo ghép đôi và chuyển cảnh trang. `motion.js` bổ sung parallax theo con trỏ/cuộn, reveal và lời chào một lần sau đăng nhập.

Font nội dung và nút dùng Inter variable đóng gói tại `static/vendor/inter`, hỗ trợ dấu tiếng Việt và độ đậm 100–900. Tiêu đề dùng Lora, tên thương hiệu dùng Dancing Script, đóng gói tại `static/vendor/lora` và `static/vendor/dancing-script` với giấy phép OFL. Hai bộ chữ lãng mạn hỗ trợ tiếng Việt và độ đậm 400–700; Lora có cả nét nghiêng. Layout chung tải sớm font thương hiệu, tiêu đề và hai bộ Inter Latin/tiếng Việt; `font-display: swap` cùng font hệ thống dự phòng giữ nội dung đọc được khi font chưa tải. Các biến `--font-sans`, `--font-display`, `--font-romantic`, `--lh-display`, `--lh-heading`, `--lh-body` trong `app.css` điều khiển kiểu chữ cho cả giao diện sáng và tối. Khi triển khai, cần đóng gói đầy đủ thư mục font cùng CSS.

Bố cục dùng các điểm gãy 992, 768 và 576 px. Thanh điều hướng dưới chia đều bốn cột trên tablet và điện thoại; vùng chat co theo chiều cao màn hình; thẻ, nút và form được phép xuống dòng khi không đủ chỗ. Kiểm tra giao diện ở các độ rộng nhỏ, vừa và lớn sau khi thay đổi `app.css`, `motion.css` hoặc layout chung.

Các thao tác tạo tin nhắn, cuộc gọi và báo cáo dùng `App.requestId()` để hỗ trợ HTTP trên mạng nội bộ khi trình duyệt không cung cấp `crypto.randomUUID`. Gửi tin, cảm xúc và vị trí dùng REST để phản hồi lỗi trực tiếp; realtime cập nhật bên nhận và tự thử kết nối lại. Lỗi tải ghim không chặn gửi tin. Hiệu ứng hover giới hạn số hạt tim, không chạy trong vùng chat/cuộc gọi và tôn trọng tùy chọn giảm chuyển động. Ghi âm/cuộc gọi vẫn cần HTTPS hoặc localhost để trình duyệt cho phép microphone/camera.

Kiểm tra tương tác không ghi database: cài `jsdom` vào thư mục công cụ riêng rồi chạy `JSDOM_MODULE=/tmp/dacs4-ui-tests/node_modules/jsdom node scripts/ui-interactions-test.cjs`. Script kiểm tra UUID trên HTTP, thử lại khởi tạo chat, gửi tin khi realtime/ghim lỗi, giữ bản nháp khi gửi thất bại, emoji và giảm chuyển động.

Điều hướng dùng native cross-document View Transitions nếu trình duyệt hỗ trợ; link, biểu mẫu và lịch sử vẫn do trình duyệt xử lý. Không có thời gian chờ giả hoặc SPA router. Khi không hỗ trợ, trang tải bình thường. Reduced motion tắt parallax, reveal và chuyển cảnh; nội dung vẫn hiển thị nếu JavaScript không chạy. Cuộc gọi được loại khỏi chuyển cảnh khi trình duyệt cung cấp sự kiện điều hướng tương ứng.

Cờ chào mừng được tạo sau phản hồi đăng nhập thành công, tiêu thụ một lần ở `/home` và hết hạn sau hai phút. Không lưu tên hoặc dữ liệu hồ sơ trong cờ. Trạng thái ghép đôi bám theo server; hiệu ứng tìm kiếm dừng khi hủy/hết hạn/ghép thành công. Tin nhắn mới có hiệu ứng ngắn, lịch sử không chạy lại và tin đến không ép cuộn khi người dùng đang đọc phía trên.

Kiểm tra giao diện trên **instance dùng database thử nghiệm riêng**, không dùng instance chia sẻ dữ liệu thật:

```sh
PLAYWRIGHT_MODULE=/tmp/dacs4-browser-tools/node_modules/playwright-core \
E2E_TEST_BASE_URL=http://127.0.0.1:18084 E2E_ALLOW_TEST_DATA=1 \
node scripts/motion-smoke.cjs
```

Script tạo tài khoản giả, kiểm tra đăng nhập/lời chào, điều hướng/Back, realtime, matching/cancel, chat, mobile, dark mode, reduced motion, JavaScript/storage bị tắt. Ảnh và kết quả nằm ở `target/motion-checks/`. Sau khi thay source, chạy `./mvnw package`, rồi khởi động lại ứng dụng để bản JAR đang chạy nhận giao diện mới.


Hiệu ứng tình yêu bổ sung: trái tim trôi trong cảnh minh họa, nhịp tim và sao lấp lánh; biểu tượng trên thẻ phản hồi khi hover/focus; phong thư khi Like hai chiều tạo Match; các hạt trái tim ngắn tại vị trí tương tác sau phản hồi thành công. Chuyển động nền chỉ chạy khi cảnh nằm trong vùng nhìn và tab đang hiển thị. Hạt trang trí không nhận chuột, tự dọn sau hiệu ứng, giới hạn 24 hạt trên desktop/12 trên thiết bị cảm ứng và tắt với reduced motion. Kiểm thử motion có kiểm tra Like thất bại không phát tim, Like thành công có hiệu ứng và cảnh ngoài màn hình ngừng chuyển động.

### Kiểm thử bảng gọi và WebRTC

Bảng gọi dùng chung trên các trang đã đăng nhập, hỗ trợ gọi thoại/video, nhận/từ chối,
thu gọn, mic/camera/âm thanh và thời lượng. Các lệnh bắt đầu/nhận/hủy/kết thúc dùng
HTTP có phản hồi; SDP và ICE vẫn truyền qua WebSocket. Khi mở nhiều tab, chỉ tab
bắt đầu hoặc nhận cuộc gọi mới giữ thiết bị. Chuyển sang tài liệu khác hoặc đóng
trang đang gọi sẽ kết thúc cuộc gọi; thu gọn bảng để tiếp tục trò chuyện trên trang.

Chạy kiểm thử độc lập bằng Chrome với thiết bị giả lập (không tạo tài khoản, không
chạm cơ sở dữ liệu):

```bash
node scripts/call-smoke.cjs /tmp/dacs4-browser-tools/node_modules/playwright-core
```

Có thể đặt `PLAYWRIGHT_MODULE` và `CHROME_EXECUTABLE` nếu dùng vị trí khác. Kết quả
và ảnh desktop/mobile, sáng/tối được ghi vào `target/call-checks/`. Bộ này dùng
WebRTC thật trong trình duyệt với HTTP/signaling giả lập; cần kiểm tra thêm trên
hai thiết bị và mạng thật để đánh giá chất lượng âm thanh, camera và TURN.

Lịch sử chat dùng `GET /api/messages/{matchId}/timeline`: tin nhắn và các cuộc gọi
đã kết thúc được phân trang chung theo thời gian. Cuộc gọi cũ vẫn hiển thị sau khi
tải lại trang; sự kiện realtime cập nhật thẻ gọi nhỡ, từ chối, hủy, lỗi kết nối hoặc
thời lượng, kèm nút gọi lại đúng loại thoại/video. Thời lượng chỉ tính từ
`connectedAt` đến `endedAt`, không cộng thời gian đổ chuông. Không cần migration
mới cho tính năng này vì lịch sử lấy từ bảng `calls` hiện có.

`ChatTimelineTest` kiểm tra quyền truy cập và thời lượng; `DatabaseSchemaIT` kiểm tra
truy vấn phân trang gộp trên MariaDB trong transaction rollback ở `dating_app_test`.
Bộ browser smoke còn kiểm tra gọi lại, tải lại trang và lịch sử chỉ gồm cuộc gọi.

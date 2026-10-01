# MASTER PLAN — HỆ THỐNG WEB GHÉP ĐÔI VÀ TRÒ CHUYỆN TRỰC TUYẾN

Mô hình: Client–Server kết hợp Peer-to-Peer.

Ngày phân tích: 23/09/2026. Cập nhật triển khai: 24/09/2026. Trạng thái: PLAN ĐÃ ĐƯỢC DUYỆT — CÁC MODULE CHÍNH ĐÃ CÓ, ĐANG KIỂM THỬ/TÀI LIỆU HÓA.

Người dùng đã duyệt PLAN và yêu cầu tiếp tục triển khai. Các Phase tuân theo baseline này; thay đổi cần nêu nguyên nhân, tác động đến dữ liệu/API/frontend/test, phương án migration và cập nhật PLAN trước khi sửa. Phase 0 đã hoàn tất chỉ với tài liệu. Phase 1–14 đã có implementation; kiểm thử Chrome hai session đã đạt các luồng chính. Phase 15 còn kiểm chứng thiết bị thật, mạng demo và concurrency mở rộng. Phase 16 đã cập nhật hướng dẫn cùng kết quả thực tế.

## 1. PROJECT OVERVIEW

### 1.1 Mục tiêu và phạm vi

Xây dựng một ứng dụng Spring Boot nguyên khối, chạy một instance, phục vụ giao diện web và API trên cùng origin. Người dùng có thể tạo hồ sơ, khám phá, Like hai chiều để Match hoặc tham gia hàng chờ ghép ngẫu nhiên; sau đó chat, gửi ảnh/ghi âm/vị trí và gọi thoại/video 1–1.

Phần Client–Server quản lý danh tính, dữ liệu, quyền truy cập, ghép đôi, tin nhắn và signaling. Phần Peer-to-Peer sử dụng WebRTC cho media của cuộc gọi. Ảnh và voice message đi qua upload/server và được lưu; media cuộc gọi không được Java server ghi lại.

Phạm vi đồ án: tài khoản người trưởng thành từ 18 tuổi; chat và call 1–1; một máy chủ Java; vài chục người online phục vụ demo. Không triển khai microservices, Redis, message broker ngoài, frontend SPA, Docker, AI gợi ý, thanh toán, chat nhóm hay chia sẻ GPS liên tục.

### 1.2 Kết quả kiểm tra workspace lúc lập kế hoạch (23/09/2026)

| Hạng mục | Bằng chứng kiểm tra | Kết luận / tác động |
|---|---|---|
| Root làm việc | /Users/lenhudinh/DACS4; danh sách thư mục trống trước khi tạo PLAN | Lập kế hoạch từ đầu, dùng trực tiếp root này, không tạo thêm thư mục dating-app lồng bên trong |
| Source / cấu hình | Không có pom.xml, src, SQL, README, wrapper hoặc PLAN cũ | Không có code cần giữ, refactor hoặc xóa; chưa có schema/API thực tế để kế thừa |
| Chỉ dẫn project | Không tìm thấy AGENTS.md ở root và các cấp cha đã kiểm tra | Không có quy tắc repository bổ sung được phát hiện |
| Java trong shell | OpenJDK Homebrew 21.0.6, arm64 | Dùng Java 21; kiểm tra IDE và Maven cũng dùng Java 21 ở Phase 1 |
| JDK khác | java_home liệt kê nhiều JDK và mặc định chọn JDK 24 | Có nguy cơ IDE/Maven chọn khác shell; khóa compiler release 21 và JDK của project |
| Maven | mvn: command not found | Tạo Maven Wrapper ở Phase 1; hiện chưa thể build |
| Git | git rev-parse nhận /Users/lenhudinh là repository root, prefix DACS4/; repository cha chưa có commit | Cần repository riêng trong DACS4 trước khi quản lý source; không add/commit toàn bộ thư mục home, không sửa/xóa Git của thư mục cha |
| XAMPP | Có /Applications/XAMPP | Giữ XAMPP đã cài |
| Database binary | mysql và mysqld --version đều báo 10.4.28-MariaDB, x86_64 | Engine đi kèm XAMPP thực tế là MariaDB; command in phiên bản không khởi động database |
| Port cấu hình | my.cnf khai báo 3306 | Phù hợp yêu cầu |
| Database đang chạy | lsof không thấy listener 3306 trong phạm vi quan sát | Chưa xác minh kết nối, root/password, schema dating_app hay dữ liệu hiện có; không kết luận database chưa tồn tại |

Không có thay đổi môi trường, cài dependency, khởi động XAMPP hay đọc dữ liệu người dùng trong lần lập kế hoạch này.

### 1.3 Baseline công nghệ được đề xuất khóa

| Quyết định | Baseline |
|---|---|
| Java | Java 21 LTS; compiler release 21; bản vá JDK có thể cập nhật trong cùng major sau kiểm tra |
| Spring Boot | 3.5.16, bản stable đã đối chiếu; không dùng milestone/snapshot |
| Maven | Maven Wrapper khóa distribution 3.9.16 |
| Backend | Spring MVC + Security + Data JPA + Hibernate; executable JAR, embedded Tomcat |
| ORM | Hibernate 6.6.53.Final do Boot 3.5.16 BOM quản lý; không override riêng |
| Database demo | dating_app trên dịch vụ “MySQL” của XAMPP hiện có, engine MariaDB 10.4.28 |
| JDBC | org.mariadb.jdbc:mariadb-java-client, 3.5.8 do Boot BOM quản lý |
| Giao diện | Thymeleaf + HTML5/CSS3/JavaScript thuần + Bootstrap 5.3.8 |
| Realtime | Native WebSocket + STOMP 1.2; Spring simple broker trong cùng JVM; @stomp/stompjs 7.3.0 |
| Call | Browser WebRTC; Spring STOMP signaling; STUN cấu hình được, TURN tùy điều kiện mạng |
| Authentication | HTTP session, cookie JSESSIONID, BCrypt, CSRF; không JWT |
| Schema | SQL có version, import phpMyAdmin; Hibernate validate; không auto-update schema |
| File | Runtime uploads/ ngoài classpath; metadata trong media_files; tải xuống qua endpoint có kiểm tra quyền |
| Queue | Java memory, một entry/user, khóa ReentrantLock cho matching coordinator; DB transaction/UNIQUE bảo vệ dữ liệu |
| Kiểm thử | JUnit 5, Mockito, Spring Test/Security Test; integration trên dating_app_test bằng engine XAMPP thật |

Spring Boot 3.5.16 hỗ trợ Java 21; tài liệu hiện cũng có nhánh 4.x, nhưng chọn 3.5 ở đây để phù hợp Hibernate 6.6 và database cũ đi kèm XAMPP. Đây là lựa chọn tương thích cho môi trường đồ án, không phải khẳng định 3.5 là nhánh mới nhất. [Spring Boot 3.5 requirements](https://docs.spring.io/spring-boot/3.5/system-requirements.html), [BOM dependencies](https://docs.spring.io/spring-boot/3.5/appendix/dependency-versions/coordinates.html), [Hibernate 6.6 supported dialects](https://docs.hibernate.org/orm/6.6/dialect/).

**Điểm khác với JDBC minh họa trong yêu cầu:** XAMPP đã chuyển sang MariaDB; máy này cũng xác nhận engine đó. Baseline giữ nguyên XAMPP, host, port, database và tài khoản được yêu cầu, nhưng dùng jdbc:mariadb và org.mariadb.jdbc.Driver cho đúng engine. Không tự cài/thay database. Nếu môn học bắt buộc Oracle MySQL server theo đúng thương hiệu, đây là điểm cần điều chỉnh khi duyệt PLAN, trước Phase 1. [XAMPP FAQ](https://www.apachefriends.org/faq_osx.html), [MariaDB Connector/J](https://mariadb.com/docs/connectors/mariadb-connector-j/about-mariadb-connector-j).

### 1.4 Dependency và công cụ

Các dependency Spring dưới đây dùng version từ parent org.springframework.boot:spring-boot-starter-parent:3.5.16:

| Maven coordinate | Scope | Mục đích |
|---|---|---|
| org.springframework.boot:spring-boot-starter-web | compile | MVC, REST, JSON, embedded Tomcat |
| org.springframework.boot:spring-boot-starter-thymeleaf | compile | Render trang và fragment |
| org.springframework.boot:spring-boot-starter-security | compile | Session, login/logout, BCrypt, CSRF |
| org.springframework.boot:spring-boot-starter-data-jpa | compile | Repository, transaction, Hibernate |
| org.springframework.boot:spring-boot-starter-validation | compile | Jakarta Bean Validation cho DTO |
| org.springframework.boot:spring-boot-starter-websocket | compile | WebSocket/STOMP |
| org.springframework.security:spring-security-messaging | compile | Phân quyền CONNECT/SUBSCRIBE/SEND |
| org.mariadb.jdbc:mariadb-java-client | runtime | Kết nối XAMPP đã kiểm tra |
| org.apache.tika:tika-core:3.3.2 | compile, version explicit | Nhận dạng MIME từ nội dung file; không thêm bộ parser toàn phần |
| org.springframework.boot:spring-boot-starter-test | test | JUnit, Mockito, Spring Test, assertions |
| org.springframework.security:spring-security-test | test | Kiểm thử principal, session, CSRF, quyền |

Plugin: spring-boot-maven-plugin; maven-compiler-plugin release 21; Surefire cho *Test; Failsafe cho *IT qua profile integration. Version plugin theo Boot parent khi có quản lý; khi tạo pom phải kiểm tra effective POM trước khi chốt file.

Không khai báo riêng hibernate-core/JPA API/Tomcat/Jackson để tránh lệch BOM. Không thêm Lombok: dùng constructor/getter/setter rõ ràng; DTO có thể dùng Java record. Không cần MapStruct, Spring Cloud, Spring Session, JWT library, SockJS hoặc server media.

Tệp frontend đã build của Bootstrap 5.3.8 và STOMP.js 7.3.0 đặt trong static/vendor kèm license, không cần npm/build frontend. Có thể tải một lần ở Phase 1 và demo không phụ thuộc CDN. [Maven release](https://maven.apache.org/download.cgi), [Bootstrap download](https://getbootstrap.com/docs/5.3/getting-started/download/), [STOMP.js releases](https://github.com/stomp-js/stompjs/releases), [Tika release](https://tika.apache.org/download.html).

### 1.5 Tiến độ thực hiện

| Phase | Trạng thái | Kết quả |
|---|---|---|
| 0 | Hoàn thành, đã được người dùng duyệt | Master Plan đủ 20 mục và baseline |
| 1 | Hoàn thành | Repository riêng DACS4; pom.xml; Spring Boot main; application/local properties; Maven Wrapper; vendor assets và license; README |
| 2 | Hoàn thành | SQL v1; entity/enums; repository; schema import và Hibernate validate đã kiểm tra bằng MariaDB tạm tương thích XAMPP |
| 3 | Hoàn thành | Session authentication, BCrypt, CSRF, register/login/logout và API/page auth |
| 4 | Hoàn thành | Profile/preferences/location DTO, ownership, runtime image storage và avatar lifecycle |
| 5 | Hoàn thành | Interaction policy, Block, Report, Unmatch và ACL |
| 6 | Hoàn thành | Discovery, lọc hồ sơ, khoảng cách Haversine |
| 7 | Hoàn thành | Like hai chiều, Match duy nhất, notification bền vững |
| 8 | Hoàn thành implementation | WebSocket/STOMP session, CSRF, presence và private user queues |
| 9 | Hoàn thành implementation | Hàng chờ random ghép hai chiều, timeout và chống Match trùng |
| 10 | Hoàn thành implementation, đã kiểm thử browser | Text gửi HTTP/lưu DB, nhận STOMP realtime; history, seen, typing, reconnect |
| 11 | Hoàn thành implementation | Ảnh/voice upload nguyên tử với message, xác thực media và byte range cho voice |
| 12 | Hoàn thành implementation | Lifecycle call, signaling WebRTC, UI thoại/video và cấu hình ICE |
| 13 | Hoàn thành implementation | Vị trí chia sẻ có hành động xác nhận, LOCATION message |
| 14 | Hoàn thành, đã kiểm thử browser | Giao diện kem/đỏ trầm, thanh điều hướng mobile; trang desktop và 360–390 px, loading/error/empty states |
| 15 | Đạt các luồng chính; còn kiểm chứng môi trường demo | 17/17 unit, 1/1 integration; 13 nhóm Chrome E2E; STOMP, ảnh/voice/location, voice/video direct ICE host→host; thiết bị thật, TURN và concurrency mở rộng còn cần kiểm tra |
| 16 | Tài liệu cập nhật | README/PLAN và kịch bản demo; JAR chạy với XAMPP 3306, Hibernate validate và GET login/CSS 200 |

Chi tiết Phase 1 ngày 23/09/2026:

- Repository root đã là /Users/lenhudinh/DACS4; repository cha không bị sửa/xóa.
- Wrapper chính thức 3.3.4 loại only-script, distribution Maven 3.9.16 khóa SHA-256. Không cần cài Maven toàn hệ thống.
- ./mvnw --version đã xác nhận Maven 3.9.16 chạy bằng Homebrew Java 21.0.6.
- Bootstrap 5.3.8 và STOMP.js 7.3.0 được đối chiếu integrity của package trước khi trích file; manifest.json ghi nguồn, phiên bản, license và SHA-256 từng file.
- Compiler release 21; Failsafe trong profile integration bật Spring profile test và fail khi chưa có test để tránh kết quả thành công giả.
- Chưa thấy listener 3306 ở lần kiểm tra Phase 1; chưa xác minh JDBC credentials/schema. Không khởi động XAMPP, import hoặc thay đổi DB trong Phase này.

## 2. REQUIREMENTS ANALYSIS

### 2.1 Functional Requirements

| ID | Nhóm | Phạm vi nghiệm thu |
|---|---|---|
| FR01 | Authentication | Đăng ký email/password, đăng nhập, đăng xuất; email duy nhất, mật khẩu hash |
| FR02 | Profile | Tạo/cập nhật hồ sơ của mình; xem hồ sơ khác qua public DTO |
| FR03 | Profile media | Tải tối đa 6 ảnh, xóa, chọn avatar; avatar là ảnh đầu trong thứ tự |
| FR04 | Preferences/location | Lưu lookingFor, tuổi mong muốn, khoảng cách; vị trí qua hành động chủ động |
| FR05 | Discovery | Card, xem chi tiết, bỏ qua trong lượt lướt, lọc giới tính/tuổi/khu vực/khoảng cách/lookingFor |
| FR06 | Like/Match | Like một chiều PENDING; Like hai chiều tạo đúng một Match |
| FR07 | Random | READY → SEARCHING → MATCH_FOUND; hủy, timeout, mất mạng; hai bên đều tham gia queue |
| FR08 | Match | Danh sách cặp ghép; ACTIVE/UNMATCHED/BLOCKED; chỉ thành viên được truy cập |
| FR09 | Chat | TEXT, lịch sử phân trang, nhận realtime, seen, typing, online/offline |
| FR10 | Chat media | IMAGE qua upload; VOICE bằng MediaRecorder; phát lại có phân quyền |
| FR11 | Location message | Gửi một vị trí chính xác sau hành động/đồng ý của người gửi |
| FR12 | Call | VOICE/VIDEO, accept/reject/end, camera/mic toggle, timeout/busy/failure |
| FR13 | Notification | LIKE_RECEIVED, MATCH_FOUND, NEW_MESSAGE, INCOMING_CALL, CALL_REJECTED; lưu và đánh dấu đọc |
| FR14 | Safety | Block, unblock trong settings, Report, Unmatch; khóa tương tác ở cả HTTP và STOMP |
| FR15 | Demo/documentation | Import SQL bằng phpMyAdmin, chạy wrapper, dữ liệu giả riêng, chứng minh ba đường truyền |

Phần bổ sung được giới hạn rõ: unblock để quản lý danh sách chặn; không có tự động rematch sau unblock/unmatch. Quên mật khẩu bằng email, xác minh email, quản trị nội dung đầy đủ và giao diện xử lý Report không thuộc baseline. Report vẫn lưu thật và có mã biên nhận; người demo có thể kiểm tra qua phpMyAdmin.

### 2.2 Non-functional Requirements

- Nhất quán: constraint DB và transaction bảo vệ Like/Match; message retry không nhân đôi.
- Bảo mật: tất cả quyền được kiểm tra server; UI chỉ hỗ trợ trải nghiệm.
- Dữ liệu riêng tư: public DTO không chứa birthday đầy đủ, email, tọa độ, địa chỉ chi tiết, đường dẫn file vật lý.
- Độ tin cậy: chat/notification lưu trước khi phát event; reconnect lấy lại dữ liệu qua HTTP; không hứa giao event chính xác một lần.
- Hiệu năng mục tiêu để đo khi test: với khoảng 500 profile giả và 20 client online, discovery p95 dưới 1 giây, text realtime p95 dưới 1 giây trên máy demo; đây là mục tiêu, chưa phải số đã đo.
- Responsive từ 360 px; trạng thái loading/empty/error/permission denied có thông báo rõ.
- Một instance; restart làm mất session, presence, queue và signaling đang dở nhưng giữ dữ liệu DB/file.
- Thời gian lưu UTC; UI hiển thị Asia/Ho_Chi_Minh; birthday dùng LocalDate.
- Không dùng root/password trống ngoài môi trường local của đồ án; DB không cần mở cho client browser.

### 2.3 Actors

| Actor | Quyền |
|---|---|
| Khách | Đăng ký, đăng nhập |
| Thành viên chưa hoàn thiện profile | Sửa hồ sơ, tải ảnh, dùng settings; chưa xuất hiện trong Discovery/Random |
| Thành viên sẵn sàng | Khám phá, Like, queue; chat/call trong Match ACTIVE |
| Thành viên bị chặn theo cặp | Không tìm thấy hoặc tương tác với người có quan hệ chặn ở một trong hai chiều |
| Người vận hành demo | Khởi động app/XAMPP, import SQL, kiểm tra dữ liệu thử qua phpMyAdmin; không mặc nhiên có quyền qua UI người dùng |

### 2.4 Main Use Cases và quy tắc được khóa

1. Register → Login → hoàn thiện Profile → thêm ảnh → Discovery hoặc Random.
2. A Like B và B Like A → Match ACTIVE → Chat.
3. A và B cùng SEARCHING, điều kiện tương thích hai chiều → Match ACTIVE có source RANDOM; không tạo Like giả.
4. Match ACTIVE → text/image/voice/location → call theo yêu cầu chủ động.
5. Block/Unmatch → khóa chat, file chat và call của cặp, kết thúc call đang chạy, hủy khả năng ghép tiếp.
6. Reconnect → tải Match/message/notification/call state từ server; không tự bật lại camera hoặc tham gia queue.

Một user có nhiều Match ACTIVE, nhưng chỉ một entry Random và một cuộc gọi đang RINGING/CONNECTING/ACTIVE tại một thời điểm. Match chính là conversation 1–1. Cặp đã UNMATCHED/BLOCKED không được tạo Match mới trong baseline; mở lại quan hệ là thay đổi nghiệp vụ riêng.

## 3. SYSTEM ARCHITECTURE

### 3.1 Client

Thymeleaf render layout và dữ liệu ban đầu; JavaScript fetch API để tương tác, STOMP để nhận sự kiện, WebRTC cho media. Client không tự quyết định quyền, senderId, recipientId của chat hay kết quả ghép.

JavaScript tách theo trang/chức năng: api-client, websocket-client, profile, discovery, matching, chat, recorder, call, notifications. Một STOMP connection/document; layout chung chứa notification và incoming-call panel.

### 3.2 Java Server

Luồng: MVC/REST Controller hoặc STOMP Controller → Service → Repository → JPA/Hibernate → DB.

| Module | Trách nhiệm / boundary |
|---|---|
| auth/security | Danh tính, session, CSRF, HTTP/STOMP authorization |
| profile/preferences | Hồ sơ, sở thích, ảnh profile, tiêu chí và vị trí |
| discovery | Query ứng viên, bộ lọc, Haversine, public projections |
| relationship | Like, Match, lifecycle; một MatchService dùng chung hai kiểu ghép |
| matching | Queue Java, vòng tìm, hủy/timeout, giữ chỗ và phát kết quả |
| chat | Message, history, seen, typing |
| media | Kiểm tra file, storage runtime, metadata, quyền đọc, cleanup |
| call | Trạng thái cuộc gọi, busy/multi-tab, relay signaling hợp lệ |
| notification | Lưu notification, đọc/đánh dấu, phát realtime sau commit |
| safety | Block, Report, kiểm tra tương tác dùng chung |
| presence | Session/socket registry, heartbeat, online/offline |

Service chứa transaction và nghiệp vụ. Controller không gọi Repository trực tiếp. Một InteractionPolicy kiểm tra self, account status, Block hai chiều, membership và Match status; service của từng module gọi policy này.

Transaction ghi DB hoàn tất trước khi gửi STOMP. Dùng application event sau commit hoặc kết quả transaction trả về coordinator; không broadcast Match/message chưa commit. DB giữ sự thật bền vững; bộ nhớ chỉ giữ dữ liệu tạm phục vụ realtime.

### 3.3 MySQL/XAMPP

Browser truy cập Spring Boot, không truy cập trực tiếp DB hoặc phpMyAdmin. XAMPP cung cấp database; Apache/PHP trong XAMPP phục vụ phpMyAdmin, không chạy backend đồ án.

Cấu hình dự kiến, chỉ là đặc tả trong PLAN:

~~~properties
spring.datasource.url=jdbc:mariadb://localhost:3306/dating_app
spring.datasource.username=root
spring.datasource.password=
spring.datasource.driver-class-name=org.mariadb.jdbc.Driver
spring.jpa.hibernate.ddl-auto=validate
spring.jpa.open-in-view=false
spring.jpa.properties.hibernate.jdbc.time_zone=UTC
spring.sql.init.mode=never
~~~

Không ép MySQLDialect trên MariaDB; để Hibernate nhận diện qua metadata. Cấu hình secret/thư mục file có thể override bằng biến môi trường. Không thêm createDatabaseIfNotExist hay logic tự sửa schema khi startup.

### 3.4 WebSocket

Handshake /ws dùng session đã xác thực. STOMP application prefix /app; user prefix /user; simple broker /queue. Chỉ subscribe các /user/queue/... cụ thể. Không có topic chat công khai, broker ngoài hay polling làm realtime chính.

Simple broker phù hợp một instance; dữ liệu bền vững vẫn là DB. Chi tiết protocol và reconnect ở mục 8.

### 3.5 WebRTC/P2P

~~~mermaid
flowchart LR
    A["Browser A"] <-->|"HTTP + STOMP"| S["Spring Boot"]
    B["Browser B"] <-->|"HTTP + STOMP"| S
    S <--> DB["XAMPP database"]
    S <--> FS["Runtime file storage"]
    A <-->|"WebRTC audio/video trực tiếp"| B
    A <-->|"ICE hỗ trợ kết nối"| ST["STUN"]
    B <-->|"ICE hỗ trợ kết nối"| ST
    A <-->|"Media khi cần relay"| TR["TURN tùy cấu hình"]
    TR <--> B
~~~

Signaling truyền SDP/ICE giữa đúng hai người của cuộc gọi. STUN giúp tìm thông tin kết nối; TURN chuyển tiếp media khi không nối trực tiếp được. Đường TURN là relay, không được trình bày như bằng chứng media trực tiếp P2P. Java server không trở thành TURN/media server. [WebRTC peer connections](https://webrtc.org/getting-started/peer-connections), [TURN](https://webrtc.org/getting-started/turn-server).

## 4. DATABASE DESIGN

### 4.1 Quy ước schema và migration

- InnoDB; charset utf8mb4, collation utf8mb4_unicode_ci để phù hợp XAMPP hiện có.
- ID số dùng BIGINT signed AUTO_INCREMENT; FK cùng kiểu. UUID dùng CHAR(36), collation ascii_bin khi phù hợp.
- Tất cả cột được đánh dấu NN là NOT NULL; N là nullable. PK luôn NN. Các timestamp là DATETIME(6), UTC, do server thiết lập.
- Enum lưu VARCHAR với CHECK tập giá trị; không ordinal và không phụ thuộc native ENUM.
- PK và UNIQUE đã tạo index; không thêm index lặp cùng prefix vô ích. FK cần index tương ứng như chỉ định bên dưới.
- ON UPDATE RESTRICT cho tất cả FK: ID không đổi. ON DELETE được nêu ở từng bảng; không cascade xóa lịch sử tương tác.
- Không có API hard-delete user/match/message trong baseline; vô hiệu tài khoản dùng users.status. Xóa ảnh profile là ngoại lệ có lifecycle file riêng.
- Ràng buộc liên hàng như “sender thuộc Match” hoặc “file thuộc người gửi” do service kiểm tra trong transaction; FK thông thường không chứng minh được điều này.

**Chọn SQL versioned import thủ công qua phpMyAdmin cho đồ án.** database/dating_app.sql là snapshot đầy đủ trên database mới: CREATE DATABASE IF NOT EXISTS, USE, CREATE TABLE, PK/FK/UNIQUE/CHECK/INDEX và bản ghi schema_versions. Không chứa DROP, TRUNCATE hay dữ liệu người dùng thật.

Snapshot chỉ import khi schema ứng dụng còn trống. CREATE TABLE không dùng IF NOT EXISTS để che lỗi schema cũ. Với DB đã có dữ liệu: đọc schema_versions, backup, áp dụng đúng database/migrations/V002__...sql theo thứ tự, ghi nhận version; không import lại snapshot và không tự reset DB.

Mỗi migration đã áp dụng là bất biến; snapshot cập nhật để tái tạo phiên bản mới và được kiểm tra tương đương với chuỗi migration. Dữ liệu demo ở database/demo-data.sql riêng. Script kiểm thử dành dating_app_test riêng, không thay tên database bằng thao tác chuỗi tùy tiện.

Không dùng schema.sql/data.sql tự chạy, ddl-auto=update hoặc Flyway trong baseline. Đây là lựa chọn đơn giản để chỉ có một cơ chế quản lý schema và đáp ứng import phpMyAdmin. Chuyển sang Flyway sau này phải là quyết định được ghi rõ, không bật song song. Hibernate validate kiểm tra mapping; các UNIQUE/CHECK/index còn phải kiểm tra bằng INFORMATION_SCHEMA/test SQL. [Spring database initialization](https://docs.spring.io/spring-boot/3.5/how-to/data-initialization.html).

### 4.2 Bảng thực sự cần thiết

Giữ 12 bảng đề xuất: users, profiles, profile_images, interests, user_interests, likes, matches, messages, calls, notifications, blocks, reports.

Thêm 2 bảng nghiệp vụ có lý do cụ thể:

- user_preferences: tuổi/bán kính/khu vực tìm kiếm cần lưu, không lẫn với thông tin bản thân.
- media_files: metadata và ownership cho upload chưa gắn message, kiểm tra file và dọn file bỏ dở; không nhân bản metadata trong ảnh/message.

Thêm schema_versions là bảng kỹ thuật cho import/migration thủ công. Tổng: 14 bảng nghiệp vụ + 1 bảng kỹ thuật.

Không tạo conversations/conversation_members vì mỗi Match luôn có hai người. Không lưu tuổi, khoảng cách, online boolean, mutual-like boolean, avatar URL trùng lặp hoặc queue vào database.

### 4.3 users

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| id | BIGINT PK AI | Định danh account |
| email | VARCHAR(254) NN | Trim/lowercase trước lưu, UNIQUE uq_users_email |
| password_hash | VARCHAR(255) NN | BCrypt; không trả DTO |
| status | VARCHAR(16) NN | ACTIVE / DISABLED, mặc định ACTIVE |
| created_at, updated_at | DATETIME(6) NN | Audit |
| last_seen_at | DATETIME(6) N | Lần offline gần nhất; không dùng thay presence realtime |
| version | BIGINT NN | @Version, mặc định 0 |

CHECK status. Không có FK. Tên hiển thị chỉ lưu ở profiles.

### 4.4 profiles

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| user_id | BIGINT PK/FK | users.id, ON DELETE CASCADE |
| full_name | VARCHAR(100) NN | 2–100 ký tự |
| birthday | DATE NN | Tuổi 18–120 tính ở server; không lưu age |
| gender | VARCHAR(10) NN | MALE / FEMALE / OTHER |
| looking_for | VARCHAR(10) NN | MALE / FEMALE / OTHER / ANY |
| height_cm | SMALLINT N | 50–300 nếu nhập |
| weight_kg | DECIMAL(5,2) N | 10–500 nếu nhập |
| hometown | VARCHAR(120) N | Quê quán |
| current_city | VARCHAR(120) NN | Tên khu vực chuẩn hóa từ lựa chọn hoặc dữ liệu hợp lệ |
| latitude, longitude | DECIMAL(9,6) N | Cùng NULL hoặc cùng có giá trị; [-90,90] / [-180,180] |
| location_source | VARCHAR(20) N | CITY_CENTER / GEOLOCATION; NULL khi chưa có tọa độ |
| location_updated_at | DATETIME(6) N | Đi cùng dữ liệu tọa độ |
| bio | VARCHAR(1000) N | Plain text |
| created_at, updated_at | DATETIME(6) NN | Audit |
| version | BIGINT NN | @Version, mặc định 0 |

Index idx_profiles_gender_birthday(gender,birthday,user_id), idx_profiles_city(current_city,user_id). CHECK enum, chiều cao/cân nặng, lat/lng và tính đồng bộ của nhóm location. Giới hạn tuổi kiểm tra bằng validation vì phụ thuộc ngày hiện tại.

User 1 — 0..1 Profile trong giai đoạn onboarding; user sẵn sàng tìm người phải có Profile hợp lệ và ít nhất một ảnh. Không lưu profile_complete boolean; readiness được tính từ các điều kiện hiện tại.

### 4.5 user_preferences

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| user_id | BIGINT PK/FK | users.id, ON DELETE CASCADE |
| min_age, max_age | SMALLINT NN | Mặc định 18/99; 18 ≤ min ≤ max ≤ 120 |
| max_distance_km | SMALLINT N | NULL = không giới hạn; hoặc 5/10/20/50/100 |
| city_filter | VARCHAR(120) N | NULL = không giới hạn khu vực |
| updated_at | DATETIME(6) NN | Audit |
| version | BIGINT NN | @Version |

Tạo cùng account, mặc định radius NULL. lookingFor chỉ nằm ở Profile; không lưu bản sao ở Preferences. CHECK khoảng tuổi và tập bán kính.

### 4.6 interests và user_interests

| Bảng | Cột | Constraint / index |
|---|---|---|
| interests | id BIGINT PK AI; name VARCHAR(60) NN | UNIQUE uq_interests_name(name) |
| user_interests | user_id BIGINT; interest_id BIGINT | PK(user_id,interest_id); FK user_id → profiles.user_id ON DELETE CASCADE; FK interest_id → interests.id ON DELETE RESTRICT; INDEX(interest_id,user_id) |

Profile nhiều Interests và một Interest thuộc nhiều Profile. Tối đa 10 sở thích/profile; chọn từ danh mục seed. Không đồng thời lưu danh sách sở thích dạng CSV/JSON trong profiles.

### 4.7 media_files và profile_images

| Bảng | Cột | Quy tắc |
|---|---|---|
| media_files | id CHAR(36) PK | UUID do server cấp |
| | owner_id BIGINT NN | FK users.id, ON DELETE RESTRICT; INDEX(owner_id,created_at) |
| | purpose VARCHAR(20) NN | PROFILE_IMAGE / CHAT_IMAGE / CHAT_VOICE |
| | storage_key VARCHAR(255) NN | Relative key, UNIQUE; không phải URL/absolute path |
| | mime_type VARCHAR(100) NN | Loại đã kiểm tra phía server |
| | size_bytes BIGINT NN | > 0, giới hạn theo purpose |
| | original_name VARCHAR(255) N | Chỉ phục vụ hiển thị đã escape; không dùng tạo path |
| | duration_ms INT N | Metadata client của voice, không coi là chứng cứ thời lượng thật |
| | state VARCHAR(16) NN | READY / ATTACHED / DELETING |
| | created_at DATETIME(6) NN; expires_at DATETIME(6) N | READY có TTL; ATTACHED không tự hết hạn |
| profile_images | id BIGINT PK AI | ID ảnh trong bộ profile |
| | user_id BIGINT NN | FK profiles.user_id, ON DELETE CASCADE |
| | media_file_id CHAR(36) NN | FK media_files.id ON DELETE RESTRICT; UNIQUE |
| | sort_order SMALLINT NN | 0–6; UNIQUE(user_id,sort_order); 6 dành cho hoán đổi trong transaction |
| | created_at DATETIME(6) NN | Audit |

media_files có INDEX(state,expires_at) và CHECK enum/size. profile_images có CHECK sort_order; index UNIQUE(user_id,sort_order) phục vụ truy vấn bộ ảnh.

**Avatar là ảnh có sort_order nhỏ nhất, bộ ảnh được giữ liên tục từ 0.** Không có avatar column/URL thứ hai. Mỗi profile có tối đa 6 ảnh, thứ tự đã commit chỉ từ 0 đến 5. Set avatar khóa User rồi Profile; nếu k=0 trả thành công không đổi. Nếu k>0: cập nhật ảnh được chọn từ k → 6, ảnh avatar từ 0 → k, ảnh được chọn từ 6 → 0; flush từng bước trong cùng transaction để giữ UNIQUE và bảo toàn image ID. Giá trị 6 chỉ là chỗ tạm, không được commit. Xóa ảnh rồi dồn các thứ tự lớn hơn xuống theo chiều tăng, sau khi flush thao tác xóa.

### 4.8 likes

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| id | BIGINT PK AI | Định danh |
| liker_id, liked_id | BIGINT NN | Mỗi FK → users.id, ON DELETE RESTRICT |
| created_at | DATETIME(6) NN | Audit |

UNIQUE uq_likes_direction(liker_id,liked_id); CHECK liker_id <> liked_id; INDEX idx_likes_received(liked_id,created_at,id). Không có status lưu trùng: PENDING/MATCHED/CLOSED là trạng thái DTO suy ra từ Like và Match.

### 4.9 matches

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| id | BIGINT PK AI | Đồng thời là conversation ID |
| user_low_id, user_high_id | BIGINT NN | FK users.id ON DELETE RESTRICT; luôn low < high |
| source | VARCHAR(16) NN | MUTUAL_LIKE / RANDOM |
| status | VARCHAR(16) NN | ACTIVE / UNMATCHED / BLOCKED |
| created_at, updated_at | DATETIME(6) NN | Audit |
| ended_at | DATETIME(6) N | NULL khi ACTIVE; giữ thời điểm kết thúc đầu tiên |
| ended_by | BIGINT N | FK users.id ON DELETE RESTRICT; phải thuộc cặp nếu có |
| version | BIGINT NN | @Version |

UNIQUE uq_matches_pair(user_low_id,user_high_id); CHECK low < high, enum, trạng thái/ended_at. Index (user_low_id,status,updated_at,id) và (user_high_id,status,updated_at,id); index ended_by cho FK.

Một cặp chỉ có một row xuyên suốt baseline. Chuyển ACTIVE → UNMATCHED/BLOCKED; UNMATCHED → BLOCKED khi chặn; BLOCKED → UNMATCHED khi cả hai chiều không còn Block. Không có chuyển trở lại ACTIVE. source là nguồn tạo ban đầu và không bị đổi bởi một Like đến muộn.

### 4.10 messages

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| id | BIGINT PK AI | Thứ tự và cursor |
| match_id | BIGINT NN | FK matches.id ON DELETE RESTRICT |
| sender_id | BIGINT N | FK users.id ON DELETE RESTRICT; NULL chỉ với SYSTEM |
| client_message_id | CHAR(36) N | UUID idempotency; bắt buộc với message từ client |
| message_type | VARCHAR(16) NN | TEXT / IMAGE / VOICE / LOCATION / SYSTEM |
| content | TEXT N | TEXT/SYSTEM, tối đa 4000 ký tự |
| media_file_id | CHAR(36) N | FK media_files.id ON DELETE RESTRICT; UNIQUE |
| latitude, longitude | DECIMAL(9,6) N | Chỉ LOCATION |
| location_label | VARCHAR(120) N | Chỉ LOCATION; không tự lấy từ profile |
| created_at | DATETIME(6) NN | Server time |
| seen_at | DATETIME(6) N | Thời điểm người còn lại xem; không suy ra từ delivery |

UNIQUE uq_messages_retry(sender_id,client_message_id); INDEX(match_id,id); INDEX(match_id,seen_at,id). UNIQUE retry đã phủ index FK sender; media UNIQUE đã phủ FK.

CHECK enum và tổ hợp payload:

- TEXT: sender/client key/content có giá trị, không media/location.
- IMAGE/VOICE: sender/client key/media có giá trị, không content/location; service kiểm tra purpose đúng.
- LOCATION: sender/client key/lat/lng có giá trị, không media/content; label tùy chọn.
- SYSTEM: sender/client key/media/location NULL, content có giá trị; chỉ server tạo.

Một media chỉ gắn một Message. file dùng cho profile không thể gắn Message: service kiểm tra purpose và ownership; không cần sao chép filePath vào messages.

### 4.11 calls

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| id | BIGINT PK AI | Call ID |
| match_id | BIGINT NN | FK matches.id ON DELETE RESTRICT |
| caller_id, callee_id | BIGINT NN | FK users.id ON DELETE RESTRICT; khác nhau và đúng hai thành viên |
| client_request_id | CHAR(36) NN | UUID chống CALL_REQUEST lặp |
| call_type | VARCHAR(10) NN | VOICE / VIDEO |
| status | VARCHAR(16) NN | RINGING / CONNECTING / ACTIVE / REJECTED / CANCELLED / MISSED / ENDED / FAILED |
| created_at | DATETIME(6) NN | Bắt đầu ringing |
| accepted_at, connected_at, ended_at | DATETIME(6) N | Mốc lifecycle |
| end_reason | VARCHAR(40) N | Ví dụ USER_ENDED, BLOCKED, UNMATCHED, TIMEOUT, CONNECTION_LOST, SERVER_RESTART |
| version | BIGINT NN | @Version |

UNIQUE(caller_id,client_request_id). Index (caller_id,status), (callee_id,status), (match_id,created_at,id). CHECK enum, caller <> callee và timestamp hợp lệ.

BUSY là lỗi trả về khi không tạo được call mới; không tạo cuộc gọi giả thành công. Không lưu SDP/ICE, bản ghi âm hoặc stream vào bảng này.

### 4.12 notifications

| Cột | Kiểu / null | Quy tắc |
|---|---|---|
| id | BIGINT PK AI | Cursor |
| user_id | BIGINT NN | Người nhận; FK users.id ON DELETE RESTRICT |
| actor_id | BIGINT N | FK users.id ON DELETE RESTRICT |
| notification_type | VARCHAR(24) NN | LIKE_RECEIVED / MATCH_FOUND / NEW_MESSAGE / INCOMING_CALL / CALL_REJECTED |
| match_id | BIGINT N | FK matches.id ON DELETE RESTRICT |
| message_id | BIGINT N | FK messages.id ON DELETE RESTRICT |
| call_id | BIGINT N | FK calls.id ON DELETE RESTRICT |
| event_key | VARCHAR(100) NN | Khóa nghiệp vụ ví dụ message:123 / match:45 / call:67:incoming |
| created_at | DATETIME(6) NN | Audit |
| read_at | DATETIME(6) N | Chưa đọc nếu NULL |

UNIQUE(user_id,event_key); INDEX(user_id,read_at,id); index cho actor_id/match_id/message_id/call_id. CHECK enum. Với notification trỏ message/call, chỉ dùng FK message_id/call_id làm nguồn xác định Match; match_id chỉ dùng riêng cho MATCH_FOUND. LIKE_RECEIVED dùng actor_id; không lưu bản sao nội dung Message hoặc tên Profile.

Service kiểm tra tổ hợp reference theo type. Chọn một reference nghiệp vụ phù hợp thay vì lặp matchId của Message/Call. UI dựng câu thông báo từ DTO; không render HTML tùy ý từ DB.

### 4.13 blocks và reports

| Bảng | Cột | Constraint / index |
|---|---|---|
| blocks | id BIGINT PK AI; blocker_id BIGINT NN; blocked_id BIGINT NN; created_at DATETIME(6) NN | Hai FK → users.id ON DELETE RESTRICT; UNIQUE(blocker_id,blocked_id); CHECK khác nhau; INDEX(blocked_id,blocker_id) |
| reports | id BIGINT PK AI; reporter_id BIGINT NN; reported_id BIGINT NN | Hai FK → users.id ON DELETE RESTRICT; CHECK khác nhau |
| | client_request_id CHAR(36) NN | UNIQUE(reporter_id,client_request_id) chống double submit |
| | reason VARCHAR(24) NN; details VARCHAR(1000) N | HARASSMENT / SPAM / FAKE_PROFILE / INAPPROPRIATE_CONTENT / OTHER |
| | status VARCHAR(16) NN; created_at DATETIME(6) NN; reviewed_at DATETIME(6) N | OPEN / REVIEWED / RESOLVED / DISMISSED |

reports có INDEX(reported_id,created_at,id), INDEX(status,created_at,id); UNIQUE đã phủ reporter FK. CHECK reason/status. Cho phép nhiều Report khác nhau cho cùng cặp; đây không phải dữ liệu trùng nếu là các sự việc khác nhau. Report không tự Block; UI có thao tác Block riêng.

### 4.14 schema_versions

version INT PK; description VARCHAR(200) NN; applied_at DATETIME(6) NN. Version 1 được ghi cuối initial SQL. Mỗi migration tiếp theo phải xác nhận version trước đó và chỉ ghi version mới sau các bước thành công.

DDL của MySQL/MariaDB có thể implicit commit; không hứa rollback toàn bộ migration. Khi lỗi giữa chừng phải kiểm tra schema/backup, không chạy lại mù quáng.

### 4.15 Cardinality và các invariant xuyên bảng

~~~mermaid
erDiagram
    USERS ||--o| PROFILES : owns
    USERS ||--|| USER_PREFERENCES : has
    PROFILES ||--o{ PROFILE_IMAGES : contains
    PROFILES ||--o{ USER_INTERESTS : selects
    INTERESTS ||--o{ USER_INTERESTS : selected
    USERS ||--o{ MEDIA_FILES : uploads
    MEDIA_FILES ||--o| PROFILE_IMAGES : used_for_profile
    MEDIA_FILES ||--o| MESSAGES : used_for_chat
    USERS ||--o{ LIKES : sends_or_receives
    USERS ||--o{ MATCHES : participates
    MATCHES ||--o{ MESSAGES : contains
    MATCHES ||--o{ CALLS : contains
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ BLOCKS : blocks_or_blocked
    USERS ||--o{ REPORTS : reports_or_reported
~~~

- Hai quan hệ từ Like/Match/Block/Report tới User là hai FK có vai trò khác nhau, không phải một collection bất định.
- Một media thuộc một owner và chỉ được attach một lần vào đúng loại tài nguyên. Quan hệ profile/message trên sơ đồ là loại trừ nhau qua purpose + service.
- Một message/call phải thuộc Match ACTIVE và đúng người; transaction recheck ngay trước ghi.
- Atomic Like/Match và Block cạnh tranh sử dụng khóa DB theo cặp User, theo thứ tự ID tăng dần; quy tắc chi tiết ở mục 12.
- Thứ tự khóa toàn hệ thống: User theo ID tăng dần → Profile/Preferences/Match/Call cần thay đổi → MediaFile. Edit Profile/Preferences và thay bộ ảnh cũng phải khóa User của mình trước để serialize với lần recheck của Matching. Không lấy thêm khóa User sau khi đã khóa resource phía sau.
- Không dựa riêng vào existsBy... để chống trùng: DB UNIQUE là lớp bảo vệ cuối.

## 5. JAVA PROJECT STRUCTURE

Giữ cấu trúc theo layer người dùng đề xuất, chia thư mục con theo chức năng khi cần. Không tạo interface/Impl cho mọi service nếu chỉ có một implementation. FileStorageService có interface là hợp lý vì tách filesystem và kiểm thử.

~~~text
DACS4/                              # root hiện tại; Maven artifactId: dating-app
├── PLAN.md
├── README.md                       # tạo ở implementation
├── pom.xml
├── mvnw / mvnw.cmd
├── .mvn/wrapper/
├── .gitignore
├── database/
│   ├── dating_app.sql
│   ├── demo-data.sql
│   └── migrations/                 # chỉ thêm khi thực sự đổi schema
├── uploads/                        # runtime; bỏ qua trong Git
│   ├── profiles/
│   ├── messages/
│   ├── voices/
│   └── tmp/
└── src/
    ├── main/
    │   ├── java/com/datingapp/
    │   │   ├── DatingApplication.java
    │   │   ├── config/
    │   │   ├── controller/
    │   │   │   ├── page/
    │   │   │   └── api/
    │   │   ├── dto/
    │   │   │   ├── auth/ profile/ discovery/ match/ chat/ call/
    │   │   │   └── media/ notification/ safety/ common/
    │   │   ├── entity/
    │   │   │   └── enums/
    │   │   ├── repository/
    │   │   ├── service/
    │   │   │   └── matching/ storage/ realtime/
    │   │   ├── security/
    │   │   ├── websocket/
    │   │   ├── exception/
    │   │   ├── util/
    │   │   └── validation/
    │   └── resources/
    │       ├── application.properties
    │       ├── application-local.properties
    │       ├── data/cities.json      # danh mục khu vực/điểm đại diện cho demo
    │       ├── static/
    │       │   ├── css/ js/ images/
    │       │   └── vendor/
    │       └── templates/
    │           ├── fragments/       # layout, nav, card, incoming call
    │           ├── login.html / register.html / home.html
    │           ├── profile.html / profile-edit.html / profile-detail.html
    │           ├── discovery.html / random-match.html / matches.html
    │           ├── chat.html / call.html / notifications.html / settings.html
    │           └── error/
    └── test/
        ├── java/com/datingapp/      # unit, MVC/security, database/realtime IT
        └── resources/
            ├── application-test.properties
            └── database/           # fixture/schema cho dating_app_test
~~~

Không tạo các file trong sơ đồ ở Phase 0. Không đặt upload trong src/main/resources/static/uploads. Không dùng package java mặc định. Group/package com.datingapp; class entity Match/Like ánh xạ tường minh tới matches/likes để không dùng tên SQL mơ hồ.

## 6. ENTITY DESIGN

| Entity | Mapping chính | Ownership / cascade |
|---|---|---|
| User | @Id; quan hệ Profile truy vấn khi cần | Không có collection messages/likes khổng lồ trong User; không CascadeType.ALL cho lịch sử |
| Profile | @OneToOne User + @MapsId; @OneToMany(mappedBy=profile) images, LAZY, sortOrder tăng | Profile sở hữu FK user_id; ảnh là collection nhỏ; không cascade REMOVE lên User/MediaFile |
| UserPreference | @OneToOne User + @MapsId | Một row/user, tạo trong transaction đăng ký |
| ProfileImage | @ManyToOne Profile; @OneToOne MediaFile | Không xóa media vật lý bằng JPA callback |
| Interest | Catalog entity | Profile dùng @ManyToMany Set<Interest> qua user_interests; không cascade REMOVE vào danh mục |
| MediaFile | @ManyToOne User | Metadata; state lifecycle do StorageService |
| Like | Hai @ManyToOne User | liker và liked rõ ràng |
| Match | Hai @ManyToOne User; endedBy tùy chọn | Không map participant qua @ManyToMany |
| Message | @ManyToOne Match; @ManyToOne User nullable; @OneToOne MediaFile nullable | SYSTEM sender NULL; DTO riêng cho từng type |
| Call | @ManyToOne Match và hai @ManyToOne User | @Version kiểm soát chuyển state |
| Notification | @ManyToOne User/actor và các reference nullable | Không cascade tới Message/Call/Match |
| Block | Hai @ManyToOne User | Directional block |
| Report | Hai @ManyToOne User | Idempotency key riêng |

user_interests là join table thuần, không cần UserInterest entity vì chưa có thuộc tính quan hệ. schema_versions không cần JPA entity, được quản lý bằng SQL/tooling.

@OneToMany phù hợp Profile.images vì bộ ảnh tối đa 6 phần tử. Match.messages và Match.calls có cardinality 1–N ở database nhưng truy vấn bằng Repository phân trang, không cần collection ngược trong Entity. Xóa ảnh đi qua service tường minh; không dùng orphanRemoval để vô tình bỏ qua lifecycle file.

Quy ước:

- Quan hệ chọn LAZY tường minh khi có thể; @OneToOne LAZY là gợi ý của provider, không dựa vào giả định chắc chắn không phát query.
- Dùng DTO/projection hoặc fetch join có mục tiêu; không serialize entity trực tiếp, không để Jackson duyệt graph hai chiều.
- Không fetch collection bằng join cùng pageable query; dùng truy vấn ID/projection và batch để tránh phân trang sai/N+1.
- @Version cho User/Profile/UserPreference/Match/Call. Row khóa bi quan dùng cho thao tác quan hệ cạnh tranh; optimistic lock dùng cho edit/state stale.
- EnumType.STRING và JDBC VARCHAR tường minh để khớp schema VARCHAR/CHECK của Hibernate 6.6; UUID CHAR(36) cũng cần mapping phù hợp.
- BigDecimal cho decimal; LocalDate cho birthday; Instant cho timestamps; Long cho ID trong Java.
- equals/hashCode không dùng collection hoặc trường thay đổi; không đưa password/location vào toString/log.
- Entity chỉ biểu diễn lưu trữ; rule matching, file và permission nằm ở service.

## 7. REST API DESIGN

### 7.1 Conventions và response

- Page route trả HTML; API dưới /api trả JSON. Không đổi URL giữa các Phase.
- Resource collection dùng danh từ số nhiều; self dùng /api/profiles/me. ID ở path luôn ghi rõ userId/matchId/imageId/mediaId trong hợp đồng.
- ID BIGINT serialize thành chuỗi số trong JSON để không phụ thuộc giới hạn Number của JavaScript; UUID cũng là string.
- Các thao tác sửa dữ liệu cần session + CSRF. Riêng register/login cho khách vẫn cần CSRF.
- JSON request dùng camelCase, Content-Type application/json; upload multipart/form-data; login là ngoại lệ form-urlencoded theo Spring Security filter.
- GET không làm thay đổi nghiệp vụ, không logout/unmatch/block bằng GET.
- 200 đọc/cập nhật hoặc thao tác đã hoàn tất; 201 register/profile image/message tài nguyên mới; 204 thao tác không có body. Matching API hiện trả state trực tiếp và không dùng 202.
- 400 validation/payload; 401 chưa xác thực; 403 CSRF; 404 không tìm thấy/không tiết lộ; 409 xung đột trạng thái/data. Upload quá cỡ bị chặn ở Servlet/Service; rate limit 429 riêng chưa có.
- REST exceptions dùng ProblemDetail với status,title,detail,code và `fields` khi validation lỗi; không trả SQL/stacktrace/path máy. STOMP lỗi chưa có cùng envelope nghiệp vụ.
- Không dùng envelope success boolean cho mọi HTTP response. Danh sách trả items và metadata phân trang rõ ràng.
- Discovery/chat/notifications hiện dùng page,size; chat size tối đa 50. Không có cursor beforeId/afterId.
- Tất cả dữ liệu cần riêng tư đặt Cache-Control phù hợp; media chat và API hồ sơ cá nhân dùng private,no-store.

### 7.2 Authentication và Profile

| Method / endpoint | Request / hành vi | Response / quyền |
|---|---|---|
| GET /api/auth/csrf | Lấy token hiện tại và headerName | 200; khách được gọi, same-origin; không cache |
| POST /api/auth/register | JSON email,password,passwordConfirmation | 201 userId; tạo User + Preferences, chưa auto login |
| POST /api/auth/login | Form-urlencoded email,password; loginProcessingUrl của Security | 200 {userId,email,status}; set session cookie; 401 khi sai |
| POST /api/auth/logout | CSRF; do Security logout filter xử lý | 204; invalidate HTTP session |
| GET /api/auth/me | Danh tính hiện tại | 200 {userId,email,status}; 401 khi hết session |
| GET /api/profile/me (alias /api/profiles/me) | Hồ sơ riêng, gồm birthday và vị trí của chính mình | 200 hoặc 404 PROFILE_NOT_CREATED |
| PUT /api/profile/me (alias /api/profiles/me) | Profile DTO, upsert trong phạm vi chính mình | 200 |
| GET /api/profiles/{userId} | Hồ sơ có thể hiển thị cho người đang đăng nhập | 200 PublicProfileDto; 404 nếu ẩn/block/incomplete |
| GET /api/preferences/me | Bộ lọc đã lưu | 200 |
| PUT /api/preferences/me | minAge,maxAge,maxDistanceKm,cityFilter | 200; null dùng giá trị mặc định/bỏ filter |
| GET /api/interests | Danh mục interests | 200 |
| POST /api/profile/images | Một multipart file, tối đa 6 ảnh trong hồ sơ | 201 imageId/mediaId/url; chỉ owner |
| DELETE /api/profile/images/{imageId} | Xóa ảnh thuộc mình | 204; dọn thứ tự và xử lý file |
| POST /api/profile/images/{imageId}/avatar | Chọn ảnh thuộc mình làm avatar | 200 ảnh đã cập nhật thứ tự |
| GET /api/media/{mediaId} | Đọc file qua kiểm tra quyền profile/match | 200; voice hỗ trợ Range; không public static |

Không có AuthController tự so sánh password hoặc set SecurityContext thủ công cho login. Dùng Spring Security authentication filter, success/failure handler trả JSON, session fixation protection chuẩn. Nếu fetch login, lấy CSRF mới sau khi login trước khi mở STOMP.

Profile PUT nhận currentCity, cặp latitude/longitude và locationSource=GEOLOCATION hoặc CITY_CENTER; server kiểm tra tọa độ/ràng buộc đi cùng nhau. Client không tự xin GPS khi tải trang. API chưa có danh mục city code riêng; currentCity do người dùng nhập. Không nhận userId/email/password trong Profile DTO.

### 7.3 Discovery, Like, Match, Queue

| Method / endpoint | Contract |
|---|---|
| GET /api/discovery | gender,minAge,maxAge,maxDistanceKm,city,page,size; compatibility giới tính/đối tượng tìm áp dụng hai chiều |
| POST /api/likes/{userId} | Like target; response 200 LikeResponse có state và matchId khi mutual; lặp không tạo Like/Match mới |
| GET /api/matches | Chỉ Match ACTIVE của người gọi |
| DELETE /api/matches/{matchId} | Unmatch, cập nhật status và trả MatchResponse 200; không xóa row |
| POST /api/matching/start | Không body; thêm user hiện tại vào queue hoặc trả search đang có |
| GET /api/matching/status | READY/SEARCHING/MATCH_FOUND/EXPIRED/ERROR, searchId và matchId khi có |
| POST /api/matching/cancel | Hủy lượt đang chờ của user hiện tại; sau đó GET status trả READY |

Đây là contract đã được triển khai. Queue dựa trên trạng thái tìm kiếm được tạo qua HTTP; không nhận connectionId do client cung cấp. UI subscribe `/user/queue/matching`, đồng thời poll status mỗi 3 giây để tự đồng bộ. Khi không có người phù hợp, lượt tìm hết hạn sau 120 giây. Trạng thái kết quả lưu tạm 2 phút rồi giải phóng để lượt tìm mới có thể bắt đầu. Restart xóa queue trong RAM; user cần bấm tìm lại.

Bỏ qua card chỉ cập nhật tập đã xem trong lượt lướt phía client. Không tạo dislike/pass table; refresh có thể thấy lại. Frontend tiếp tục duyệt các page và lọc card đã bỏ qua; không dùng skip để tạo hoặc xóa Like.

### 7.4 Message, file, call, notification, safety

| Method / endpoint | Contract |
|---|---|
| GET /api/messages/{matchId} | page,size; membership + ACTIVE + block check; trang trả thứ tự tăng dần |
| POST /api/messages/{matchId} | TEXT JSON có clientMessageId; gửi chat fallback qua HTTP |
| POST /api/messages/{matchId}/{messageId}/seen | Đánh dấu seen trong đúng Match; 204 |
| POST /api/messages/{matchId}/location | LOCATION JSON có clientMessageId, latitude, longitude, label; người gửi chủ động |
| POST /api/messages/{matchId}/image | multipart file + clientMessageId; kiểm tra quyền rồi lưu media và Message trong cùng nghiệp vụ |
| POST /api/messages/{matchId}/voice | multipart file + clientMessageId + durationMs tùy chọn; lưu media và Message |
| GET /api/media/{mediaId} | Kiểm tra ownership hoặc quyền đọc Match; hỗ trợ Range cho voice; không public static |
| GET /api/calls/active | Các Call chưa terminal của người gọi |
| GET /api/calls/{callId} | Metadata call thuộc mình; không chứa SDP/ICE |
| GET /api/webrtc/ice-config | STUN/TURN config từ server |
| GET /api/notifications | page,size; chỉ notification của người nhận |
| POST /api/notifications/{notificationId}/read | Đánh dấu đã đọc; response DTO |
| POST /api/users/{userId}/block | Tạo Block; chặn một chiều có hiệu lực tương tác hai chiều |
| DELETE /api/users/{userId}/block | Bỏ Block do chính mình tạo; 204; không tự rematch |
| GET /api/blocks | Danh sách mình đã chặn, DTO tối thiểu để unblock |
| POST /api/users/{userId}/reports | reason,details; lưu Report |

Text/location có HTTP fallback; browser dùng STOMP khi đã kết nối. Ảnh/voice upload API lưu media metadata và Message atomically để tránh endpoint upload rời tạo file mồ côi. Seen/Typing và thao tác Call dùng STOMP; API HTTP dành lịch sử, phục hồi trạng thái và media.

### 7.5 DTO có tính phân quyền

- `PublicProfileResponse`: userId,fullName,age,gender,lookingFor,heightCm,weightKg,hometown,currentCity,distanceKm,bio,interests,images. Không birthday/email/tọa độ. Discovery lọc bằng khoảng cách chính xác rồi làm tròn distanceKm một chữ số.
- `ProfileResponse` của owner bổ sung birthday,latitude/longitude và locationSource của chính mình; `ProfileImageResponse` có id,mediaId,url,sortOrder.
- `ChatMessageResponse`: id,matchId,senderId,clientMessageId,messageType,content/mediaId/mediaUrl/mediaMimeType/mediaSizeBytes/durationMs/latitude/longitude/locationLabel/createdAt/seenAt. Media và LOCATION chỉ trả qua Match ACL.
- `MatchResponse`: id,otherUserId,source,status,createdAt,updatedAt; list API hiện chỉ trả Match ACTIVE.
- `NotificationResponse`: id,actorId,notificationType,matchId,messageId,callId,eventKey,createdAt,readAt; chỉ người nhận.

### 7.6 Payload chi tiết và mã lỗi baseline

| Contract | Các field được nhận |
|---|---|
| Profile PUT | fullName,birthday yyyy-MM-dd,gender,lookingFor,heightCm,weightKg,hometown,currentCity,latitude,longitude,locationSource,bio,interestIds; chỉ owner |
| Preferences PUT | minAge,maxAge,maxDistanceKm,cityFilter; null bỏ giới hạn tương ứng |
| Chat text | matchId,clientMessageId,content; HTTP POST hoặc STOMP `/app/chat.send` |
| Chat image/voice | multipart file + clientMessageId; voice nhận durationMs tùy chọn |
| Chat location | clientMessageId,latitude,longitude,label; HTTP POST hoặc STOMP envelope có matchId |
| Call request | matchId,clientRequestId,callType=VOICE/VIDEO |
| WebRTC Offer/Answer | callId,sdp (string); caller gửi Offer, callee trả Answer |
| ICE_CANDIDATE | callId,candidate:chuỗi,sdpMid:string hoặc NULL,sdpMLineIndex:number hoặc NULL; candidate=NULL biểu thị hết candidate nếu client gửi marker |
| MATCH_FOUND (Random) | searchId,state,matchId,otherUserId,message; client tải public profile bằng API |

Message IMAGE/VOICE trả mediaId,url,mimeType,sizeBytes và durationMs nếu có; LOCATION trả tọa độ/label cho hai thành viên còn quyền. Không gửi binary/base64 qua STOMP.

Discovery/chat/notifications trả {items,page,size,hasNext}. Chat sắp theo message ID; không có afterId cursor hoặc endpoint unread count riêng.

REST exceptions được map sang ProblemDetail với code BAD_REQUEST, CONFLICT, NOT_FOUND, MEDIA_INVALID, VALIDATION_FAILED hoặc DATA_CONFLICT và field errors khi có. Exception trong chat/call STOMP handlers trả `{code,message}` qua `/user/queue/errors` về session gửi: lỗi nghiệp vụ `REQUEST_REJECTED`, lỗi khác `REALTIME_ERROR` với thông báo chung. Lỗi ở channel interceptor/CONNECT vẫn do tầng STOMP xử lý.

## 8. WEBSOCKET DESIGN

### 8.1 Endpoint và phân quyền channel

Native WebSocket endpoint `/ws`, STOMP 1.2, application `/app`, simple broker `/queue`, user prefix `/user`. Principal là userId ổn định do CustomUserDetails cung cấp; email không làm khóa định tuyến.

Server cho phép SUBSCRIBE đúng các destination sau:

| User destination | Dữ liệu |
|---|---|
| /user/queue/chat | Message |
| /user/queue/chat-seen | Message seen |
| /user/queue/typing | Typing state |
| /user/queue/matching | Search state, Match found |
| /user/queue/calls | Call state và signaling |
| /user/queue/notifications | Notification mới/đã đọc |
| /user/queue/presence | Session ready, online/offline của người đã Match ACTIVE |
| /user/queue/errors | Lỗi handler `{code,message}`, không có correlationId |

Các destination ở bảng là allowlist hiện tại trong WebSocketAuthInterceptor. Client subscribe `/user/queue/presence`; backend phát online/offline cho counterpart của Match ACTIVE. Channel interceptor từ chối destination ngoài allowlist. `SecurityContextChannelInterceptor` đặt danh tính session vào security context của luồng xử lý; `AuthenticationPrincipalArgumentResolver` cấp principal cho handler. Đây là bản sửa lỗi danh tính STOMP phát hiện trong browser test; unit regression kiểm tra cả identity và cleanup context.

Frontend giữ registry subscription trong `App.subscribe`, đăng ký lại khi STOMP reconnect và tải lại chat history. Giao diện gửi text qua HTTP POST có sẵn để biết kết quả lưu trước khi xóa bản nháp; việc nhận tin vẫn dùng user queue realtime. `/app/chat.send` tiếp tục hoạt động cho client STOMP. Không đổi schema hoặc REST contract.

Không cho client SEND tới /queue, /user, /topic hoặc tự publish event receive. Không cho subscribe /queue/** trực tiếp hoặc /user/{otherUserId}/**. Định tuyến bằng convertAndSendToUser, server tự xác định người nhận. Kiểm tra quyền ở service cho mỗi SEND; whitelist subscription không thay thế kiểm tra membership. [Spring user destinations](https://docs.spring.io/spring-framework/reference/web/websocket/stomp/user-destination.html).

CONNECT cần session hợp lệ, Origin hợp lệ và CSRF token trong STOMP headers. Spring WebSocket kế thừa principal từ HTTP handshake; không gửi username/password của user trong STOMP login/passcode. [Spring WebSocket security](https://docs.spring.io/spring-security/reference/servlet/integrations/websocket.html).

### 8.2 Payload

Các lệnh hiện gửi JSON DTO camelCase trực tiếp, không bọc envelope type/requestId. Chat text/image/voice/location dùng `clientMessageId` UUID; Call request dùng `clientRequestId` UUID. STOMP client tạo khóa ổn định trong mỗi lần gửi; retry thủ công cần giữ lại khóa đó.

Server gửi DTO event trực tiếp. Message có `id`, `matchId`, `senderId`, `clientMessageId`, `messageType`, payload và timestamp; CallEvent có `eventType`, call/match IDs, status, SDP/ICE khi tương ứng. Notification/matching/presence cũng dùng record riêng, không có eventId/correlationId chung. Dữ liệu bền được khôi phục qua HTTP history/status.

Không nhận senderId/recipientId/createdAt/seenAt đáng tin từ client. Match/call xác định cặp; principal xác định người thực hiện.

### 8.3 Event contract

| STOMP SEND destination | Command / data chính | Server event / người nhận |
|---|---|---|
| /app/chat.send | matchId,clientMessageId,content | Message record tới cả hai user queues sau khi lưu |
| /app/chat.seen | matchId,messageId | MessageSeenEvent tới sender user queue |
| /app/chat.typing | matchId,typing | TypingEvent tới counterpart |
| /app/chat.location | matchId,location={clientMessageId,latitude,longitude,label} | LOCATION Message tới cả hai user queues sau khi lưu |
| /app/call.request | matchId,callType,clientRequestId | CALL_REQUEST tới callee, CALL_OUTGOING tới caller |
| /app/call.accept | callId | CALL_ACCEPT tới cả caller/callee |
| /app/call.reject | callId | CALL_REJECT tới caller; lưu CALL_REJECTED notification |
| /app/call.cancel | callId | CALL_CANCEL tới callee |
| /app/call.end | callId | CALL_END tới caller/callee |
| /app/call.connected | callId | CALL_CONNECTED tới hai thành viên; DB đổi ACTIVE |
| /app/call.offer | callId,sdp | WEBRTC_OFFER tới callee; chỉ caller được gửi |
| /app/call.answer | callId,sdp | WEBRTC_ANSWER tới caller; chỉ callee được gửi |
| /app/call.ice | callId,candidate,sdpMid,sdpMLineIndex | ICE_CANDIDATE tới peer còn lại |

Client chỉ được SEND tới các destination kể trên. Server-only events gồm USER_ONLINE/USER_OFFLINE, matching status, notification DTO và các eventType Call; client không thể tự publish event server.

MATCH_FOUND trên `/user/queue/matching` là kết quả Random có searchId/matchId/otherUserId. Mutual Like trả LikeResponse và lưu notification MATCH_FOUND. Cả NotificationService và RandomMatchService tạo notification có event key để retry không tạo record trùng.

### 8.4 Delivery, seen và reconnect

1. Service validate/authorize → transaction lưu Message và notification → AFTER_COMMIT listener phát user queue.
2. STOMP text không có ACK frame riêng; sender nhận cùng event Message đã lưu. Retry cùng clientMessageId trong REST trả lại Message nếu match/type tương ứng; khóa đã dùng cho payload khác trả conflict. HTTP fallback trả response 201.
3. Upload ảnh/voice nhận một request multipart rồi tạo media metadata và Message cùng flow nghiệp vụ; client nhận DTO sau khi hoàn tất. GET `/api/media/{mediaId}` được kiểm tra quyền lại khi tải.
4. Chat khởi tạo qua HTTP history theo `page,size` rồi nhận tiếp STOMP. Khi reconnect, frontend tải lại history; không có cursor afterId hoặc broker replay.
5. Lịch sử lấy page từ ID giảm dần rồi trả từng page theo ID tăng dần; không dựa timestamp từ client.
6. Seen hiện nhận `messageId`, kiểm tra message thuộc Match ACTIVE và đánh dấu message của counterpart; không có throughMessageId. UI chỉ gửi khi lịch sử/chat mở.
7. Typing không ghi DB; frontend tự gửi typing true/false, server gửi đến counterpart. Hiện chưa có TTL server-side cho typing hoặc rate limiter riêng.

Realtime gateway kiểm tra lại trạng thái/Block trước khi phát nội dung nhạy cảm sau commit. Event có thể đến muộn hoặc đổi thứ tự với MATCH_CLOSED; client dùng matchVersion/status và đồng bộ HTTP trước khi mở tài nguyên. Frame đã gửi trước khi Block có hiệu lực không thể thu hồi khỏi mạng.

DB commit và WebSocket publish không phải transaction phân tán. Nếu JVM chết giữa hai bước, dữ liệu vẫn khôi phục từ GET. Không thêm outbox/broker ngoài cho baseline; chấp nhận transient event có thể mất.

### 8.5 Presence, session và giới hạn hiện tại

- PresenceService giữ userId → tập STOMP session trong RAM; online khi có ít nhất một session. Khi trạng thái đổi, chỉ counterpart trong Match ACTIVE nhận PresenceEvent; không broadcast danh sách toàn cục.
- Presence được cập nhật bởi STOMP CONNECT/DISCONNECT; application heartbeat, liveness TTL riêng và kiểm tra session timeout sau handshake chưa được bổ sung.
- Matching queue hiện khóa theo userId, không theo connectionId; nếu tab đóng/mất mạng, queue vẫn còn đến khi user hủy hoặc hết hạn 120 giây. Restart server xóa queue.
- Call event và signaling hiện gửi tới private queue của user, vì vậy tất cả tab của user đều nhận event. Server chưa ràng buộc một cuộc gọi với một owning STOMP session; không hỗ trợ multi-tab signaling an toàn. Kịch bản demo nên dùng một tab cho mỗi user.
- Session HTTP timeout 30 phút. WebSocket `CONNECT` cần session xác thực và CSRF header khớp cookie XSRF-TOKEN; client SEND/SUBSCRIBE bị whitelist trong WebSocketAuthInterceptor.
- Image/voice không truyền qua STOMP; upload dùng HTTP multipart. Rate limiting chuyên biệt cho chat/call/upload và STOMP frame-size policy chưa được triển khai.

## 9. WEBRTC SIGNALING DESIGN

### 9.1 State machine

~~~text
IDLE --CALL_REQUEST--> RINGING
RINGING --callee accepts--> CONNECTING
CONNECTING --both peers report connected--> ACTIVE

RINGING --reject--> REJECTED
RINGING --caller ends--> CANCELLED
RINGING --45-second timeout--> MISSED
CONNECTING --90-second timeout--> FAILED
ACTIVE --end / unmatch / block--> ENDED
RINGING/CONNECTING --scheduled timeout--> MISSED/FAILED
~~~

User bận, Match không hoạt động hoặc tương tác bị chặn sẽ từ chối request. Không có lỗi CALL_OFFLINE riêng vì backend chưa bắt buộc counterpart phải online; cuộc gọi không được nhận sẽ thành MISSED sau 45 giây.

CALL_END khi còn CONNECTING → ENDED/USER_ENDED; Block/Unmatch ở RINGING hoặc CONNECTING cũng kết thúc ENDED với end_reason tương ứng. Call đã terminal luôn giữ nguyên kết quả trước đó.

Server giữ call state trong DB; client giữ RTCPeerConnection/MediaStream. DB lưu metadata kết thúc; SDP/ICE chỉ đi qua event relay trong RAM.

### 9.2 Flow chính

1. Caller gửi CALL_REQUEST từ chat. Quyền microphone/camera chỉ được hỏi sau khi bên kia accept và browser chuẩn bị kết nối.
2. CALL_REQUEST chứa Match ID. Server khóa hai user theo ID, kiểm tra Match ACTIVE, Block và trạng thái bận; tạo RINGING, cấp callId và lưu INCOMING_CALL notification. Hiện chưa có presence gate; RINGING timeout sau 45 giây.
3. Callee nhận incoming panel qua private user queue; mọi tab cùng user đều nhận event. Chấp nhận đầu tiên đổi trạng thái DB, nhưng server chưa gắn một owning browser tab.
4. Callee xin quyền media khi nhận Offer. Nếu browser từ chối, UI báo lỗi; backend chưa nhận reject reason MEDIA_UNAVAILABLE tự động, nên call có thể ở CONNECTING đến timeout 90 giây.
5. Server chuyển CONNECTING và thông báo caller. Chỉ caller được tạo SDP Offer ban đầu; callee không đồng thời tạo Offer.
6. Caller addTrack → createOffer → setLocalDescription → WEBRTC_OFFER.
7. Callee setRemoteDescription(offer) → addTrack → createAnswer → setLocalDescription → WEBRTC_ANSWER.
8. Caller setRemoteDescription(answer). Hai bên gửi ICE dạng trickle qua server khi onicecandidate chạy.
9. ICE có thể đến trước SDP: client buffer theo callId tới khi remoteDescription được set rồi addIceCandidate. Candidate cũ của call khác bị bỏ.
10. Hai peer báo connected → server ghi ACTIVE/connected_at. End gọi đóng peer connection, dừng mọi local track, xóa video srcObject và báo server.

SDP mô tả khả năng media/codec/kết nối; không chứa stream media để server phát lại. ICE candidate là một khả năng đường kết nối. STUN hỗ trợ tìm candidate; TURN là đường relay dự phòng. [WebRTC signaling guide](https://webrtc.org/getting-started/peer-connections).

### 9.3 Quy tắc chống race và session

- CALL_REQUEST đồng thời từ A→B và B→A: khóa cùng hai row User theo thứ tự tăng; request đầu tạo call, request sau thấy busy và không tạo call thứ hai.
- Retry cùng caller/clientRequestId kiểm tra bản ghi cũ trước kiểm tra busy: cùng match/type trả trạng thái call cũ, payload khác trả conflict.
- @Version và transaction cho accept/reject/end; ACCEPT sau timeout trả CALL_ALREADY_FINISHED.
- Không cho user có hai cuộc gọi đang hoạt động với hai Match khác nhau; kiểm tra cả caller_id và callee_id trong các status bận dưới khóa user.
- Các frame OFFER/ANSWER/ICE phải có callId hợp lệ, đúng vai trò người gọi/người nhận và trạng thái CONNECTING/ACTIVE; server không nhận recipient ID từ client.
- Caller gửi Offer ban đầu; callee trả Answer; ICE gửi trickle qua server. SDP/ICE không lưu DB. Hiện chưa có registry chống offer lặp/renegotiation và chưa khóa signaling vào một owning tab.
- Call event đi tới user destination của cả caller/callee; mọi tab đang subscribe đều nhận. Multi-tab không phải kịch bản được bảo đảm; dùng một tab/user khi demo.
- Mất socket không tự kết thúc call; queue/call state được dọn bởi timeout. Browser refresh có thể lấy metadata qua GET `/api/calls/active`, nhưng không khôi phục RTCPeerConnection/media.
- Khi block/unmatch: commit trạng thái chặn/kết thúc trước, gửi CALL_END, hai client dừng media. Server từ chối mọi signaling tiếp theo.
- Server startup đánh dấu call còn RINGING/CONNECTING/ACTIVE từ lần chạy trước thành FAILED/SERVER_RESTART; đây là tác vụ nghiệp vụ ở Phase 12, không chạy ở Phase 0.

### 9.4 Browser, route và TURN

- Caller bắt đầu cuộc gọi trong `/chat/{matchId}`. Cuộc gọi đến hiển thị ở chat page; notification có thể mở `/call/{callId}` để xem metadata/accept.
- Chat page và call page dùng `call.js`; signaling được phát tới user queue thay vì owning session.
- Trong cuộc gọi, điều hướng ra trang khác phải thông báo cuộc gọi sẽ kết thúc; End/cleanup được thực hiện trước. Refresh/mất trang được timeout xử lý.
- Mute/camera toggle dùng track.enabled, không renegotiate; VIDEO có sẵn audio/video tracks từ đầu. VOICE không nâng lên VIDEO giữa cuộc gọi trong baseline.
- Thiết lập STUN URL qua cấu hình server; có thể dùng STUN công khai cho demo nhưng phải kiểm tra mạng trước buổi trình bày.
- TURN là fallback có thể bật bằng cấu hình cùng protocol, không đổi backend architecture. Secret TURN dài hạn chỉ ở server; client chỉ nhận credential phù hợp thời hạn.
- localhost được browser xem là secure context cho các API cần thiết; demo hai máy qua HTTP địa chỉ LAN không có đặc quyền như localhost. Khi dùng hai máy phải chuẩn bị HTTPS tin cậy và WSS. Xin quyền camera/mic vẫn cần hành động người dùng. [getUserMedia requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
- Chứng minh P2P bằng getStats/selected ICE candidate pair: host/srflx/prflx pair không có relay trong buổi demo; nếu selected candidate là relay thì ghi rõ đang dùng TURN. Không giả định thấy video là đã chứng minh truyền trực tiếp.

## 10. SECURITY DESIGN

### 10.1 Session thay JWT

| Tiêu chí | Session | JWT |
|---|---|---|
| Web Thymeleaf cùng origin | Phù hợp sẵn với Security và cookie | Thêm quản lý token ở client |
| STOMP authentication | Kế thừa HTTP Principal | Thường cần interceptor parse token |
| Logout/thu hồi | Invalidate session và sockets | Cần TTL/refresh/revocation policy |
| Quy mô một server | Đủ dùng | Không đem lại lợi ích cần thiết cho bài này |

Chọn session. Cookie HttpOnly, SameSite=Lax, Path=/; Secure=true ở HTTPS, false chỉ ở profile localhost HTTP. Không lưu credential/JWT vào localStorage. Session ID đổi sau login; đăng xuất bằng POST có CSRF.

`BCryptPasswordEncoder` dùng strength mặc định 10. Password từ 8 đến 72 ký tự; service cũng chặn password dài hơn 72 byte UTF-8 để tránh BCrypt cắt chuỗi. Không trim password. Email normalize trước lookup; thông báo đăng nhập thất bại không phân biệt email sai hay password sai.

### 10.2 Authorization matrix

| Tài nguyên / thao tác | Điều kiện server |
|---|---|
| Sửa Profile/ảnh/preferences | Principal là owner; không nhận owner từ payload |
| Xem Public Profile | Authenticated; profile hợp lệ/được hiển thị; không Block hai chiều; DTO rút gọn |
| Like | Không self/block; hai tài khoản hợp lệ; target discoverable; cặp chưa kết thúc |
| Random | Profile/Preferences sẵn sàng, entry trong queue, tiêu chí tương thích hai chiều, không Match/Block/call bận |
| Đọc/gửi/seen/typing chat | Thành viên Match ACTIVE, không Block hai chiều |
| Call/signaling | Thành viên Match ACTIVE, không Block, đúng caller/callee role và trạng thái |
| Đọc file chat | File đã attach vào Message thuộc Match mình còn quyền |
| Đọc file chưa attach | Chỉ uploader và chưa hết hạn |
| Đọc ảnh profile | Kiểm tra quyền xem Profile của owner |
| Block/Unblock | Chính mình tạo/xóa directional block; không thao tác thay người khác |
| Report | Chính mình báo user khác; payload hợp lệ; cho phép báo người đã Block |
| Notification | user_id là principal, reference vẫn phải kiểm tra khi mở |

Sau Block, notification/event từ cặp bị lọc và các link cũ không mở được nội dung. Không thể thu hồi dữ liệu người dùng đã tải trước đó; hệ thống kiểm soát các request tiếp theo.

### 10.3 Kiểm soát input và lỗi

- Bean Validation trên request DTO và command STOMP; giới hạn chuỗi, enum, số, lat/lng; service kiểm tra điều kiện xuyên bảng.
- Profile/ProfilePreference request hiện không mang version; concurrent edits dùng JPA `@Version` nhưng lỗi optimistic lock chưa được chuyển thành contract 409 riêng.
- SQL query dùng parameter binding/Criteria; sort/filter whitelist. Không nối raw SQL từ input.
- Thymeleaf escape; chat dùng textContent, không innerHTML cho nội dung người dùng. Bio/message chỉ plain text.
- HTTP CSRF giữ bật cả JSON và multipart; fetch gửi header token. CONNECT STOMP dùng token cùng session.
- Same-origin HTTP/WS; nếu demo HTTPS thay origin thì thêm đúng origin cấu hình, không wildcard cookie CORS.
- Origin/CSRF/session/quyền là các lớp khác nhau; chỉ kiểm tra WS handshake không đủ.
- Không log password, session ID, SDP, ICE, vị trí chính xác hoặc nội dung chat. Log traceId, actor ID, loại thao tác và lỗi đã lọc.
- Logout/session expiry kết thúc HTTP session; STOMP session không có listener thu hồi riêng khi HTTP session hết hạn. Block/Unmatch chặn request tiếp theo và đóng call/match liên quan; frame đã được gửi trước đó không thể thu hồi.
- Rate limit riêng cho login/chat/call/upload chưa được triển khai.

### 10.4 Validation về vị trí

Không cho lấy tọa độ Profile qua PublicProfileDto, card, HTML data attribute hoặc API phụ. Tọa độ trong Location Message là dữ liệu người gửi chủ động chia sẻ cho người nhận đã Match; không được tự động copy sang Profile.

Vị trí nhập/chọn/GPS không được coi là vị trí đã xác thực. Khoảng cách chỉ là ước tính; lọc dùng giá trị thật, hiển thị làm tròn một chữ số thập phân.

## 11. FILE STORAGE DESIGN

### 11.1 Cấu trúc và quyền đọc

Upload root mặc định ./uploads, có thể cấu hình đường dẫn tuyệt đối. Đây là thư mục runtime cạnh JAR khi chạy, không nằm trong source/classpath.

~~~text
uploads/profiles/{userId}/{uuid}.jpg|png|gif
uploads/messages/{userId}/{uuid}.jpg|png|gif
uploads/voices/{userId}/{uuid}.webm|ogg|wav|m4a|mp3
~~~

DB chỉ lưu storage_key tương đối và metadata. `/api/media/{mediaId}` resolve file sau khi kiểm tra quyền; không map uploads/** thành static resource. Upload hiện đọc file vào memory trong giới hạn cấu hình rồi ghi thẳng file UUID dưới root; không có tmp streaming/job orphan cleanup.

### 11.2 Giới hạn baseline

| Loại | Allowlist | Giới hạn |
|---|---|---|
| Ảnh Profile | JPEG, PNG, GIF | 10 MiB/ảnh, tối đa 6 ảnh/user |
| Ảnh Chat | JPEG, PNG, GIF | 10 MiB/message, một ảnh/message |
| Voice | WebM, Ogg, MPEG, WAV, MP4/M4A variants | 15 MiB/file; server giới hạn durationMs tối đa 10 phút |
| Multipart request | Theo endpoint | File tối đa 15 MiB, request tối đa 31 MiB; mỗi endpoint nhận một file |

Spring multipart max-file-size=15 MiB, max-request-size=31 MiB; service áp 10 MiB cho ảnh và 15 MiB cho voice.

Ảnh đầu vào phải decode thành image hợp lệ và mỗi chiều không quá 8000 pixel. Ảnh không được re-encode/strip EXIF trong version hiện tại; SVG/HTML/script bị từ chối bởi allowlist và image decoder.

Tika phát hiện loại nội dung, đối chiếu allowlist và purpose; không tin MultipartFile.getContentType hoặc original filename làm storage path. Server đặt extension từ MIME phát hiện được. Audio container MIME có thể có alias video/webm dù recording chỉ audio.

Baseline không transcode/FFmpeg và không phân tích chắc chắn thời lượng/codec của mọi audio container ở server. 10 phút là giới hạn durationMs được kiểm tra; UI hiện ghi tới khi người dùng dừng, không tự stop theo timer. [MediaRecorder MIME support](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static).

### 11.3 Lifecycle upload/attach/delete

1. Authenticate, kiểm tra quyền Profile/Match và quota trước khi đọc/lưu upload.
2. Kiểm tra size, Tika MIME, allowlist và nội dung image decode. Tạo UUID và ghi dưới thư mục theo purpose/userId; không tin filename/path client.
3. `safeResolve` chuẩn hóa đường dẫn và kiểm tra target còn nằm trong root. Storage root chỉ tiến trình ứng dụng quản lý.
4. Lưu `media_files` cùng `profile_images` hoặc chat `messages`; chat upload trực tiếp tạo Message/notification trong transaction nghiệp vụ. Khi transaction lỗi, service thử xóa file vừa ghi.
5. Media profile ghi state ATTACHED; chat media và Message được lưu trong cùng flow upload.
6. GET media kiểm tra Profile visibility hoặc Match ACTIVE/Block. Voice endpoint hỗ trợ byte Range; không nhận URL raw từ client.
7. Profile image xóa row ảnh/media và file trong service transaction; không có TTL orphan job hoặc retry job riêng. Nếu filesystem/DB gặp lỗi một phía cần kiểm tra thủ công.
8. Đổi avatar dùng sort_order, slot tạm 6 để giữ unique order trong database; giới hạn sáu ảnh/profile.

Filesystem và database không có atomic transaction chung. Service thử xóa file ngay khi metadata transaction rollback, nhưng chưa có scheduled job quét orphan; lỗi cleanup cần kiểm tra thủ công. Backup demo phải lấy cả DB và upload directory. Restart/rebuild JAR không làm mất file đã upload.

## 12. MATCHING ALGORITHM

### 12.1 Discovery

Baseline eligibility chung:

- Không self, tài khoản ACTIVE, Profile hợp lệ và có ảnh.
- Không có Block trong bất kỳ chiều nào.
- Không có Match giữa cặp, kể cả Match đã kết thúc; không gợi ý lặp người đã kết nối.
- Giới tính tương thích hai chiều: lookingFor của A chấp nhận gender B và ngược lại; ANY chấp nhận ba gender.
- Tuổi A nằm trong preference tuổi B và tuổi B nằm trong preference tuổi A.
- Nếu một bên đặt radius, cả hai phải có tọa độ và khoảng cách phải thỏa radius bên đó. Nếu cả hai đặt thì dùng điều kiện của cả hai.
- city_filter nếu có phải thỏa cho mỗi bên; query filter phía A có thể siết thêm và không vượt rule hai chiều.

Discovery query lọc account/gender/birthday/city và yêu cầu có ảnh trong DB. Với phạm vi demo vài chục user, service lấy candidate theo userId, nạp Block/Match/Like/preferences theo lô, rồi lọc mutual gender/age/city/radius ở Java và phân trang sau cùng. Đây là lựa chọn đơn giản phù hợp quy mô đồ án; cần đổi sang query/keyset khi dữ liệu lớn.

~~~text
phi1, phi2 = latitude chuyển sang radian
dPhi = phi2 - phi1
dLambda = longitude2 - longitude1, chuyển sang radian
a = sin²(dPhi/2) + cos(phi1) * cos(phi2) * sin²(dLambda/2)
distanceKm = 2 * 6371.0088 * atan2(sqrt(a), sqrt(1-a))
~~~

Clamp a trong [0,1] chống sai số. Cùng điểm = 0; tọa độ thiếu → distanceKm NULL, không giả là 0. Lọc trên khoảng cách chưa làm tròn; chỉ làm tròn một chữ số khi dựng card. Java DistanceCalculator dùng cùng công thức cho Discovery và Random Matching.

Tuổi tính theo ngày tại Asia/Ho_Chi_Minh bằng số năm tròn giữa birthday và hôm nay; ngày 29/2 được tính tròn tuổi vào 1/3 trong năm không nhuận. Query birthday dùng khoảng ngày tương đương min/max tuổi và xử lý sinh nhật/leap day qua test; không lấy chênh lệch năm đơn thuần.

Sort hiện theo userId tăng để ổn định giữa các page. Không hứa snapshot ổn định nếu Profile đổi giữa hai lần tải page; client deduplicate theo userId.

**Location strategy:** người dùng nhập currentCity và có thể cung cấp tọa độ; UI chat xin browser geolocation chỉ sau khi bấm “Chia sẻ vị trí”. Không có danh mục CITY_CENTER/cities.json hoặc geocoding API trong implementation hiện tại. Label khoảng cách là ước tính; tọa độ chính xác của đối tượng không hiển thị ở Discovery.

Nếu người xem chưa có tọa độ mà tự chọn radius trong Discovery, API trả BadRequest; nếu Preference radius đang lưu mà tọa độ bị xóa, người dùng cần sửa Preferences hoặc cập nhật vị trí. Queue không tự hủy khi Profile/Preferences đổi; eligibility recheck trước khi ghép.

### 12.2 Like/Mutual Match

1. Xác định actor từ principal, chuẩn hóa pair low/high.
2. Trong transaction READ_COMMITTED, khóa hai row User bằng PESSIMISTIC_WRITE theo ID tăng dần; kiểm tra lại account, Block, profile và Match.
3. Nếu pair đã ACTIVE: trả Match hiện có, không tạo thêm; nếu đã UNMATCHED/BLOCKED: từ chối tạo lại.
4. Nếu Like chiều actor→target đã có, trả kết quả idempotent; nếu chưa thì insert với UNIQUE directional.
5. Kiểm tra Like ngược trong cùng transaction sau khi đã khóa. Nếu đủ hai chiều, MatchService.createIfAbsent tạo canonical Match ACTIVE/source MUTUAL_LIKE.
6. Ghi notification LIKE_RECEIVED một lần cho Like mới; ghi MATCH_FOUND cho mỗi người khi tạo Match mới. Cùng event_key không nhân bản.
7. Commit rồi phát event. Duplicate-key do một writer cạnh tranh hoặc retry được chuyển thành đọc lại kết quả trong transaction mới nếu transaction cũ đã rollback; không tiếp tục dùng transaction đã rollback-only.

Khóa hai User giải quyết race A Like B và B Like A cùng lúc đều không nhìn thấy chiều kia. UNIQUE pair chống trùng xuyên tất cả nguồn tạo Match. Không chỉ dùng kiểm tra exists trước save.

Like không bắt buộc target đang online; người offline nhận notification khi đăng nhập.

### 12.3 Random Matching

#### Entry và trạng thái

Java LinkedHashMap<Long, QueueEntry> theo userId, một ReentrantLock trong MatchingCoordinator. Entry hiện có userId, UUID searchId, startedAt; expiresAt được tính từ startedAt + 120 giây. Không gắn queue với connectionId hay version snapshot.

State queue nội bộ là có/không có entry. State UI: READY / SEARCHING / MATCH_FOUND / EXPIRED / ERROR. Cancel bỏ entry và status trở READY; không có state CANCELLED.

Search TTL 120 giây; cleanup/try-pair chạy mỗi 5 giây và cũng chạy khi user start/status. Không có capacity cap hoặc rate limit riêng. Entry mới không thay entry đang có của cùng user; API trả status SEARCHING hiện tại.

#### Thuật toán và tính đồng thời

1. Browser gọi POST `/api/matching/start`; subscription STOMP được thiết lập để nhận nhanh nhưng không phải điều kiện bắt đầu.
2. Coordinator lấy queue lock, dọn entry hết hạn, kiểm tra profile có ảnh/preferences và thêm tối đa một entry/user.
3. Coordinator duyệt anchor theo insertion order. Với mỗi anchor, lấy các entry phía sau thỏa giới tính/tuổi/khu vực/khoảng cách hai chiều, không Match/Block, không call bận; chọn ngẫu nhiên một ứng viên phù hợp.
4. Gỡ hai entry khỏi queue dưới lock rồi gọi RandomMatchService transaction. Transaction khóa hai User theo ID, kiểm tra lại eligibility/Match/Block/call và tạo Match/source RANDOM cùng hai notification.
5. Nếu transaction thành công, lưu status MATCH_FOUND/otherUserId trong RAM tối đa 2 phút, phát event tới hai user queue; UI tải public profile để hiển thị người được ghép.
6. Nếu cặp vừa trở nên không hợp lệ, khôi phục entry còn hạn; lỗi DB khác cũng khôi phục entry rồi báo lỗi. HTTP status là nguồn đồng bộ sau reconnect.

Queue lock không bị giữ trong khi chạy DB transaction hoặc phát STOMP. Đây là implementation một instance cho vài chục người; mỗi phép kiểm tra ứng viên có thể query repository, nên không nhắm đến lượng user lớn.

Discovery nạp preference/Like/Match/Block theo lô; Random eligibility hiện query per pair rồi recheck dưới khóa User trước commit.

#### Hủy, disconnect, xung đột

- POST cancel lấy queue lock và bỏ entry hiện hành; Match đã commit vẫn giữ status MATCH_FOUND và phải dùng Unmatch để đóng.
- Client gắn event với searchId; poll `/api/matching/status` là nguồn đồng bộ sau reconnect.
- Disconnect không hủy entry; user phải nhấn Hủy hoặc chờ TTL.
- Thay Profile/Preferences trong khi queue không tự hủy entry; eligibility được đọc lại trước lúc tạo Match.
- Like, Block, Unmatch, Message và Call có thay đổi theo cặp dùng cùng thứ tự khóa User. Luồng có DB transaction không được chờ queue lock trong khi còn giữ DB lock; queue cleanup chỉ sau transaction trả về.
- Nếu Like vừa tạo đúng cặp trước Random: Random thấy Match đã có và tìm ứng viên khác, không tạo Match RANDOM trùng.
- Nếu Block commit trước Random: recheck loại cặp. Nếu Random commit trước Block: Block lập tức đóng Match và server từ chối tương tác tiếp theo; UI dùng status/version mới nhất.
- Restart xóa queue, user về READY và chủ động Start lại; không giả phục hồi SEARCHING từ session trình duyệt.

Implementation không bảo đảm công bằng tuyệt đối hoặc tìm thấy người trong 120 giây. Khi hết hạn báo “Chưa tìm được người phù hợp”; không tự nới gender/age/radius hoặc ghép với người không tham gia queue.

## 13. UI/PAGE STRUCTURE

| Route | Trang / chức năng | Trạng thái cần thiết |
|---|---|---|
| /login | Form đăng nhập | Sai thông tin, session hết hạn, đang gửi |
| /register | Tạo tài khoản | Email trùng, password không hợp lệ |
| /home | Điểm vào hai cách tìm người, Match/notification gần đây | Profile chưa hoàn thiện có hướng dẫn |
| /profile | Hồ sơ chính mình | Chưa có hồ sơ/ảnh |
| /profile/edit | Form thông tin, interests, bộ ảnh, vị trí | Validation từng trường, upload lỗi, edit conflict |
| /profiles/{userId} | Hồ sơ người khác | 404 khi không còn quyền, Like pending/matched |
| /discovery | Card + bộ lọc + BỎ QUA / XEM PROFILE / LIKE | Loading, hết kết quả, cần location, network error |
| /random-match | Start/Cancel và kết quả | READY/SEARCHING/MATCH_FOUND/EXPIRED/ERROR |
| /matches | Danh sách kết nối ACTIVE | Chưa có Match, counterpart offline |
| /matches | Danh sách hội thoại/Match ACTIVE; không có conversation table mới |
| /chat/{matchId} | Lịch sử/chat/media/location/call controls | Loading history, retry, reconnect, Match đóng |
| /call/{callId} | Xem/accept call cụ thể; caller khởi tạo từ trang chat | Ringing, connecting, rejected, timeout, permission denied |
| /notifications | Danh sách và đánh dấu đọc | Unread/empty, reference không còn khả dụng |
| /settings | Preferences, danh sách Block/unblock, logout | Saved/error/stale version |

Navigation: HOME, DISCOVERY, RANDOM MATCH, MATCHES, MESSAGES, NOTIFICATIONS, PROFILE, SETTINGS, LOGOUT. LOGOUT là button/form POST có CSRF. Mobile dùng navbar thu gọn; tab đang hoạt động có trạng thái rõ.

Profile card: avatar, tên, tuổi, currentCity, khoảng cách ước tính nếu có, chiều cao/cân nặng nếu có, interests. Không hiển thị số tọa độ, ngày sinh đầy đủ hay field kỹ thuật. Ảnh dùng loading lazy và placeholder lỗi.

Random card hiện spinner, trạng thái chữ và nút Hủy; khi found tải public profile và hiện tên/tuổi/ảnh + “Bạn đã được ghép với …” + Mở cuộc trò chuyện. Kết quả queue được cache ngắn; người dùng có thể bắt đầu lượt sau khi cache hết hạn.

Chat tối ưu thao tác bàn phím; ghi âm có start/stop/cancel/preview/send. Không tự bắt đầu recording/camera/GPS khi tải trang. Location message hiển thị thẻ “Vị trí đã chia sẻ” và nút mở bản đồ do client dựng từ tọa độ đã được gửi; không tải SDK bản đồ bên thứ ba ngay khi mở chat.

Incoming-call panel nằm trong trang chat; trang call qua notification cũng có nút accept/reject. Autoplay audio có thể bị browser chặn; demo cần thao tác bật âm thanh và chỉ dùng một tab cho mỗi tài khoản.

## 14. IMPLEMENTATION PHASES

Mỗi Phase triển khai một phần có thể kiểm tra được. Với tính năng có UI, phải đi đủ trang/JavaScript → Controller → Service → Repository → DB và realtime khi cần. Test liên quan thực hiện ngay trong Phase; Phase 15 là kiểm thử tích hợp cuối, không phải lần đầu mới kiểm tra.

Toàn bộ schema baseline được tạo ở Phase 2; các Phase sau chủ yếu sử dụng bảng đã có. Nếu phát hiện cần schema/API khác, lập thay đổi và migration trước, không tự dùng ddl-auto=update.

### PHASE 0 — Analysis & Planning

- **Goal:** Kiểm tra môi trường, phân tích yêu cầu và khóa baseline đề xuất.
- **Files/modules involved:** PLAN.md; chỉ đọc workspace/toolchain/XAMPP.
- **Database changes:** Không có; không kết nối để sửa dữ liệu, không chạy SQL.
- **API involved:** Chỉ thiết kế contract, chưa tạo endpoint.
- **Dependencies:** Yêu cầu người dùng và tài liệu chính thức đã đối chiếu.
- **Implementation tasks:** Inventory project; chọn stack; schema/relationship; API/STOMP/WebRTC; chia Phase; test/risk/demo.
- **Testing:** Kiểm tra đủ 20 mục, coverage yêu cầu, tính nhất quán giữa schema/API/event/Phase; xác nhận chỉ PLAN.md được tạo.
- **Completion criteria:** PLAN đầy đủ, nêu khác biệt XAMPP/MySQL và giới hạn kiểm tra; gửi người dùng duyệt; dừng trước implementation.

### PHASE 1 — Project Setup & Toolchain

- **Goal:** Tạo project Java/Maven đúng baseline và build được skeleton.
- **Files/modules involved:** pom.xml, mvnw/mvnw.cmd, .mvn/wrapper, DatingApplication.java, application properties, .gitignore, README phần setup; static/vendor.
- **Database changes:** Không tạo bảng; chỉ xác minh dịch vụ/engine/port/tài khoản bằng kiểm tra đọc khi XAMPP chạy.
- **API involved:** Chưa có business API; không tạo endpoint giả.
- **Dependencies:** PLAN đã duyệt; JDK 21; khả năng tải artifact Maven và vendor assets lần đầu.
- **Implementation tasks:** Xác lập repository riêng tại DACS4 mà không chạm Git cha; tạo wrapper 3.9.16; Boot parent 3.5.16; dependencies mục 1.4; cùng JDK cho IDE/shell/wrapper; cấu hình external upload root và datasource; ghi license vendor. Chưa đổi/cài lại XAMPP.
- **Testing:** ./mvnw --version; ./mvnw -DskipTests package; dependency:tree/effective-pom để kiểm tra BOM/driver/plugin. Không tạo test rỗng để làm đẹp báo cáo. Startup cần schema được chuẩn bị ở Phase 2.
- **Completion criteria:** Wrapper chạy bằng Java 21, package thành công, versions khớp; không có source thừa hoặc schema bị tự tạo. Ghi rõ DB connectivity nếu chưa xác minh được.

**Kết quả Phase 1 (23/09/2026): ĐẠT.** Repository riêng tại `DACS4/.git` đã được tạo; `pom.xml`, Maven Wrapper, lớp khởi động Spring Boot, cấu hình local/runtime, `.gitignore`, README và vendor assets đã có. `./mvnw --version` xác nhận Maven 3.9.16 + Java 21.0.6; `./mvnw --batch-mode --no-transfer-progress -DskipTests package help:effective-pom -Doutput=target/effective-pom.xml dependency:tree -DoutputFile=target/dependency-tree.txt` đạt BUILD SUCCESS; `./mvnw --batch-mode --no-transfer-progress test` đạt BUILD SUCCESS (chưa có test source). Dependency tree xác nhận Boot 3.5.16, Hibernate 6.6.53.Final, MariaDB Connector/J 3.5.8 và Tika 3.3.2. Bootstrap 5.3.8/STOMP.js 7.3.0 đã kiểm tra integrity và license. Lệnh kết nối MariaDB qua `127.0.0.1:3306` chưa thành công vì XAMPP chưa chạy; chưa import, tạo hoặc sửa database. `target/` bị ignore và không bàn giao trong source.

**Kết quả Phase 2 (23/09/2026): ĐẠT.** `database/dating_app.sql` tạo schema v1 gồm 14 bảng nghiệp vụ và `schema_versions`; `database/demo-data.sql` chỉ chứa danh mục interest giả lập. Entity dùng enum STRING, UUID CHAR(36), LocalDate/Instant, quan hệ LAZY và lớp timestamp phù hợp với các bảng có `created_at`, `updated_at` khác nhau; không dùng Lombok. Repository đã có các truy vấn ownership, canonical Match pair, pagination message và idempotency lookup. SQL được nạp thành công vào MariaDB 10.4.28 tạm trên cổng 3307; Spring Boot khởi động với `ddl-auto=validate` và hoàn tất Hibernate schema validation, không phát DDL. XAMPP thật vẫn chưa được khởi động và chưa bị thay đổi; `dating_app_test` chưa được nạp vì chưa có dịch vụ XAMPP đang chạy.

**Kết quả Phase 3 (23/09/2026): ĐẠT.** Đã có session authentication với principal riêng, BCrypt, session fixation migration, Cookie CSRF token/header, register transaction tạo `users` và `user_preferences`, login form endpoint `/api/auth/login`, `/api/auth/me`, logout và ProblemDetail/JSON error. Kiểm thử HTTP trên MariaDB tạm xác nhận register `201`, login `200` + JSESSIONID, `/me` đúng account, logout `204` và session cũ nhận `401`; request thiếu CSRF nhận `403`. Unit test AuthService gồm normalize/hash, duplicate email và password mismatch đều pass.

**Kết quả Phase 4 (23/09/2026): ĐẠT.** Đã có Profile/Preference CRUD, tuổi tính từ birthday, validation location/enum/sở thích, private/public DTO tách tọa độ và ngày sinh đầy đủ, danh mục interest, upload tối đa 6 ảnh, MIME/Tika + ImageIO, UUID storage key, path traversal guard, metadata `media_files`, set avatar và delete. Kiểm thử HTTP trên database/storage tạm xác nhận PUT profile, public DTO không lộ tọa độ, upload PNG `201`, media đọc được qua endpoint có auth và file tồn tại trong `uploads` runtime ngoài classpath. InteractionPolicy ở Phase 5 mở rộng quyền media chat theo trạng thái Match/Block.

**Kết quả implementation Phase 5–14 (24/09/2026):** Đã tạo các service/controller/repository, DTO, templates và JavaScript cho Block/Report/Unmatch, Discovery/Haversine, Like/Match, WebSocket, Random queue, chat, ảnh/voice, WebRTC, location và các trang responsive. HTTP smoke test trên MariaDB tạm đã kiểm tra hai account, Like/Match, history/seen, upload ảnh và media ACL cho counterpart, gửi Location, ICE config và 200 response cho các trang đã đăng nhập. Random Matching đã được thử với hai tài khoản và tạo đúng Match RANDOM. Kết quả ghép tải public profile để hiển thị tên/ảnh; completion status hết hạn sau 2 phút để cho phép tìm lại. Unit test kiểm tra ranh tuổi sinh nhật/leap-day và Haversine; discovery dùng khoảng cách chính xác trước khi làm tròn 1 chữ số và phân trang sau các bộ lọc. Tại thời điểm kiểm tra HTTP này, browser STOMP/media chưa được xác nhận; kết quả Chrome bổ sung được ghi ở mục cập nhật dưới đây.

**Kiểm tra bổ sung sau cập nhật (24/09/2026):** `./mvnw --batch-mode --no-transfer-progress clean test` và `./mvnw --batch-mode --no-transfer-progress package` BUILD SUCCESS, 16/16 unit test (Auth 4, Age 2, Distance 4, MatchingCoordinator 2, CallService 1, IntegrationDatabaseGuard 3). `TEST_DB_URL=jdbc:mariadb://127.0.0.1:3308/dating_app_test ... ./mvnw --batch-mode --no-transfer-progress -Pintegration verify` BUILD SUCCESS với `DatabaseSchemaIT` 1/1; test xác nhận MariaDB tạm 10.4.28 và Hibernate `ddl-auto=validate`. `application-test.properties` không còn `spring.profiles.default` không hợp lệ; test context dùng servlet mock để cấu hình Spring Security. `IntegrationDatabaseGuard` chặn database name khác `dating_app_test`. `node --check` đạt cho toàn bộ file JavaScript. Bản source mới cũng khởi động trên cổng 18083 với Spring Context, 13 JPA repository, STOMP broker và ApplicationReady lifecycle; GET `/login` và `/api/auth/csrf` trả 200. Instance smoke test đã shutdown gọn. Không dùng XAMPP 3306. Lượt kiểm tra này mới tìm executable trong PATH. Kiểm tra bổ sung đã tìm được Google Chrome trong /Applications và thực hiện browser E2E như ghi dưới đây.


**Cập nhật UI, realtime và kiểm chứng ngày 24/09/2026:**

- Hoàn thiện giao diện kem/đỏ trầm, trang đăng nhập/đăng ký, home checklist lấy dữ liệu thật, discovery sidebar/cards, navigation mobile và trạng thái rỗng/lỗi/đang tải. Chrome đã kiểm tra desktop 1440 px và mobile 360–390 px, không có cuộn ngang trên các trang đã kiểm tra.
- Giảm request thừa khi tải Discovery; hủy response cũ khi đổi bộ lọc; tải hồ sơ Matches theo nhóm tối đa bốn request song song. Random UI tránh response polling cũ ghi đè trạng thái từ STOMP/start/cancel.
- Sửa danh tính STOMP bằng security context interceptor và principal resolver. Lỗi handler gửi về user queue riêng. Chat lọc đúng match/counterpart, giữ bản nháp khi HTTP thất bại, sửa history dedup, subscription reconnect và nhãn seen của voice. Cuộc gọi dọn media/thiết bị, xử lý từ chối quyền, tránh phát audio hai lần và ẩn video trống khi kết thúc.
- Không đổi database/schema/API. Gửi text trong giao diện dùng HTTP POST đã có để nhận xác nhận lưu; server vẫn phát realtime STOMP. Baseline vẫn hỗ trợ `/app/chat.send`.
- Maven `-Pintegration verify`: 17/17 unit test và 1/1 `DatabaseSchemaIT` đạt trên `dating_app_test` tại MariaDB 3308. Bản JAR cuối đã đóng gói; JavaScript qua kiểm tra cú pháp.
- `scripts/browser-smoke.cjs`: 13 nhóm kiểm tra đạt với hai Chrome contexts độc lập, bốn tài khoản giả trong database test; register/login/profile/avatar, Like/Match, text/seen/typing, ảnh/voice/location, reconnect, voice/video/end/reject, responsive, random matching, outsider HTTP/STOMP bị từ chối và Block đóng quyền chat. Không có uncaught JavaScript error. Screenshot/kết quả ở `target/ui-checks/`.
- WebRTC `getStats()` xác nhận trạng thái connected, selected candidate pair `host → host` và bytes nhận lớn hơn 0. Camera/mic/GPS là fake media/geolocation của Chrome; chưa coi đây là kết quả kiểm thử thiết bị thật, HTTPS hai máy hoặc TURN. Không kết luận kiểm chứng concurrency tải lớn/nhiều tab từ lượt E2E này.
- Bản JAR khởi động lúc 12:28 ngày 24/09/2026 trên cổng 8080, kết nối `jdbc:mariadb://localhost:3306/dating_app` của XAMPP 10.4.28, Hibernate validate thành công. GET `/login` và `/css/app.css` trả HTTP 200. Không import lại SQL hoặc tạo tài khoản test trong database này; server giữ chạy để người dùng thử.

### PHASE 2 — Database, Entity & Repository

- **Goal:** Có schema tái tạo được và mapping JPA khớp database thực tế.
- **Files/modules involved:** database/dating_app.sql, database/demo-data.sql khung riêng, entity/enums, repository, src/test/resources/database, application-test.properties.
- **Database changes:** Tạo đủ 14 bảng nghiệp vụ và schema_versions v1 theo mục 4; schema dating_app_test tách biệt. Kiểm tra DB hiện hữu trước import.
- **API involved:** Chưa mở business endpoint.
- **Dependencies:** Phase 1; XAMPP/phpMyAdmin hoạt động và kết nối đã xác nhận.
- **Implementation tasks:** SQL có PK/FK/UNIQUE/CHECK/index/ON DELETE; Entity không Lombok; enum/UUID/time mapping tường minh; repository query ban đầu; import trên schema trống; Hibernate validate; chuẩn bị test profile có guard tên database.
- **Testing:** Integration trên XAMPP thật: tạo account/profile, join interests, duplicate Like/pair, tự Like/Block, FK sai, enum/lat sai, avatar slot; đọc INFORMATION_SCHEMA đối chiếu constraints; mapping validate không phát DDL.
- **Completion criteria:** Import từ trống thành công; app kết nối và validate; constraint test pass; cấu trúc test không thể chạy vào dating_app; chưa có dữ liệu người dùng thật.

**Kết quả Phase 2 (23/09/2026): ĐẠT.** Đã tạo SQL/entity/repository theo baseline và kiểm tra import/schema validation trên MariaDB 10.4.28 tạm. Không thay đổi database XAMPP thật; các kiểm thử dữ liệu nghiệp vụ chi tiết sẽ chạy trong profile integration khi XAMPP được bật.

### PHASE 3 — Authentication & Security Foundation

- **Goal:** Đăng ký/đăng nhập/đăng xuất hoạt động qua Spring Security session.
- **Files/modules involved:** SecurityConfig, CustomUserDetailsService, principal, auth DTO/service/API cho register/me/csrf, security handlers, login/register templates, api-client.js, exception/validation.
- **Database changes:** Không đổi schema; dùng users và user_preferences.
- **API involved:** /api/auth/register, /login, /logout, /me, /csrf; page /login, /register.
- **Dependencies:** Phase 2; BCrypt và session theo baseline.
- **Implementation tasks:** Register transaction; unique email; login filter form-urlencoded; JSON success/failure; CSRF headers; session cookie/fixation; ProblemDetail; redirect page và 401 JSON đúng ngữ cảnh.
- **Testing:** Unit/MockMvc cho validation/hash/email trùng; login sai/đúng; session đổi sau login; thiếu CSRF bị từ chối; logout thực sự hết quyền; không lộ password hash.
- **Completion criteria:** Hai tài khoản giả có session độc lập; auth đủ flow UI→DB; API chưa login trả đúng mã; test liên quan pass.

### PHASE 4 — Profile, Preferences, Location & Profile Storage

- **Goal:** Hồ sơ và bộ ảnh thật, đủ điều kiện để tìm người.
- **Files/modules involved:** Profile/Preference/Interest services/controllers/DTO, MediaFile/Storage foundation, validators, profile templates/JS, `/api/media`.
- **Database changes:** Không đổi schema; dùng profiles,user_preferences,interests,user_interests,media_files,profile_images; seed danh mục interests/khu vực giả lập hoặc dữ liệu địa lý công khai.
- **API involved:** `/api/profile/me`, `/api/profiles/{userId}`, `/api/preferences/me`, `/api/interests`, profile image/avatar APIs, `/api/media/{mediaId}`.
- **Dependencies:** Phase 3; filesystem runtime writable; Tika + ImageIO.
- **Implementation tasks:** Profile CRUD; age calculation; validation; interests; user-supplied/current location; public/private projections; MIME/decoded-image validation; avatar ordering; image delete; settings preferences cơ bản.
- **Testing:** Owner A không sửa/xóa ảnh B; public JSON/HTML không chứa tọa độ/birthday; upload giả MIME/quá cỡ/traversal; avatar/delete không vi phạm UNIQUE; tối đa 6 ảnh dưới request đồng thời; restart vẫn đọc file; deny GPS không chặn việc nhập profile.
- **Completion criteria:** A/B hoàn thiện profile bằng UI; ảnh và dữ liệu persist thật; quyền file/DTO đúng; storage foundation có thể tái sử dụng cho chat.

### PHASE 5 — Interaction Policy, Block, Report & Match Lifecycle

- **Goal:** Khóa quy tắc tương tác trước các module Like/Random/Chat/Call.
- **Files/modules involved:** InteractionPolicy, BlockService, ReportService, Match lifecycle service, user/match lock helpers, safety DTO/API, settings block list, profile actions.
- **Database changes:** Không đổi schema; dùng blocks,reports,matches; fixture Match trong test để kiểm tra lifecycle.
- **API involved:** /api/users/{userId}/block, /api/users/{userId}/reports, /api/blocks, DELETE /api/matches/{matchId}.
- **Dependencies:** Phase 4; xác thực và readiness; schema Match đã có.
- **Implementation tasks:** Kiểm tra Block hai chiều; idempotent block/unblock/unmatch; Report receipt; lifecycle không tự mở lại; domain event Match closed để các module realtime bổ sung listener về sau.
- **Testing:** Không self Block/Report; A không Unmatch cặp C/D; block→unblock không thành ACTIVE; report retry không nhân đôi; tranh chấp lifecycle giữ state hợp lệ; policy dùng fixture cho tương tác bị cấm.
- **Completion criteria:** Các rule chạy ở service và được test độc lập; UI an toàn hoạt động; module sau gọi cùng policy, không copy logic quyền.

### PHASE 6 — Discovery & Distance

- **Goal:** Lọc và hiển thị ứng viên thật với khoảng cách đúng.
- **Files/modules involved:** DiscoveryController/Service/Repository projection, DistanceCalculator, age helper, discovery.html/js, profile card fragment.
- **Database changes:** Không đổi schema; dùng các index đã thiết kế.
- **API involved:** GET /api/discovery và public Profile API.
- **Dependencies:** Phase 5; đủ profile có ảnh và preferences.
- **Implementation tasks:** Lọc candidate theo tuổi/giới tính/thành phố, sau đó mutual preferences/Block/Match/distance trước khi phân trang; exact Haversine, thiếu tọa độ, public DTO, skip card phía client.
- **Testing:** Gender OTHER/ANY; tuổi ở ranh giới sinh nhật; 5/10/20/50/100 km và điểm sát ngưỡng; cùng điểm/NULL; hai chiều Block; SQL/Java cùng kết quả; phân trang không trùng trong dữ liệu đứng yên.
- **Completion criteria:** Card/API dùng dữ liệu DB; bộ lọc và khoảng cách đúng; không lộ vị trí chính xác; empty/error states rõ.

### PHASE 7 — Like, Mutual Match & Persistent Notifications

- **Goal:** Like hai chiều tạo đúng một Match với dữ liệu/thông báo thật.
- **Files/modules involved:** LikeService, MatchService, NotificationService phần persist, transaction/locking helpers, REST DTO/controller, matches page, Like actions.
- **Database changes:** Không đổi schema; likes,matches,notifications.
- **API involved:** `POST /api/likes/{userId}`, `GET /api/matches`, `DELETE /api/matches/{matchId}`; Unmatch trả MatchResponse.
- **Dependencies:** Phase 6 và policy Phase 5.
- **Implementation tasks:** Idempotent Like; sorted user locks; canonical pair; Match source/lifecycle; notification event_key; after-commit event; danh sách Match.
- **Testing:** Hai thread Like hai chiều đồng thời → một Match; retry Like → một row; random source fixture không bị đổi; Block/Unmatch race; rollback không phát kết quả; notification không nhân đôi.
- **Completion criteria:** A/B Like qua UI và thấy một Match persist; kiểm tra SQL/constraint và test concurrency pass.

### PHASE 8 — WebSocket Foundation, Presence & Notifications

- **Goal:** Có kênh realtime đã xác thực trước khi làm Random/Chat/Call.
- **Files/modules involved:** WebSocketConfig/SecurityConfig, registry/interceptors, realtime gateway, event/error DTO, websocket-client.js, layout notification, notifications page.
- **Database changes:** Không đổi schema; notifications và users.last_seen_at.
- **API involved:** /ws; /api/notifications, đọc một/all; STOMP destinations phần nền tảng; auth/session integration.
- **Dependencies:** Phase 7; STOMP.js local vendor.
- **Implementation tasks:** CONNECT cookie session + CSRF; destination allowlist; private user queues; connected/disconnected presence; after-commit notifications và HTTP recovery.
- **Testing:** Hai session chỉ nhận dữ liệu của mình; giả sender/subscribe broker/CONNECT thiếu CSRF bị chặn; logout socket hết quyền; đóng một tab không offline sai; missed notification lấy lại qua HTTP.
- **Completion criteria:** Realtime auth đúng và có test thực; Like/Match notification đến đúng user; endpoint/page notification dùng DB.

### PHASE 9 — Random Matching Queue

- **Goal:** Ghép ngẫu nhiên hai user phù hợp, an toàn khi request đồng thời.
- **Files/modules involved:** MatchingCoordinator, SearchEntry/queue, worker cleanup, MatchingService/API, random-match.html/js.
- **Database changes:** Không bảng queue; tái sử dụng MatchService/matches/notifications.
- **API involved:** `POST /api/matching/start`, `GET /api/matching/status`, `POST /api/matching/cancel`; SEARCHING/MATCH_FOUND/EXPIRED states.
- **Dependencies:** Phase 8 presence/realtime; Phase 7 transaction Match; Phase 6 eligibility.
- **Implementation tasks:** In-memory map một entry/user, ReentrantLock, hai chiều preferences, timeout 120 giây, cancel/status HTTP, cache kết quả 2 phút, transaction recheck.
- **Testing:** 3–20 thread tìm đồng thời; không user bị ghép hai lần trong cùng lượt; không trùng pair; không self; cặp bị Block/đã Match bị loại; cancel thắng/thua commit; disconnect/timeout/restart; tab cũ không hủy search mới.
- **Completion criteria:** C/D tìm qua hai session nhận cùng matchId; server tạo đúng một Match RANDOM; queue sạch; concurrency tests pass.

### PHASE 10 — Text Chat, History, Seen & Typing

- **Goal:** Chat TEXT bền vững và realtime trong Match ACTIVE.
- **Files/modules involved:** ChatStompController, MessageService/Repository/DTO, authorization hooks, chat.html/js, messages list, Match closed listener.
- **Database changes:** Không đổi schema; messages,notifications.
- **API involved:** `GET/POST /api/messages/{matchId}`; `/app/chat.send`, `/app/chat.seen`, `/app/chat.typing`; `/user/queue/chat`.
- **Dependencies:** Phase 8; Match ACTIVE từ Phase 7/9.
- **Implementation tasks:** Transactional save then after-commit event; clientMessageId; HTTP fallback; page/size history; seen theo messageId; typing; user presence; text escaping.
- **Testing:** A→B/B→A; C không đọc/gửi/seen A-B; retry sau ACK mất không nhân đôi; reconnect phục hồi; page history không thiếu/lặp; Block/Unmatch trong lúc gửi; XSS render plain text.
- **Completion criteria:** Hai browser chat hai chiều, refresh còn lịch sử; seen/typing đúng; mọi đường HTTP/STOMP đều kiểm tra quyền.

### PHASE 11 — Chat Image & Voice Message

- **Goal:** Gửi ảnh và ghi âm có lưu trữ, phân quyền và phát lại.
- **Files/modules involved:** Upload API, Storage/MediaAccess mở rộng, image/voice payload validators, recorder.js, chat media components.
- **Database changes:** Không đổi schema; media_files,messages.
- **API involved:** `POST /api/messages/{matchId}/image|voice`; `GET /api/media/{mediaId}`.
- **Dependencies:** Phase 10; storage Phase 4; browser MediaRecorder/getUserMedia.
- **Implementation tasks:** Multipart upload + tạo MediaFile/Message cùng flow; validate MIME/size; MediaRecorder chọn format hỗ trợ; stop mic tracks; Range playback. Không có upload API tách rời hoặc orphan cleanup job trong version hiện tại.
- **Testing:** File giả/sai extension/oversize; lấy media người khác; media attach hai lần; Block sau upload trước send; restart; record/cancel/retry; phát lại trên browser demo; từ chối microphone.
- **Completion criteria:** A gửi ảnh và voice, B xem/nghe từ dữ liệu thực; không base64 qua STOMP, không public uploads; lỗi có thông báo.

### PHASE 12 — WebRTC Voice & Video Call

- **Goal:** Cuộc gọi 1–1 hoạt động, chứng minh media P2P.
- **Files/modules involved:** CallService/Repository, STOMP controller, call.js, call.html và ICE config.
- **Database changes:** Không đổi schema; calls,notifications; startup reconcile call dở.
- **API involved:** Call metadata/active và `/api/webrtc/ice-config`; call/signaling commands trong mục 8. Chưa có call-history endpoint.
- **Dependencies:** Phase 10/11; session/presence đã ổn; secure context và thiết bị mic/camera.
- **Implementation tasks:** Call lifecycle và busy lock; caller-only initial offer, answer/trickle ICE buffer; timeout 45/90 giây; mic/camera toggle; stop tracks; reject/end/block; STUN config và TURN tùy chọn. Owning-tab signaling chưa có.
- **Testing:** Voice/video hai chiều; reject/missed/cancel/busy; đồng thời A gọi B/B gọi A; accept hai tab; ICE đến sớm; SDP giả vào call khác; deny device; disconnect/restart; Block/Unmatch đang gọi; kiểm tra selected candidate pair.
- **Completion criteria:** Local demo voice/video thành công và có bằng chứng candidate không relay cho đường P2P; Java chỉ xử lý signaling/metadata. Nếu mạng mục tiêu cần TURN, test relay riêng và ghi rõ giới hạn, không mô tả sai là direct P2P.

### PHASE 13 — Location Sharing in Chat

- **Goal:** Gửi vị trí một lần với đồng ý rõ ràng.
- **Files/modules involved:** chat location UI/JS, LocationMessage DTO/validator, MessageService extension.
- **Database changes:** Không đổi schema; fields LOCATION đã có trong messages.
- **API involved:** `POST /api/messages/{matchId}/location`; `/app/chat.location`; history ACL.
- **Dependencies:** Phase 10; geolocation secure context.
- **Implementation tasks:** Nút “Chia sẻ vị trí” → xin quyền browser → xác nhận gửi; không tự sửa Profile location; message card mở bản đồ; xử lý timeout/deny.
- **Testing:** Không có prompt/location request trước click; deny không gửi Message; lat/lng ngoài range bị chặn; chỉ counterpart có quyền xem; Block/Unmatch chặn history/location; public discovery vẫn không lộ tọa độ.
- **Completion criteria:** Vị trí được chia sẻ có chủ động và lưu đúng type; không rò qua DTO public, log hoặc notification.

### PHASE 14 — Responsive UI & Complete Interaction States

- **Goal:** Hoàn thiện trải nghiệm demo trên desktop/mobile sau khi luồng thật đã chạy.
- **Files/modules involved:** Templates/fragments, css, JS trạng thái/loading/error/accessibility.
- **Database changes:** Không có.
- **API involved:** Giữ nguyên contract; không fake dữ liệu để làm UI.
- **Dependencies:** Phase 13; mọi chức năng chính đã có.
- **Implementation tasks:** Navigation, cards, chat/call responsive; disable double submit; retry/empty/reconnect; keyboard/focus; hiển thị khoảng cách/tuổi/time nhất quán; giảm animation.
- **Testing:** Manual ở 360/768/desktop; các lỗi thường gặp; tab nền, quyền media bị deny; các nút chỉ enable theo server state. Không viết unit test chỉ để sao chép CSS/markup.
- **Completion criteria:** Demo được trên hai kích thước chính; không lỗi layout chặn thao tác; tất cả nút nối vào flow thật.

### PHASE 15 — End-to-End, Security & Concurrency Verification

- **Goal:** Chốt khả năng chạy toàn hệ thống trên môi trường demo.
- **Files/modules involved:** MatchingCoordinatorTest, CallServiceTest, DatabaseSchemaIT, thêm Unit/IT cho khoảng trống còn lại; test fixtures; checklist trong README.
- **Database changes:** Chỉ dữ liệu trong dating_app_test và dữ liệu demo được xác định; không đổi schema nếu chưa có quyết định.
- **API involved:** Toàn bộ HTTP/STOMP và WebRTC paths.
- **Dependencies:** Phase 14; 4 tài khoản giả, hai browser/profile độc lập; thiết bị/network demo.
- **Implementation tasks:** Chạy matrix mục 15; sửa đúng nguyên nhân lỗi; test race, restart, media ACL, location leak; đo mục tiêu hiệu năng vừa đủ; xác nhận import từ mới và migration path nếu có.
- **Testing:** ./mvnw test; ./mvnw -Pintegration verify trên dating_app_test; browser manual voice/video/geolocation; không dùng H2 thay cho kết luận về constraint/concurrency XAMPP.
- **Completion criteria:** Test bắt buộc pass, không compile error; không đọc/gửi trái quyền; duplicate scenarios pass; ghi nhận rõ phần môi trường chưa test hoặc cần TURN. Không tuyên bố hoàn thành khi chức năng yêu cầu còn lỗi.

### PHASE 16 — Documentation & Final Demo

- **Goal:** Người khác có thể dựng lại và trình bày đồ án theo hướng dẫn.
- **Files/modules involved:** README.md, SQL snapshot/demo seed, PLAN cập nhật trạng thái; tài liệu bổ sung chỉ khi thật cần.
- **Database changes:** Không migration mới nếu không có thay đổi được giải thích; kiểm tra SQL bàn giao và seed giả.
- **API involved:** Document contract hiện có, không thay API.
- **Dependencies:** Phase 15 pass.
- **Implementation tasks:** Hướng dẫn JDK/wrapper/XAMPP/phpMyAdmin/import/khởi động; giải thích MariaDB trong XAMPP; upload backup; credentials demo; sơ đồ Client–Server/STOMP/WebRTC; HTTPS/TURN; kịch bản và kết quả kiểm thử.
- **Testing:** Chạy lại quy trình setup trên schema mới có tên riêng và storage riêng; smoke demo chính. Không lặp toàn bộ suite nếu chỉ sửa câu chữ, trừ khi quy trình/setup thay đổi.
- **Completion criteria:** Bàn giao source + SQL + hướng dẫn + bằng chứng demo; người chấm phân biệt được ba đường truyền; không phụ thuộc dữ liệu cá nhân hay file ngoài project không được ghi rõ.

## 15. TESTING STRATEGY

### 15.1 Các lớp kiểm thử

| Lớp | Nội dung | Công cụ / môi trường |
|---|---|---|
| Unit | Age, Haversine, compatibility ANY/OTHER, call transition, queue TTL/cancel, validation | JUnit 5, Mockito; Clock/Random có thể inject để test xác định |
| MVC/security | Session/CSRF/status/DTO/ownership | MockMvc, spring-security-test |
| Repository/transaction | FK/UNIQUE/CHECK, canonical pair, locks, pagination, avatar swap | XAMPP dating_app_test; transaction thực |
| STOMP integration | Handshake cookie + CONNECT token, SEND/SUBSCRIBE ACL, actual recipient, logout/reconnect | SpringBootTest RANDOM_PORT + Java STOMP test clients |
| Browser integration | HTML/JS thực, MediaRecorder, microphone/camera/GPS, call | Chrome và Firefox hoặc hai profile tách cookie; không cần framework frontend mới |
| Demo/network | Direct candidate, TURN khi bật, HTTPS LAN, delay/disconnect | Browser WebRTC diagnostics/getStats, DevTools, log metadata |

Unit test không cần XAMPP. Integration profile phải fail rõ nếu dating_app_test không khả dụng; không silently skip rồi báo pass. Không mặc định Testcontainers/Docker; không dùng H2 để thay chứng cứ về hành vi MariaDB/MySQL.

Guard bắt buộc: test chỉ chấp nhận database name dating_app_test và upload root test riêng; không cho test reset schema/upload của dating_app. Test cạnh tranh phải dùng các transaction và connection khác nhau với latch/barrier, không chỉ gọi service tuần tự.

### 15.2 Test matrix bắt buộc

| ID | Tình huống | Kết quả cần chứng minh |
|---|---|---|
| T01 | Register trùng email đồng thời | Một account; request còn lại lỗi hợp lệ; không plain password |
| T02 | A sửa profile/xóa ảnh B bằng đổi ID | Bị từ chối, dữ liệu B nguyên vẹn |
| T03 | Public profile/discovery/notification | Không có tọa độ/birthday đầy đủ/password/storage key |
| T04 | Profile age/lọc tuổi quanh sinh nhật, 29/2 | Kết quả theo LocalDate và quy tắc được chọn |
| T05 | Haversine 0 km, NULL, sát radius, ±180 longitude | Đúng sai số cho phép; không NaN; không làm tròn trước filter |
| T06 | Like lặp và reciprocal Like đồng thời | Một Like/chiều, một Match/pair |
| T07 | Like và Random cùng tạo pair | Không Match trùng; source của Match đầu giữ nguyên |
| T08 | 3 user Random, Start lặp/nhiều tab | Một user chỉ tham gia một kết quả cho mỗi search |
| T09 | Cancel/timeout so với commit; socket disconnect | Hủy queue bằng HTTP; disconnect không tự hủy, entry hết hạn sau 120 giây; không success giả |
| T10 | Block trong lúc Like/Random/Message/Call | Không tương tác mới sau Block commit; lifecycle nhất quán |
| T11 | C giả matchId của A-B qua REST/STOMP | Không history/send/seen/call/media access |
| T12 | Subscribe /queue/** hoặc user khác | Server từ chối |
| T13 | Mất phản hồi rồi retry message cùng clientMessageId | REST trả message hiện có; STOMP event sender có ID bền; không nhân bản row |
| T14 | Reconnect khi có message mới | Reload history page + subscribe STOMP; frontend không nhân đôi message cùng ID |
| T15 | Seen khi chat ở tab nền / chỉ delivery | Không đánh seen sai; mốc chat khác bị chặn |
| T16 | File extension/MIME giả, traversal, quá cỡ | Bị chặn; không file chạy được/ra ngoài root |
| T17 | Hai send dùng cùng media, media của B | Một attach hợp lệ hoặc bị từ chối; không chiếm file |
| T18 | Restart sau upload/DB lỗi giữa upload | File hợp lệ còn; tìm và ghi nhận orphan vì chưa có cleanup scheduler |
| T19 | Call reject/missed/busy/cancel/end | Cả hai UI và DB cùng trạng thái terminal |
| T20 | Offer/ICE sai role, sai call, đến sau ended | Bị bỏ/từ chối; không relay tới người khác |
| T21 | Đồng thời hai call / hai tab Accept | User không có hai call active; multi-tab signaling chưa được bảo đảm và phải ghi rõ |
| T22 | Direct WebRTC và TURN mode nếu dùng | Ghi được loại candidate thật; Java không truyền media |
| T23 | Deny mic/camera/geolocation; insecure LAN | UI lỗi rõ; không tạo record success giả hoặc tự thu âm |
| T24 | Logout/session expire/restart server | Verify REST auth/queue TTL; startup đánh dấu call dở FAILED/SERVER_RESTART; WS session expiry còn là giới hạn cần ghi nhận |
| T25 | Unmatch/block rồi refresh chat/file URL cũ | Không còn đọc/gửi/Call; unblock không rematch |
| T26 | Avatar đổi/xóa đồng thời | Luôn ≤6 ảnh, sort liên tục sau commit, ID được giữ |
| T27 | Notification commit xong nhưng event mất | HTTP recovery có dữ liệu, event_key không trùng |
| T28 | SQL import mới và migration version | Cùng schema; không tự động DROP hoặc update bằng Hibernate |

### 15.3 Đánh giá và bằng chứng

Lưu kết quả kiểm thử theo command/môi trường/time thực hiện; tách “đã test” và “chưa test”. Video call thành công không tự chứng minh direct P2P: ghi selected candidate pair và điều kiện mạng.

Không chạy build/test ở Phase 0 vì project chưa có source/pom; các test trong PLAN là yêu cầu triển khai, không phải kết quả đã đạt.

## 16. RISKS & SOLUTIONS

| Rủi ro thực tế | Ảnh hưởng | Hướng xử lý và Phase |
|---|---|---|
| XAMPP là MariaDB 10.4.28, không phải Oracle MySQL | JDBC/dialect/version mới có thể không khớp giả định | Ghi rõ baseline; driver MariaDB + Hibernate 6.6; xác minh kết nối ở P1/P2; nếu môn bắt buộc Oracle MySQL thì sửa PLAN trước implementation |
| XAMPP binary x86_64 trên máy arm64 | Phụ thuộc khả năng chạy môi trường hiện tại | Binary --version đã chạy được; vẫn cần test dịch vụ/JDBC, không suy ra server chắc chắn vận hành |
| Chưa thấy listener 3306, chưa kiểm tra password/schema | App có thể không kết nối hoặc import nhầm DB hiện hữu | Kiểm tra XAMPP/read-only schema trước import; không reset dữ liệu không biết nguồn |
| Nhiều JDK, Maven chưa có | Compile/runtime khác nhau | Wrapper khóa Maven, release21, kiểm tra JDK IDE/wrapper |
| Repository Git nằm ở home | Có thể đưa file ngoài project vào quản lý source | Tạo repository riêng DACS4 ở P1; không chạy add/commit từ home, không xóa Git cha |
| Version dependency/BOM bị chỉnh riêng | Xung đột framework/Jakarta/driver | Chốt Boot BOM; tránh override Hibernate/Jackson; dependency tree tại setup |
| Race reciprocal Like/Random/Block | Duplicate hoặc Match sai | Sorted row locks + canonical UNIQUE + recheck trong transaction |
| DB deadlock/queue lock kéo dài | UI chờ, timeout | Thứ tự khóa nhất quán, transaction ngắn, không DB→queue lock; timeout hữu hạn; rollback và báo retry |
| Queue/presence in-memory | Mất khi restart, không scale nhiều instance | Khóa phạm vi một instance; UI READY/retry; không hứa khôi phục search |
| Lưu DB nhưng mất WebSocket event | UI thiếu message/notification tạm thời | Idempotency, ACK sau commit, history/notification REST recovery |
| File và DB không atomic | Orphan hoặc metadata không có file | READY/ATTACHED/DELETING, cleanup bù/TTL, backup cả hai |
| Static public upload | Người ngoài Match có thể xem ảnh/voice | /api/media kiểm tra ownership/membership và state, không static mapping |
| STOMP authenticate lúc handshake nhưng session đã logout | Socket còn tương tác trái ý người dùng | Session registry/listener, inbound validation, đóng socket khi hết quyền |
| Rò vị trí qua DTO/EXIF/notification | Sai yêu cầu riêng tư | Public projections, re-encode ảnh, không log tọa độ, LOCATION chỉ trong Match |
| MediaRecorder khác codec/container giữa browser | Ghi được nhưng bên kia không phát | isTypeSupported, allowlist kiểm chứng, chọn browser demo, báo không hỗ trợ; chưa transcode |
| HTTP trên IP LAN | Mic/camera/GPS không khả dụng | Localhost cho demo cùng máy; HTTPS/WSS tin cậy cho hai máy |
| NAT/firewall trường học hoặc mạng di động | ICE không chọn đường trực tiếp | Test mạng sớm, chuẩn bị TURN khi cần; không bảo đảm chỉ STUN luôn đủ |
| Một camera/mic dùng bởi hai browser cùng máy | Không mở được thiết bị/feedback | Tai nghe, test device contention; hai máy HTTPS nếu cần |
| Nhiều tab, đổi trang giữa call | Offer tới nhầm tab/mất peer connection | Owning session, accept đầu tiên thắng, call panel cùng document, không tự resume |
| A/B đã Match trước khi demo Random | Queue đúng sẽ loại cặp này, dễ bị nhầm là lỗi | Dùng C/D riêng cho Random hoặc fixture riêng trên test DB |
| Tiêu chí quá chặt hoặc ít người online | Không tìm thấy cặp | Hiển thị timeout/no candidate; demo tạo dữ liệu tương thích; không nới điều kiện ngầm |
| Manual SQL migration lỗi giữa chừng | Schema chưa hoàn tất nhưng một phần DDL đã commit | Backup, version, hướng dẫn phục hồi; validate/INFORMATION_SCHEMA; không import snapshot vào DB đang dùng |

Các rủi ro trên là điều kiện cần xử lý/kiểm chứng trong Phase tương ứng. Phase 0 chưa kiểm tra network WebRTC, JDBC login hay tốc độ thực tế.

## 17. DEMO SCENARIO

### 17.1 Chuẩn bị

- XAMPP database chạy tại localhost:3306; phpMyAdmin để quan sát; Spring Boot chạy port 8080.
- Java 21/Maven Wrapper đúng baseline; schema/seed giả riêng; upload root đúng; không phụ thuộc ảnh của người dùng thật.
- Bốn tài khoản giả A, B, C, D; tối thiểu hai browser/profile tách cookie. Các tab ẩn danh cùng một session thường vẫn dùng chung cookie, không coi là hai user độc lập.
- A/B dùng Mutual Like và chat/call. C/D dùng Random để không bị loại vì đã có Match.
- Profile đủ ảnh, tuổi ≥18, lookingFor/age/radius tương thích; có cả OTHER/ANY để kiểm tra enum.
- Dùng localhost khi cùng máy; HTTPS/WSS có certificate tin cậy khi demo hai máy; chuẩn bị mic/camera/tai nghe.

### 17.2 Client–Server và Mutual Like

1. A và B đăng ký qua UI, đăng nhập trong hai session độc lập.
2. Tạo Profile, chọn interests/vị trí và upload ảnh, đặt avatar.
3. A mở Discovery, lọc, xem B và Like: API/DB có một Like.
4. B Like A: DB có hai Like và một Match ACTIVE/source MUTUAL_LIKE.
5. Hai bên nhận Match notification. Cho thấy HTTP request → Java service → DB qua DevTools/log metadata/phpMyAdmin.

### 17.3 Realtime chat và media

1. A mở Match và gửi TEXT; B thấy ngay, trả lời.
2. Minh họa typing và seen; refresh chứng minh lịch sử từ DB.
3. A upload ảnh rồi gửi; B xem qua endpoint có quyền.
4. A ghi âm, preview và gửi; B phát lại.
5. A chủ động chia sẻ location; B mở thẻ vị trí. Discovery vẫn chỉ hiện khoảng cách.
6. Dùng C thử ID/API của chat A-B: server từ chối, không chỉ ẩn menu.

### 17.4 Voice/Video và bằng chứng P2P

1. A gọi thoại B, B accept; nói/nghe hai chiều, mute/end.
2. A gọi video B, B accept; camera/mic toggle.
3. DevTools cho thấy STOMP CALL_REQUEST/OFFER/ANSWER/ICE đi qua Java.
4. Browser WebRTC diagnostics/getStats ghi selected candidate pair không relay trong demo direct.
5. Java log chỉ chứa call IDs/state/metadata; không upload media stream của cuộc gọi.
6. Thử reject hoặc timeout. Nếu demo TURN, trình bày riêng rằng media đang qua relay.

### 17.5 Random và Safety

1. C/D cùng mở /random-match, Start, hiện SEARCHING.
2. Server queue chọn cặp, cả hai nhận cùng Match ID/source RANDOM; Open Chat gửi thật.
3. Thử Cancel hoặc timeout ở lượt với tài khoản chưa có cặp phù hợp.
4. A Block B trong lúc A-B có tương tác; cuộc gọi kết thúc, chat/file/call/Like bị chặn và không xuất hiện trong Discovery/Random.
5. Unblock không phục hồi Match. Report ghi nhận thật; Unmatch C-D đóng conversation.

Không dùng lại A/B để kỳ vọng tạo Match RANDOM sau khi đã có Match. Không xóa dữ liệu trực tiếp giữa buổi demo để che quy tắc nghiệp vụ.

## 18. DEFINITION OF DONE

### 18.1 Done của Phase 0

- Có PLAN.md với đủ 20 mục và các Phase có Goal/Files/Database/API/Dependencies/Tasks/Testing/Completion criteria.
- Đã kiểm tra workspace, Java, Maven, XAMPP binary/config và Git root; phân biệt điều đã xác minh với điều chưa biết.
- Baseline schema/API/event/queue/storage/security được đề xuất cụ thể; khác biệt XAMPP/MySQL được nêu rõ.
- Không có implementation, tạo bảng, migration, UI hoặc source refactor trong lần này.
- Dừng để người dùng duyệt trước Phase 1.

### 18.2 Done của một Phase implementation

- Đạt completion criteria của Phase; không chỉ có UI/static mock.
- Compile thành công, test liên quan pass; nếu fail phải tìm nguyên nhân và sửa tối thiểu trước khi đi tiếp.
- Không nhân đôi class/module/API/schema; package/import/dependency đúng.
- Quyền được kiểm tra ở service cho mọi đường truy cập mới; DTO/input/error nhất quán.
- Không thay baseline âm thầm. Nếu có thay đổi được chấp nhận, có migration/tác động/test và cập nhật PLAN.

### 18.3 Done của toàn đồ án

- Toàn bộ FR01–FR15 hoạt động; đăng ký/profile/discovery/Like/Random/chat/media/location/call/notification/safety đều dùng dữ liệu thật.
- Unique Like/Match, idempotent Message/Report/Call và race tests đạt.
- Không đọc hoặc gửi vào chat ngoài quyền; Block/Unmatch có hiệu lực ở HTTP/STOMP/file/call.
- Voice/video thực hiện được trên môi trường demo, có bằng chứng direct P2P và giải thích TURN nếu dùng.
- SQL import được bằng phpMyAdmin; schema version và Hibernate validate khớp; dữ liệu demo tách riêng.
- Runtime upload tồn tại sau rebuild/restart; MIME/size/path/ACL được kiểm thử.
- Responsive đủ demo; trạng thái lỗi/permission/reconnect rõ.
- Maven unit/integration tests và manual browser matrix có kết quả thật; không báo pass cho phần chưa chạy.
- README đủ để dựng lại từ project + XAMPP, nêu đúng engine và các giới hạn môi trường.

## 19. RECOMMENDED IMPLEMENTATION ORDER

~~~text
P0 PLAN được duyệt
 → P1 Setup/toolchain
 → P2 SQL/schema/entity/repository
 → P3 Authentication/security
 → P4 Profile/preferences/location/profile storage
 → P5 Interaction policy/Block/Report/Unmatch
 → P6 Discovery/Haversine
 → P7 Like/Mutual Match/persistent notifications
 → P8 WebSocket/presence/realtime notifications
 → P9 Random queue
 → P10 Text chat/history/seen/typing
 → P11 Image/voice message
 → P12 WebRTC voice/video
 → P13 Chat location sharing
 → P14 Responsive/error states
 → P15 Full verification
 → P16 Documentation/demo
~~~

Điều chỉnh so với thứ tự ban đầu: đưa upload nền tảng vào Profile; đưa Block/authorization lên trước Like/Random; đưa WebSocket/presence lên trước Random; tạo notification bền vững cùng sự kiện nghiệp vụ rồi thêm realtime. Cách này tránh viết lại các module vì thiếu quyền, presence hoặc file storage.

Thử nghiệm và tài liệu được cập nhật trong từng Phase. Một Phase chưa đạt điều kiện không được xem là hoàn thành chỉ vì Phase sau có giao diện đẹp hơn.

## 20. NEXT STEP

**Quyết định dữ liệu được duyệt (27/09/2026):** Người dùng chọn database demo mới và cho phép tự hoàn tất để app chạy. Tạo `dating_app_public` trên XAMPP bằng schema v1 hiện có (chỉ đổi tên database khi nạp, không đổi table/API/entity); tạo lại danh mục và 10 tài khoản mẫu. Giữ `dating_app` bị lỗi và uploads cũ. Instance demo dùng storage `uploads/public`, seed manifest riêng. Hai file runtime root `application-local.properties`, `application-share.properties` (Git ignore) lưu DB/storage của máy này; cấu hình nguồn/JAR vẫn có thể ghi đè bằng biến môi trường. Sau nạp, xác minh DB đọc được, đăng nhập, ảnh, HTTPS/WSS và ghép/chat qua public link.

**Kết quả sau khi người dùng duyệt database mới:** `dating_app_public` tạo thành công trên XAMPP 3306; có 10 user/profile/profile image và danh mục sở thích. Hai file runtime root giữ DB/storage riêng; backup SQL/ảnh trong `logs/backups`. App đang phục vụ qua `https://molecules-version-powell-trace.trycloudflare.com` (link tạm theo phiên). Đã sửa race ở auth/chat/call khi người dùng thao tác trước khi API khởi tạo hoàn tất: bind handler trước await, auth form dùng POST, gửi chat chờ initialization. Không đổi API/schema. Maven package đạt 17/17 unit test; 6 nhóm public browser check đạt về Secure session/CSRF, WSS, ảnh/responsive, mutual Like, chat/seen, incoming call/reject và không uncaught JS errors. `target/public-checks/results.json` lưu bằng chứng. TURN/thiết bị thật còn là giới hạn đã nêu, không khẳng định media gọi được qua mọi mạng.


**Triển khai chia sẻ Internet (27/09/2026):** Người dùng yêu cầu truy cập từ thiết bị khác. Bổ sung profile `share` cho HTTPS kết thúc tại Cloudflare Tunnel, Java chỉ bind loopback, Secure session cookie và forward headers chỉ tin proxy loopback. Launcher lấy hostname tunnel cụ thể làm WebSocket origin allowlist. Dùng một Java instance với XAMPP và uploads hiện có; không đổi schema/API. Đây là phương án demo trong lúc chưa có VPS/domain, máy chủ local phải luôn chạy. TURN vẫn là cấu hình riêng cần thiết khi hai mạng không thiết lập được direct WebRTC. Hướng dẫn và trạng thái được ghi trong README; chưa coi Quick Tunnel là hosting 24/7.

**Kết quả triển khai 27/09:** `./mvnw package` đạt 17/17 unit test. Binary cloudflared 2026.9.3 tải từ release chính thức; tunnel đã thiết lập được kết nối tới Cloudflare qua HTTP/2. App profile share khởi tạo Spring/schema validation nhưng dừng khi truy vấn `dating_app.calls` với lỗi 1932; kiểm tra riêng `users` cũng lỗi. `information_schema.tables` có 15 bảng, `INNODB_SYS_TABLES` không có `dating_app/%`. Launcher đã dừng cả app và tunnel; không có URL hoạt động bàn giao. Chưa thay đổi schema/dữ liệu. Đang chờ lựa chọn dữ liệu từ người dùng (backup/phục hồi hoặc database demo riêng); không tự chuyển sang database trống.

Các module và giao diện đã sẵn sàng chạy thử local. Bước tiếp theo là demo trên thiết bị thật: hai tài khoản/session độc lập, mic/camera/tai nghe thật; nếu dùng hai máy cần HTTPS/WSS. Đối chiếu các mục Phase 15 còn lại về TURN, nhiều tab và concurrency trước khi kết luận hoàn thành toàn bộ tiêu chí của buổi bảo vệ. Hướng dẫn chạy và kết quả mới nhất nằm trong README.

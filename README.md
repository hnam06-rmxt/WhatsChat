# WhatsChat (Messenger-like web chat)

- `client/`  React + Vite (STOMP qua @stomp/stompjs, axios, react-router-dom)
- `server/`  Spring Boot 3.4 (Java 17+), PostgreSQL, JWT, WebSocket STOMP, Flyway

## Chay server
1. Tao user + database trong psql:
   ```sql
   CREATE USER chat WITH PASSWORD 'change_me';
   CREATE DATABASE chatdb OWNER chat ENCODING 'UTF8' TEMPLATE template0;
   ```
2. `cd server` roi `mvnw.cmd spring-boot:run` (Windows) hoac mo bang IntelliJ chay `ChatServerApplication`.
   Flyway tu tao bang tu `src/main/resources/db/migration/V1__init_schema.sql`.
3. Server chay o http://localhost:8080

## Chay client
Can Node.js 20.19+ (Vite 8).
1. `cd client` -> `npm install` (lan dau)
2. `npm run dev` -> http://localhost:5173
3. Server khong o `http://localhost:8080` thi tao file `client/.env.local` voi dong `VITE_API_URL=http://<host>:<port>`

## Gọi thoại

Mở ứng dụng trên localhost hoặc HTTPS và cấp quyền microphone. Cuộc gọi nhóm hỗ trợ tối đa 8 người.
Khi triển khai qua các mạng khác nhau, có thể cấu hình STUN/TURN trong `client/.env.local` bằng
`VITE_ICE_SERVERS`, một mảng JSON các đối tượng ICE có trường `urls` và thông tin đăng nhập TURN nếu cần.
Chỉ dùng thông tin xác thực TURN có thời hạn vì cấu hình Vite được gửi xuống trình duyệt.

## Email đăng ký

Server mặc định gửi qua SMTP local ở `localhost:1025`. Có thể cấu hình
`SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `SMTP_AUTH`, `SMTP_USERNAME`,
`SMTP_PASSWORD` và `SMTP_STARTTLS` (bắt buộc STARTTLS nếu đặt `true`).

Gửi mail thật qua Gmail: bật xác minh 2 bước, tạo mật khẩu ứng dụng tại
https://myaccount.google.com/apppasswords, chép `server/smtp.properties.example` thành
`server/smtp.properties` rồi điền email và mật khẩu ứng dụng. File này đã nằm trong `.gitignore`.
Biến môi trường cùng tên sẽ ghi đè giá trị trong file.

## API chinh
| Method | Path | Mo ta |
|---|---|---|
| POST | /api/auth/register `{username, displayName, email}` | 201, trả người dùng và gửi mật khẩu tạm qua email. SMTP lỗi trả 503 và hủy tạo tài khoản. |
| POST | /api/auth/login `{username, password}` | Trường `username` nhận tên đăng nhập hoặc email. Trả `{mustChangePassword: true, changePasswordToken}` nếu cần đổi mật khẩu. Token có hạn 10 phút và chỉ dùng để đổi mật khẩu lần đầu. Khi đã đổi, trả `{token, user, mustChangePassword: false}`. |
| POST | /api/auth/change-password `{changePasswordToken, temporaryPassword, newPassword, confirmPassword}` | Dùng một lần. Nhập lại mật khẩu tạm từ email. Mật khẩu mới và xác nhận phải trùng khớp. Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte UTF-8, gồm chữ hoa, chữ thường, số, ký tự đặc biệt và phải khác mật khẩu tạm. Thành công trả JWT. |
| GET | /api/users?q=&page=0&limit=20 | Danh sách tài khoản theo tên đăng nhập, lọc theo tên hoặc username. `q` có thể bỏ qua. |
| GET | /api/users/presence | Danh sách ID đang trực tuyến và số phiên bản của trạng thái. |
| GET | /api/users/me | Hồ sơ tài khoản hiện tại. |
| PUT | /api/users/me/avatar | Tải ảnh PNG/JPEG bằng trường multipart `file`, tối đa 5 MB và 24 megapixel. |
| GET | /api/users/{id}/avatar | Ảnh đại diện PNG, cần JWT. |
| PUT | /api/users/me/password `{currentPassword, newPassword, confirmPassword}` | Đổi mật khẩu hồ sơ, cần JWT. |
| GET | /api/conversations | sidebar (tin cuoi + so tin chua doc) |
| GET | /api/contacts, /api/contacts/lookup?identifier= | Danh sách bạn bè, lời mời, tài khoản đã chặn và tìm chính xác theo username hoặc email. |
| POST, PUT | /api/contacts/{peer}/request, /api/contacts/{peer}/accept | Gửi hoặc chấp nhận lời mời kết bạn. |
| DELETE | /api/contacts/{peer} | Hủy lời mời, từ chối hoặc xóa kết bạn. |
| PUT, DELETE | /api/contacts/{peer}/block | Chặn hoặc bỏ chặn. Chặn đồng thời xóa kết bạn. |
| POST | /api/conversations/direct `{userId}` | Mở chat 1-1 giữa hai người đã kết bạn. Chat cũ vẫn xem được sau khi xóa bạn. |
| POST | /api/conversations/group `{name, memberIds}` | Tạo nhóm từ 3 tài khoản khác nhau, tính cả chủ nhóm. |
| PUT | /api/conversations/{id}/name `{name}` | Chủ nhóm hoặc quản trị viên đổi tên nhóm. |
| PUT | /api/conversations/{id}/nickname `{nickname}` | Đặt biệt danh riêng cho người kia trong chat cá nhân. Gửi chuỗi rỗng để xóa. |
| PUT | /api/conversations/{id}/mute `{muted}` | Bật hoặc tắt thông báo cho riêng tài khoản hiện tại. |
| PUT | /api/conversations/{id}/chat-pin `{pinned}` | Ghim hoặc bỏ ghim cuộc trò chuyện trên danh sách của riêng tài khoản. |
| DELETE, PUT | /api/conversations/{id}/history, /api/conversations/{id}/visibility | Xóa lịch sử ở phía mình hoặc mở lại cuộc trò chuyện để xem tin mới. |
| GET | /api/conversations/{id}/browse?kind=&q=&beforeId= | Lọc `IMAGES`, `FILES`, `LINKS` hoặc tìm `SEARCH` theo nội dung/tên tệp. |
| DELETE | /api/conversations/{id}/membership | Thành viên hoặc quản trị viên rời nhóm. |
| GET | /api/conversations/{id}/state | Thành viên, quyền, mốc đã nhận và đã xem, tin ghim và yêu cầu đang chờ. |
| POST | /api/conversations/{id}/messages/attachment | Gửi multipart `file` tối đa 10 MB, kèm `content` nếu muốn. |
| GET | /api/conversations/{id}/messages/{messageId}/attachment | Tải file, cần JWT của thành viên hội thoại. |
| PUT, DELETE | /api/conversations/{id}/pin | Ghim một tin bằng `{messageId}` hoặc bỏ ghim. |
| POST | /api/conversations/{id}/members `{userId}` | Chủ nhóm hoặc quản trị viên thêm thành viên. |
| POST | /api/conversations/{id}/member-requests `{userId}` | Thành viên đề xuất một người vào nhóm. |
| POST | /api/conversations/{id}/member-requests/{userId}/review `{approve}` | Chủ nhóm hoặc quản trị viên duyệt hoặc từ chối. |
| DELETE | /api/conversations/{id}/members/{userId} | Chủ nhóm xóa quản trị viên hoặc thành viên, quản trị viên xóa thành viên thường. |
| PUT | /api/conversations/{id}/members/{userId}/role `{role}` | Chủ nhóm đặt quyền `ADMIN` hoặc `MEMBER`. |
| DELETE | /api/conversations/{id} | Chỉ chủ nhóm xóa nhóm. |
| GET | /api/conversations/{id}/messages?beforeId=&limit= | lich su, phan trang cursor |
| POST | /api/conversations/{id}/messages `{content}` | gui tin |
| DELETE | /api/conversations/{id}/messages/{messageId} | Xóa tin ở phía tài khoản hiện tại. |
| PUT | /api/conversations/{id}/messages/{messageId}/recall | Người gửi thu hồi tin và tệp đính kèm cho mọi người. |
| PUT, DELETE | /api/conversations/{id}/messages/{messageId}/reaction | Đặt một biểu cảm `{emoji}` hoặc gỡ biểu cảm của mình. |
| POST | /api/conversations/{id}/delivered `{messageId}` | Xác nhận thiết bị của người nhận đã nhận tin đến mốc này. |
| POST | /api/conversations/{id}/read `{messageId}` | Xác nhận đã xem tin đến mốc này và cập nhật cả mốc đã nhận. |

## WebSocket (STOMP)
- Ket noi `ws://localhost:8080/ws`, header CONNECT `Authorization: Bearer <jwt>`
- Gui: `/app/chat.send` `{conversationId, content}`
- Nhận tin bằng `/topic/conversations.{id}`. Màn hình chat tải 15 tin gần nhất và tải tiếp bằng `beforeId` khi cuộn lên.
- Nhận cập nhật hội thoại bằng `/user/queue/conversation-changes` để đồng bộ trạng thái đã xem, ghim và thành viên.
- Nhận trạng thái online bằng `/topic/presence`. Trạng thái được lưu trong bộ nhớ của một backend và tính theo số kết nối đang mở.
- Nhận lời mời gọi và tín hiệu WebRTC bằng hàng đợi riêng `/user/queue/calls`. Các phòng gọi hoạt động trong bộ nhớ của một backend.

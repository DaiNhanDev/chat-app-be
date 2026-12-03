# Hướng dẫn cho agent

Áp dụng cho toàn bộ repository này.

## Giao tác vụ code cho `agy` và review kết quả

1. Trước khi sửa code, Codex viết prompt và giao `agy` triển khai. Prompt nêu mục tiêu, phạm vi, file hoặc luồng liên quan, ràng buộc và tiêu chí hoàn thành. Áp dụng quy định về unit test trong tài liệu này khi giao việc.
2. Khi `agy` hoàn tất, Codex tự đọc diff và kiểm tra qua điểm vào thực tế. Đối chiếu hành vi với yêu cầu, xem các trường hợp biên và sửa sai sót tìm được.
3. Rà hiệu năng ở luồng vừa đổi, nhất là truy vấn lặp, lượt đọc hoặc ghi thừa và tải dữ liệu lớn. Tối ưu các điểm có tác động thực tế, đo trước và sau khi phù hợp. Chạy lại kiểm tra liên quan rồi báo cáo kết quả và phần còn chưa xác minh.

Nếu phiên làm việc chưa truy cập được `agy`, ghi rõ giới hạn và tiếp tục triển khai trực tiếp trong phạm vi được phép.

## Không tự viết unit test

- Không tạo mới, bổ sung hoặc chỉnh sửa unit test khi triển khai tính năng, sửa lỗi hay refactor.
- Không tự thêm file test, mock, fixture, script hoặc dependency để phục vụ unit test.
- Chỉ viết hoặc sửa unit test khi người dùng yêu cầu trực tiếp trong tác vụ hiện tại.
- Một số file trong `test/` còn mô tả luồng REST dùng Firebase ID token cũ. Dùng router hiện tại để đối chiếu hành vi. Không khôi phục file test, cấu hình coverage hoặc lệnh chạy unit test nếu người dùng chưa yêu cầu trực tiếp.
- Kiểm tra thay đổi bằng typecheck, lint, build hoặc kiểm tra thủ công phù hợp.
- Khi báo cáo kết quả, nêu rõ các bước kiểm tra đã thực hiện và giới hạn còn lại; không viết unit test chỉ để hoàn thành bước xác minh.

## Điểm vào và luồng HTTP

- [src/server.ts](src/server.ts) mở cổng `PORT` mặc định `3615`. Khi tắt process, server đóng kết nối HTTP và đợi các tác vụ push đang chạy trong thời hạn cho phép.
- [src/app.ts](src/app.ts) cấu hình middleware Express, khởi tạo kết nối MongoDB qua [src/db/init.ts](src/db/init.ts), mount `/docs`, phục vụ file tại `/uploads/images` và mount API tại `/api/v1`.
- [src/routes/index.ts](src/routes/index.ts) nối router và các dependency chat từ [src/services/firebase.service.ts](src/services/firebase.service.ts). Bắt đầu từ router theo tính năng khi truy vết request.

```text
HTTP /api/v1 → router → xác thực và phân quyền → Joi hoặc Multer → controller
controller → service hoặc repository thiết bị push → MongoDB, RTDB, file trên đĩa hoặc FCM
kết quả → SuccessResponse | lỗi → catchError → errorHandler
```

Các path API dưới đây tính từ `/api/v1`. Controller trả `{ success, statusCode, message, data }` qua [SuccessResponse](src/utils/success.response.ts). [errorHandler](src/middlewares/error.ts) chuẩn hóa lỗi thành `{ success, statusCode, errorCode, message }`.

## Đăng nhập và quyền truy cập

- `POST /auth/login` → `AccessService.login` kiểm tra mật khẩu bcrypt trong MongoDB → `createTokenPair` cấp JWT access và refresh hạn 365 ngày → `AccessController.login` đặt cookie `chatapp_session` HttpOnly. `GET /auth/session` kiểm tra cookie và tài khoản để khôi phục phiên. `POST /auth/logout` xóa cookie hiện tại. `sessionOrigin` kiểm tra origin của ba route cookie. `GET /auth/me` dùng JWT để lấy thông tin tài khoản hiện tại. [Router auth](src/routes/v1/auth/index.ts) · [AccessController](src/controllers/access.controller.ts) · [AccessService](src/services/access.service.ts) · [JWT](src/utils/auth/auth.utils.ts) · [Cookie](src/utils/session-cookie.ts)
- `POST /auth/change-password` lấy Mongo ID từ JWT → so mật khẩu hiện tại bằng bcrypt → ghi hash mới có điều kiện theo hash cũ. Đăng nhập lần tiếp theo dùng mật khẩu mới. JWT đã cấp giữ thời hạn cũ. [AccessService](src/services/access.service.ts) · [UserRepository](src/repositories/user.repository.ts)
- `deserializeUser` đọc JWT server từ Bearer. `/users` tải lại tài khoản MongoDB qua `requireCurrentUser` rồi kiểm tra `ADMIN`. `/chat`, `/conversations` và `/push` tải tài khoản qua `requireChatUser` để tạo `req.chatUser`. Middleware `requireFirebaseUser` còn trong source và hiện không gắn vào các router này. [Router users](src/routes/v1/user.ts) · [Router chat và push](src/routes/v1/chat.ts) · [Xác thực JWT](src/middlewares/deserializeUser.ts)
- `accountId` là Mongo `_id`. UID chat mặc định là chuỗi của `_id`, hoặc `firebaseUid` nội bộ đã ánh xạ cho tài khoản cũ. RTDB dùng UID chat trong `memberIds`, `senderId`, `likes` và push registry. `POST /auth/firebase-token` dùng JWT server để cấp custom token có claim `chatRead`. FE đổi custom token thành phiên Firebase rồi đọc `rooms/{roomId}/messages` qua listener. [ChatActor](src/services/chat-account.service.ts) · [Firebase Admin](src/configs/firebase.config.ts)

## Tài khoản và phòng

- `POST /auth/register-admin` bootstrap ADMIN đầu tiên. ADMIN đang hoạt động tạo ADMIN khác qua `POST /users/admin` hoặc `POST /users` với role `ADMIN`. Tạo USER qua `POST /auth/register` hoặc `POST /users` đi theo `UserService.create` → giữ chỗ tài khoản MongoDB bằng `pendingRoomAdminId` → `ensureUserRoom` tạo phòng và chỉ mục RTDB → kích hoạt tài khoản và trả `{ user, conversation }`. Cùng ADMIN gửi lại cùng dữ liệu để tiếp tục lần tạo còn dang dở. [UserService](src/services/user.service.ts) · [UserRepository](src/repositories/user.repository.ts)
- `GET /users` phân trang thông tin công khai trong MongoDB. `GET /users/{id}` lấy một tài khoản đang hoạt động. `PATCH /users/{id}` cập nhật các trường trong Joi schema và hash mật khẩu nếu ADMIN gửi trường `password`. [UserController](src/controllers/user.controller.ts) · [UserService](src/services/user.service.ts)
- `POST /conversations` cho ADMIN tạo hoặc mở lại phòng 1–1 với đúng một USER. `ConversationRepository.create` tìm phòng cũ trước, sau đó dùng `_server/userRooms/{accountId}` để giữ một slot trên mỗi USER. Mỗi vòng đời phòng mới có ID mới. Phòng được giữ chỗ trong `rooms/{roomId}/reservation` rồi mới ghi `info`. [ConversationService](src/services/conversation.service.ts) · [ConversationRepository](src/repositories/conversation.repository.ts)
- `GET /chat/people` tra email chính xác và trả Mongo ID dùng trong `participantIds`. `GET /conversations` lấy index `userConversations/{uid}`, đọc `rooms/{roomId}/info`, kiểm tra lại thành viên và sắp xếp theo `updatedAt`. FE lấy danh sách khi mở chat rồi gắn listener vào phòng đã chọn. [ConversationController](src/controllers/conversation.controller.ts) · [ConversationRepository](src/repositories/conversation.repository.ts)
- `DELETE /users/{id}` đánh dấu `deletedAt` trong MongoDB → dọn phòng liên quan, slot và chỉ mục RTDB → dọn ảnh theo phòng → xóa bản ghi tài khoản. `_server/chatImageCleanup/{accountId}/{roomId}` giữ dấu dọn ảnh để lần gọi lại có thể tiếp tục sau khi phòng đã bị xóa. [UserService](src/services/user.service.ts) · [ConversationRepository](src/repositories/conversation.repository.ts)

## Tin nhắn, upload ảnh và trạng thái đọc

| Thao tác                                                                 | Luồng trong source                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /conversations/{id}/messages`                                      | `ChatController.send` → `ChatService.send` → `ChatRepository.save`. Một transaction cấp `sequence`, ghi `rooms/{id}/messages/{clientMessageId}` và cập nhật preview, `readState`, `unreadRevision` trong `info`. Gửi lại cùng ID, người gửi và nội dung trả tin đã có.                                                                                               |
| Gửi ảnh qua cùng `POST`                                                  | `uploadChatImage` dùng Multer ghi file tạm → `readImageUpload` kiểm tra chữ ký file và trường form → `ChatService.sendImage` kiểm tra thành viên, chuyển file vào thư mục ảnh rồi gọi luồng gửi chung. Ảnh JPEG, PNG hoặc WebP tối đa 5 MiB. RTDB lưu `message.image.url` và metadata. FE hiển thị trực tiếp qua URL `/uploads/images/...`. URL mở được khi có link. |
| `DELETE /conversations/{id}/messages/{messageId}`                        | `ChatRepository.deleteMessage` kiểm tra người gửi còn là thành viên, cập nhật preview và số chưa đọc, rồi ghi `deletedMessages/{messageId}` để lần gửi lại không tạo lại tin. `ChatService.deleteMessage` dọn file trên đĩa sau commit RTDB.                                                                                                                         |
| `PUT` hoặc `DELETE` trên `/conversations/{id}/messages/{messageId}/like` | `ChatRepository.setMessageLike` thêm hoặc gỡ `likes/{uid}` của người gọi. Người gọi phải là thành viên và khác người gửi tin. Lặp lại cùng thao tác giữ nguyên trạng thái và số lượt.                                                                                                                                                                                |
| `PUT /conversations/{id}/read`                                           | `ChatRepository.markRead` nâng mốc `through` theo `sequence` của `throughMessageId` và giữ lại số tin đến sau mốc. `roomReadSummary` tính `unreadCount`, `unreadRecipients` và `unreadRevision` cho người gọi.                                                                                                                                                       |

[ChatController](src/controllers/chat.controller.ts) · [ChatService](src/services/chat.service.ts) · [ChatRepository](src/repositories/chat.repository.ts) · [Multer](src/middlewares/uploadChatImage.ts) · [Kiểm tra ảnh](src/validators/chat-image.validator.ts) · [File ảnh](src/repositories/chat-image-files.repository.ts) · [Trạng thái đọc](src/utils/chat-read-state.ts)

Giữ kiểm tra thành viên và thay đổi dữ liệu liên quan trong cùng transaction RTDB khi sửa luồng gửi, xóa, đánh dấu đã đọc hoặc Like. Callback transaction có thể nhận `null` do cache chưa đầy và có thể chạy lại. `clientMessageId` cũng là key của tin nên đi qua [validate key RTDB](src/utils/firebase-key.ts).

## Push và phía FE

- `PUT /push/devices/{deviceId}` đăng ký token FCM theo `req.chatUser.uid`. `DELETE` gỡ đăng ký của UID đó. `_server/pushRegistry` lưu thiết bị và chỉ mục hash của token. `version` dùng để tránh kết quả FCM đến muộn xóa nhầm token đã thay. [PushDeviceController](src/controllers/push-device.controller.ts) · [PushDeviceRepository](src/repositories/push-device.repository.ts)
- `ChatService.send` gọi `PushService.notify` sau khi commit tin mới. Tin gửi lặp không phát push lần nữa. Push lấy thiết bị của người nhận, cộng số tin chưa đọc cho họ và tạo link `PWA_BASE_URL/?conversationId=...`. ADMIN nhận thêm số USER có tin chưa đọc trong phòng 1–1. Lỗi FCM vẫn giữ tin đã commit. [PushService](src/services/push.service.ts) · [Tổng hợp chưa đọc](src/services/firebase.service.ts)
- FE quản lý quyền notification, service worker, Firebase client và RTDB listener. Rules tích hợp nằm trong `../chatapp/database.rules.json` nếu checkout FE nằm cạnh BE. Rules chỉ cấp quyền đọc `messages` cho UID có `chatRead` và thuộc phòng. File [database.rules.after-express.json](docs/firebase/database.rules.after-express.json) là bản Rules của luồng cũ. [Hướng dẫn FE](README.md#tích-hợp-chat-notification-và-pwa) · [Chi tiết chat và push](docs/chat-push.md)

## Hợp đồng API, cấu hình và deploy

- Khi sửa endpoint, đối chiếu router, [Joi schema chat](src/validators/chat.validator.ts) hoặc [Joi schema user](src/validators/user.validator.ts), controller và `src/openapi/paths/`. Swagger chính được tạo bởi [swagger.document.ts](src/openapi/swagger.document.ts). Hợp đồng FE chọn route auth/user và dùng chung các path chat trong [chat-contract.document.ts](src/openapi/chat-contract.document.ts). Kiểm tra `/docs/swagger.json` và `/docs/chat-contract/swagger.json` khi thay đổi hợp đồng.
- Thay đổi biến môi trường cần đối chiếu [.env.example](.env.example), [env.config.ts](src/configs/env.config.ts), [workflow](.github/workflows/ci-cd.yml) và [write-env.cjs](deploy/write-env.cjs). Firebase Admin dùng credential qua `GOOGLE_APPLICATION_CREDENTIALS` hoặc ADC. `PUBLIC_URL` tạo URL ảnh và `UPLOAD_DIRECTORY` chỉ nơi lưu file.
- CI dùng Node.js 22, `npm ci`, `npm run check`, `npm run build`. Release trên `master` được tải qua SSH vào `/var/www/chat-be/releases`. [activate.sh](deploy/activate.sh) kiểm tra cấu hình, đổi symlink `current`, khởi động PM2 `chat-be`, kiểm tra `/docs/swagger.json` qua loopback và rollback khi lỗi. Upload production mặc định nằm tại `/var/www/chat-be/shared/uploads`. Nginx proxy tới cổng backend. [Cấu hình Nginx và CI/CD](README.md#cicd-cho-backend)

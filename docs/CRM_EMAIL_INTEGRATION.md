# Tích hợp email CRM

Luồng dùng `email_outbox`, `email_delivery_attempts`, `EmailOutboxService` và transport SMTP hiện có của User. Migration V013 thêm hai cờ consent vào `notification_preferences`, bảng phiếu xác nhận `crm_email_checks` và tham chiếu phiếu trên mục outbox. Phiếu giữ actor, loại thư, tiêu đề, nội dung được duyệt, UUID ứng viên/đủ nhận và thời điểm duyệt/xếp hàng. Một phiếu trở thành một job, mỗi mục outbox gửi cho một người.

## Điều kiện và quyền

- Loại `CUSTOMER_CARE` dùng `customerCareEnabled`. Loại `SERVICE_NOTICE` dùng `serviceNoticeEnabled`. Mỗi loại mặc định tắt. Tài khoản phải là `USER ACTIVE` và có thời điểm xác minh email. Tài khoản cũ vẫn đăng nhập như trước và có thể xác minh tự nguyện khi dịch vụ gửi được mở.
- User lưu hai lựa chọn bằng JWT qua `GET/PATCH /api/v1/me/email-preferences`. Email bảo mật, xác minh và nhắc chuyến đi giữ chính sách hiện có.
- Các API nội bộ email yêu cầu `X-TripMind-CRM-Key` trùng `CRM_EMAIL_SERVICE_KEY` phía User. Với check/enqueue, Admin Backend gửi thêm `X-TripMind-CRM-Actor` từ username đã xác thực, có thể URL-encode. Service key chỉ cấu hình ở backend. `CRM_EMAIL_SEND_ENABLED` mặc định `false`.

## Luồng xác nhận

1. Admin lấy `GET /internal/v1/crm/email/capabilities`. `history` khả dụng khi V013 có mặt. `send` cho phép kiểm tra và xếp hàng khi V013 có mặt và cờ CRM bật. `send` thể hiện khả năng xếp hàng, trạng thái SMTP theo health riêng.
2. `POST /internal/v1/crm/email/check` nhận 1–20 UUID duy nhất và draft. Client Admin hiện có gửi `subject` và `body`, với mặc định `CUSTOMER_CARE`. Client sau có thể gửi `category` tường minh hoặc `templateId` trong `customer-care`, `support-reply`, `maintenance`. Mẫu chuẩn dùng nội dung server và tên hiện tại của từng người nhận. Khi gửi theo mẫu, bỏ `subject` và `body`. Phiếu hết hạn sau 10 phút và gắn với actor. Nếu tất cả bị loại, `checkId=null`.
3. `POST /internal/v1/crm/email/{id}/enqueue` kiểm tra lại toàn bộ tập người nhận. Nếu phiếu hết hạn hoặc điều kiện đổi, trả 409. Gửi lại cùng phiếu đã xếp hàng trả job cũ. Khóa giao dịch và unique index bảo vệ trước gọi đồng thời. Giới hạn 120 người/giờ trên toàn dịch vụ cùng giới hạn 12 check và 12 enqueue/phút cho mỗi actor, 30/phút cho mỗi địa chỉ IP theo từng route.
4. Worker lấy job qua `FOR UPDATE SKIP LOCKED`, kiểm tra lại email xác minh, tài khoản và consent ngay trước gửi. SMTP 4xx hoặc lỗi kết nối trước gửi có backoff và tối đa 5 lần. Từ chối dứt khoát ghi lỗi. Kết quả mơ hồ hoặc lease CRM hết hạn ghi `UNKNOWN` để tránh tự gửi trùng. Mỗi lần thử có outcome và mã lỗi chuẩn hóa trong bảng attempts.
5. `GET /internal/v1/crm/email/history` trả lịch sử từng người nhận đã xếp hàng. Lịch sử không trả địa chỉ email, thân thư hoặc lỗi provider gốc.

| Outbox | API Admin | Diễn giải |
| --- | --- | --- |
| `PENDING` | `PENDING` | Đang chờ hoặc chờ lần thử kế tiếp |
| `PROCESSING` | `PROCESSING` | Worker đã nhận lease |
| `SENT` | `ACCEPTED_BY_SMTP` | SMTP chấp nhận thư. Chưa có xác nhận vào hộp thư hoặc đã đọc |
| `FAILED` | `FAILED` | Từ chối dứt khoát hoặc đã hết lượt thử |
| `CANCELLED`, `EXPIRED` | `SKIPPED` | Điều kiện không còn phù hợp hoặc hết hạn |
| `UNKNOWN` | `UNKNOWN` | Cần đối soát thông tin trước khi cân nhắc gửi lại |

## Môi trường

Trong môi trường thử vào hàng đợi, có thể bật cờ CRM trên PostgreSQL cô lập và để trống toàn bộ thiết lập SMTP. Kiểm thử worker dùng transport test trong bộ kiểm thử. Để tắt gửi, giữ `CRM_EMAIL_SEND_ENABLED=false`, `EMAIL_NOTIFICATIONS_ENABLED=false` và không cung cấp credentials SMTP cho tiến trình. Chỉ thử SMTP thật sau khi chủ dự án xác nhận riêng. [API và ví dụ](USER_ADMIN_API_CONTRACT.md) · [Bàn giao Admin](USER_TO_ADMIN_HANDOFF.md)

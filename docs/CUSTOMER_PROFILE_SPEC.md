# Hồ sơ khách hàng TripMind

Web và Mobile dùng chung trang Hồ sơ, Chỉnh sửa hồ sơ và Cài đặt tài khoản của Expo. Hồ sơ và sở thích dùng API có JWT User hiện có. Thống kê cá nhân dùng `GET /api/v1/trips/statistics`.

| Dữ liệu | Nguồn | Cách xử lý |
| --- | --- | --- |
| UUID, email, role, trạng thái, ngày đăng ký | `accounts.id`, `email`, `role`, `status`, `created_at` | `GET /api/v1/me` trả `id`, `email`, `role`, `status`, `joinedAt`. UUID của JWT xác định chủ hồ sơ. |
| Xác minh email | `accounts.email_verified_at`, `email_verification_required` | `emailVerified`, `emailVerifiedAt`, `emailVerificationRequired`. Tài khoản cũ giữ điều kiện đăng nhập sẵn có. Có thể yêu cầu xác minh tự nguyện khi hệ thống email xác minh được bật. |
| Tên hiển thị, ảnh, giới thiệu, thời điểm sửa | `user_profiles.display_name`, `avatar_url`, `bio`, `updated_at` | Tên tối đa 100 ký tự, giới thiệu 500 ký tự, ảnh qua URL HTTPS tối đa 2.048 ký tự, `profileUpdatedAt` là timestamp. |
| Điện thoại, nơi sinh sống, ngôn ngữ | `user_profiles.phone_number`, `residence`, `preferred_language` từ V012 | Tùy chọn, đọc/ghi qua `GET/PATCH /api/v1/me` với `phoneNumber`, `residence`, `preferredLanguage`. `residence` là quốc gia hoặc khu vực tự khai tối đa 120 ký tự. Ngôn ngữ là `vi`, `en` hoặc `null`. |
| Sở thích | `user_interests` nối `travel_interests` | `PUT /api/v1/me/interests` lưu tối đa 12 ID. Thông tin chọn xuất hiện lại sau đăng nhập. |
| Tùy chọn thư chuyến đi | `notification_preferences` từ V005.3 | `GET/PUT/PATCH /api/v1/me/notification-preferences`. |
| Tùy chọn email CRM | Hai cột CRM trên cùng `notification_preferences` từ V013 | `GET/PATCH /api/v1/me/email-preferences`, mặc định tắt riêng từng loại. |

## Số điện thoại

- Có thể nhập `0912 345 678` hoặc `+84 912 345 678`. Cả hai lưu thành `+84912345678`. Dạng nội địa Việt Nam hỗ trợ số đầu 0 dài 10–11 chữ số. Số quốc tế dùng dấu `+`, tổng 8–15 chữ số từ mã nước. App và backend dùng cùng quy tắc chuẩn hóa cú pháp. Đây là kiểm tra định dạng, số vẫn do người dùng tự khai.
- `PATCH` bỏ qua trường vắng mặt. `null` hoặc chuỗi trắng của điện thoại xóa giá trị. Lỗi định dạng trả HTTP 400 `INVALID_PHONE_NUMBER`. Mỗi người có thể dùng số chung trong gia đình, nên schema cho phép trùng. Điện thoại không tham gia đăng nhập hoặc khôi phục mật khẩu.
- Môi trường V011 trả `extendedProfileAvailable=false` và 503 `PROFILE_SCHEMA_PENDING` nếu gửi trường mở rộng. Hồ sơ cơ bản và đăng nhập vẫn dùng được. V012 không điền sẵn các trường mới cho tài khoản cũ.
- Admin thường chỉ nhận bốn số cuối dưới dạng che. Số đầy đủ và email dùng scope liên hệ riêng, với actor đã được xác thực ở Admin Backend.

Ngày sinh, giới tính, giấy tờ, địa chỉ chính xác và dữ liệu thanh toán nằm ngoài phạm vi hồ sơ. `lastActiveAt` chưa có dữ liệu đo phù hợp. [Hợp đồng API](USER_ADMIN_API_CONTRACT.md)

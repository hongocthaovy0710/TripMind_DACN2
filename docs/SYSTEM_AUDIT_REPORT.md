# Báo cáo kiểm tra hệ thống TripMind

Cập nhật: 13/12/2026 · Phạm vi: ứng dụng người dùng TripMind-DEV (Expo Web, Spring Boot, Supabase). Không gồm admin.

## Tóm tắt

Các luồng backend đã được chạy thực tế với tài khoản audit riêng: đăng ký/đăng nhập, phiên và JWT, hồ sơ, CRUD chuyến đi, itinerary, địa điểm đã lưu, archive/restore và planner quốc tế. Geoapify autocomplete/details và Gemini generation cũng đã trả kết quả live. Một lỗi quyền runtime trong API tạo vùng đã được sửa trong source mà không nới quyền cơ sở dữ liệu.

## Kết quả chính

| Hạng mục | Kết quả |
|---|---|
| Backend test suite | `mvn test`: 23 passed, 0 failures/errors, 27 skipped (50 total). |
| Runtime | Backend `/actuator/health` HTTP 200; frontend `/` và `/status` HTTP 200. PostgreSQL 17.12 đang kết nối; Flyway tắt lúc app chạy. |
| Tài khoản | Register, duplicate, sai/đúng mật khẩu, profile, interests, session, refresh rotation và logout đạt kết quả mong đợi. |
| Chuyến đi | Tạo/đọc/sửa/lưu, idempotency, version conflict, activity, companion, saved place, map và archive/restore đã kiểm tra. |
| Tìm kiếm và AI | Geoapify live autocomplete/details; Tokyo/Paris candidates; Gemini sinh đề xuất; itinerary Tokyo lưu và đọc lại. |
| Email | Reset nâng lên HTML + plain text; thông báo sau đổi/reset password và gửi itinerary chủ động qua SMTP port. Không gửi email thật; xác minh/reminders cần migration. |
| Frontend build | Typecheck và Web export vừa chạy thành công; dev server trả HTTP 200. Audit trước đó 0 vulnerabilities, nhưng lần refresh mới lỗi kết nối npm registry. |
| Migration | Theo xác nhận người dùng, schema ở 005.2. Không chạy lại migration; 006–010 không được áp dụng trong đợt này. |

## Lỗi đã sửa

`ExternalPlaceController` trước đó dùng `ON CONFLICT DO UPDATE` để kích hoạt lại bản ghi vùng, nhưng runtime role chỉ có SELECT/INSERT và sequence grants, không có UPDATE. Bản sửa dùng `DO NOTHING RETURNING id`, sau đó đọc id/trạng thái nếu đã tồn tại và trả 409 nếu inactive. Hai vùng test được tạo và gọi lặp thành công; không thay đổi grant hoặc Flyway history.

## Phần còn thiếu hoặc giới hạn

- 27 test tích hợp skip: cần PostgreSQL local/isolated hoặc bật test Supabase có chủ đích.
- SMTP chưa được xác minh; API forgot-password trả 202 cả địa chỉ biết/không biết nhưng chưa xác nhận email thực sự gửi tới inbox.
- Chưa kiểm tra bằng browser thật do browser automation host không ổn định; HTTP dev server và production export không thay cho kiểm tra giao diện/console.
- Các module weather, hotel, restaurant, favorites, history, expenses, packing, reviews còn placeholder hoặc thiếu backend tương ứng. Không nên trình bày chúng như tính năng đã hoàn tất.
- Geoapify routing/map tiles chưa được xác minh live.
- Các tài khoản/trip audit và vùng Tokyo/Paris được giữ lại, không dọn xóa dữ liệu.

## Khởi động local

Chạy `./start-dev.ps1` từ PowerShell tại thư mục gốc. Script kiểm tra các biến bắt buộc trong `backend/.env` mà không in giá trị, dùng lại tiến trình đang chạy hoặc khởi động backend/frontend và chờ HTTP health. Script không chạy Flyway/migration. Log được ghi trong `%TEMP%\TripMind-DEV-logs`.

Chi tiết request và module: [API_INVENTORY.md](API_INVENTORY.md). Kết quả từng bước: [TEST_REPORT.md](TEST_REPORT.md).

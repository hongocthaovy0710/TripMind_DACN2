# Nhật ký kiểm thử và khắc phục

## 13/12/2026 · Email notification foundation

- Tách `EmailProvider` port khỏi `EmailService` và triển khai SMTP adapter multipart HTML + plain text.
- Thêm template UTF-8 an toàn với HTML escaping cho reset password, password changed và trip confirmation.
- Gửi security notice sau DB commit; lỗi gửi best-effort không làm đổi kết quả đổi mật khẩu.
- Thêm endpoint xác nhận chuyến đi theo thao tác user, ownership check và rate limit; nút gửi ở trang chi tiết.
- Thêm unit tests escape/template, queue failure behavior và security guard.
- Không gửi email live, không chạy/sửa migration. Xác minh tài khoản, outbox, preferences và reminder phụ thuộc migration V005.3 đề xuất; xem `EMAIL_NOTIFICATION_ANALYSIS.md`.
- `mvn test`: 23 passed, 0 failures/errors, 27 skipped (50 total). Frontend typecheck/Web export pass.

## 13/12/2026 · Giai đoạn kiểm thử live

- Sửa `/api/v1/places/destination`: bỏ nhánh SQL `ON CONFLICT DO UPDATE` vốn đòi quyền UPDATE mà runtime role không có. Chuyển sang insert-if-absent, đọc bản ghi hiện có, từ chối vùng inactive bằng 409. Không cấp thêm quyền DB.
- Chạy live auth/session và trip CRUD bằng tài khoản audit riêng; xác minh optimistic concurrency, idempotency, profile, activities, companions, saved places, map và archive/restore.
- Geoapify autocomplete/details trả thành công; destination Tokyo/Paris tạo idempotent và AI planner trả ứng viên.
- Gemini generation thành công cho Tokyo và Paris; lưu rồi đọc lại itinerary Tokyo từ Supabase.
- Thêm `start-dev.ps1`: kiểm tra cấu hình bắt buộc nhưng không in secret, tái sử dụng backend/frontend đang healthy hoặc khởi động và đợi HTTP; tuyệt đối không chạy migration.
- Cập nhật báo cáo kiểm thử và API inventory theo trạng thái thực tế, ghi rõ phần chưa triển khai/chưa xác minh.

## Dependency và kiểm tra trước đó

- Cập nhật Expo dependency lock; ghim `minimatch` 11.0.12 và `css-what` 8.1.0 qua overrides, giữ phiên bản `css-select` tương thích `react-native-svg`.
- Lượt `npm audit` trước đó báo 0 vulnerabilities; lượt chạy sau trong môi trường hiện tại không tới được npm registry nên không refresh được kết quả.
- Backend Maven suite lúc đó: 17 passed, 0 failures/errors, 27 skipped (44 total). Các test tích hợp cần DB biệt lập không chạy trên Supabase dùng chung.
- Frontend typecheck và Expo Web export thành công; server dev trả HTTP 200.
- Migration 005.2 được người dùng xác nhận đã áp dụng/validate. Không chạy migration trong đợt này; 006–010 vẫn chưa áp dụng.

## Dữ liệu và giới hạn

- Dữ liệu audit `.invalid`, trip test và vùng dùng chung Tokyo/Paris được giữ lại; không xóa dữ liệu.
- SMTP gửi thư, Geoapify routing/map tile, browser visual/console và các test cần PostgreSQL cô lập chưa được xác nhận.
- Weather, hotel, restaurant, favorites, history, expenses, packing và review chưa hoàn chỉnh trong ứng dụng; chi tiết trong `API_INVENTORY.md`.

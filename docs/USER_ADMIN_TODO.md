# Theo dõi tích hợp TripMind User và Admin

## P0 · Hồ sơ, dữ liệu và quyền

- [x] Đối chiếu USAGE/SELECT của nhóm Admin và khóa chung `accounts.id` theo migrations và mã gọi Admin.
- [x] Đối chiếu hai nhánh Git và các file User có thay đổi local trước khi triển khai.
- [x] Kiểm thử migration mới trên PostgreSQL cô lập từ V011, gồm quyền runtime, rollback V013 và Flyway validate.
- [x] Chuẩn hóa liên hệ tùy chọn theo E.164 và dùng lại trường nơi cư trú/ngôn ngữ V012. Hiển thị ngày tham gia và cập nhật hồ sơ trong Web/Mobile.
- [x] Cung cấp chi tiết khách hàng và chuyến đi chỉ đọc với DTO giới hạn.

## P1 · Email CRM và thống kê

- [x] Nối bốn route nội bộ CRM với outbox hiện có, consent mặc định tắt, idempotency, hạn mức và lịch sử.
- [x] Cung cấp dashboard có bộ lọc thời gian và số liệu tính ở database.
- [x] Kiểm thử cách ly JWT, role, scope, quyền đọc liên hệ, opt-in, số liệu chuyến và retry với dữ liệu fixture.
- [x] Kiểm thử HTTP giữa hai backend cho danh bạ, capability, chọn người nhận, enqueue lặp và lịch sử khi SMTP tắt.

## P2 · Giám sát và bàn giao

- [x] Cung cấp health nội bộ phân biệt cấu hình, trạng thái worker và kết quả kiểm tra thực tế.
- [x] Bàn giao API, DTO, thứ tự triển khai, các việc Admin cần nối và prompt sử dụng được ngay.
- [x] Chạy Maven test, TypeScript, Expo dependency check offline và export Web/Android/iOS. Ghi kết quả trong báo cáo tích hợp.
- [ ] Chủ dự án duyệt V012 cùng V013 trước khi triển khai Supabase. SMTP thật cần xác nhận riêng.
- [ ] Codex Admin nối UI/proxy mới theo quyền, và thử trực tiếp trên Web cùng thiết bị Android/iOS khi có thiết bị test.

[Báo cáo tích hợp](USER_ADMIN_INTEGRATION_REPORT.md) · [Bàn giao Admin](USER_TO_ADMIN_HANDOFF.md)

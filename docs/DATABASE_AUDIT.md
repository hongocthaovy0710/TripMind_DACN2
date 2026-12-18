# Kiểm tra database TripMind-DEV

## 17/12/2026 · Diễn tập V012 và V013

- Supabase TripMind-DEV vẫn là PostgreSQL 17.12 ở V011. Kiểm tra chỉ đọc ghi nhận 14 migration thành công. Phiên backend cuối dùng `supabase-runtime`. SQL chỉ đọc xác nhận `current_user` và `session_user` là `tripmind_user_runtime`, có `visited_at` của V011 và chưa có đối tượng V012/V013. Các thao tác tạo fixture, khôi phục backup, chạy Flyway và thử ghi đều ở PostgreSQL loopback.
- Dùng `pg_restore --list` và `pg_restore --single-transaction --exit-on-error` từ `.tmp/tripmind-db-tools`, với archive `TripMind-DEV-tripmind-pre-V011.dump` đã có. Khôi phục archive V005.2 vào database mới, chạy theo nhóm lên V011 rồi chạy chung V012/V013 với `flyway.group=true`. Flyway `migrate` và `validate` đều thành công với 16 migration versioned, 0 lỗi.
- Dấu vân tay SHA-256 của dữ liệu nghiệp vụ V011 khớp trước và sau V012/V013 trong 5 bảng. Có 10 account, 10 profile, 11 chuyến, 77 hoạt động và 2 địa điểm lưu. So sánh account bỏ hash mật khẩu, so sánh profile bỏ ba cột mới. Mười hồ sơ cũ bắt đầu với ba cột tùy chọn `NULL`. Consent CRM mặc định tắt, kiểm tra có 0 dòng tự động bật. Danh mục có 15 sở thích hoạt động và 7 nhóm chi tiêu sau V012.
- `tripmind_user_runtime` local kế thừa nhóm User. Chi tiêu/hành lý có RLS dựa trên chủ chuyến còn hiệu lực trong giao dịch. Kiểm thử API với hai tài khoản xác nhận người ngoài nhận `404`. Runtime User không có quyền đọc view Admin.
- Login nhóm Admin local đọc được 10 dòng `admin_customer_journey_summary`. Quyền đọc `phone_number`, bảng chuyến, chi tiêu, hành lý, bảng phiếu CRM và outbox gốc, quyền cập nhật view và EXECUTE hàm tổng yêu thích đều bị từ chối theo kiểm tra privilege. Luồng liên hệ qua API CRM dùng key riêng và actor đã xác thực.
- V012 phụ thuộc bảng hồ sơ, sở thích, hành lý và chi tiêu hiện có. ALTER của hồ sơ là thêm cột nullable. V013 phụ thuộc preferences/outbox từ V005.3 và dữ liệu yêu thích/đánh giá qua V011. Thay constraint và tạo index trên outbox cần thời gian khóa khi triển khai. Xác nhận backup mới nhất và chọn cửa sổ phù hợp trước khi chạy trên Supabase.

Khả năng phục hồi đã được chứng minh với archive đã có. Bản backup sát thời điểm triển khai V012/V013 còn cần tạo và xác minh sau khi chủ project duyệt. [SQL V012](../backend/src/main/resources/db/migration/V012__private_profile_and_trip_tools.sql) · [SQL V013](../backend/src/main/resources/db/migration/V013__crm_email_and_reporting.sql) · [Kết quả QA](TEST_REPORT.md)

## 17/12/2026 · Xác nhận sau triển khai V011

- Supabase PostgreSQL 17.12 báo **V011, 14 migration Success và 0 migration lỗi** qua truy vấn chỉ đọc. Giữ Flyway tắt trong backend. Lượt QA không chạy migration, reset, repair hay thay đổi role/grant trên Supabase.
- `current_user` và `session_user` đều là `tripmind_user_runtime`. Role này không thể `SET ROLE tripmind_migrator`. Health backend `UP` bằng profile `supabase-runtime`.
- Runtime có quyền đọc, chèn theo cột và xóa Yêu thích. RLS hoạt động và phiên SQL không gắn phạm vi tài khoản đọc được 0 dòng. Runtime có quyền cập nhật `itinerary_activities.status`, đọc `visited_at` và lưu các cột tùy chọn email. API xác nhận cả bốn luồng hoạt động qua dữ liệu thật.
- Đối chiếu theo khóa chính và SHA‑256 trên các cột cũ với archive trước V011. Kết quả **505/505 dòng cũ khớp, 0 dòng thiếu, 0 dòng đổi nội dung** trong 27 bảng nghiệp vụ. Sau QA có thêm 27 dòng ở các bảng đã có từ trước, gồm tài khoản/phiên thử, bản ghi vùng và dữ liệu của chuyến thử. Hai chuyến QA đã được xóa mềm qua API, các dòng cũ giữ nguyên.
- Các tài khoản QA dùng `example.invalid`. Kiểm tra sau luồng chính cho thấy hai chuyến QA đã xóa mềm, 0 chuyến QA còn hiển thị, 0 mục Yêu thích trùng, 0 email QA trong outbox và 0 email gửi. Lượt kiểm tra Web 390 px dùng thêm một tài khoản thử cùng loại và không bật SMTP.
- `tripmind_user_runtime` không có quyền `INSERT` trên `trip_expenses`, `trip_packing_items`, `reviews`. Việc mở các chức năng này cho User cần API và giao diện thực, thiết kế quyền theo chủ chuyến/tài khoản và kiểm thử cách ly. Các yêu cầu chính ở V011 không cần thêm SQL hoặc migration. SQL cho các module còn thiếu cần được trình duyệt riêng trước khi chạy trên Supabase.

Backup V005.2 trước triển khai và bằng chứng restore/rollback nằm trong [báo cáo kiểm tra V011](MIGRATION_V011_PREFLIGHT.md). Chi tiết kiểm thử giao diện và dịch vụ nằm trong [báo cáo test](TEST_REPORT.md).

## Lịch sử kiểm tra trước V011

Ngày cập nhật: 13/12/2026

## Đã kiểm tra trong lượt này

- Backend runtime kết nối được PostgreSQL 17.12 qua connection pool.
- Các API GET catalog trả dữ liệu thật: featured 6, seasonal tháng 12 là 3, suggested 6.
- Khi Spring Boot khởi động, cấu hình Flyway tự động đang tắt; ứng dụng không tự chạy migration.
- Không chạy câu lệnh ghi, migration, reset, repair, seed hoặc thay đổi quyền.

## Migration

Người dùng báo Flyway `info`, `validate`, `migrate` đều thành công; phiên bản mới nhất là 005.2 và migration 006–010 vẫn ở trạng thái Above Target. Đây là kết quả do người dùng xác nhận; trong lượt kiểm tra này agent không gọi Flyway và không truy vấn `flyway_schema_history`.

## Quyền runtime

Các API catalog chứng minh runtime user có thể đọc dữ liệu cần để phục vụ các endpoint được gọi. Quyền INSERT trên `countries`, `regions` và sequence chưa được kiểm tra trực tiếp. Không kiểm tra bằng cách chèn thử vì đó là database dùng chung. Migration thành công không tự nó chứng minh rằng chính runtime role có mọi quyền cần thiết.

## Phạm vi an toàn đã giữ

- Không chạy migration 006–010.
- Không reset, xóa hoặc sửa dữ liệu.
- Không thay đổi database password, role, grant hoặc `flyway_schema_history`.
- Không chạy test ghi DB dùng chung.

## Cần làm nếu cần xác minh sâu hơn

1. Dùng truy vấn read-only `has_table_privilege` / `has_sequence_privilege` với chính role runtime để xác nhận INSERT/SELECT/USAGE mà không ghi dữ liệu.
2. Chạy integration suite trên PostgreSQL biệt lập hoặc project test riêng.
3. Kiểm tra và diễn tập backup/restore theo Dashboard/plan hiện tại trước khi có thay đổi schema lớn.

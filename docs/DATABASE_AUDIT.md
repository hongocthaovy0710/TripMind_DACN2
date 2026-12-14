# Kiểm tra database TripMind-DEV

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

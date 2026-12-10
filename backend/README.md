# Backend User

Spring Boot REST API phục vụ TripMind trên Web, Android và iOS, dùng JDK 21, Maven Wrapper và package gốc `com.travelplanner.user`.

Sao chép `.env.example` ở thư mục này thành `.env` nếu chưa có. Điền thông tin Session Pooler từ Supabase vào ba biến `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`. Chạy từ thư mục `backend` để Spring Boot nạp tệp.

```powershell
.\mvnw.cmd spring-boot:run
```

Kiểm tra PostgreSQL qua `GET http://localhost:8080/actuator/health`. Tham khảo [README gốc](../README.md) để chạy test kết nối opt-in và cấu hình CORS cho Expo Web.

## Database Phase 02

Backend mặc định tắt Flyway runtime và giữ `ddl-auto=none`. Sau khi migration đã được xác nhận thành công, chạy bằng login runtime với profile kiểm tra schema:

```powershell
.\mvnw.cmd '-Dspring-boot.run.profiles=schema-validate' spring-boot:run
```

Các Entity/Repository nền tảng nằm trong `entity` và `repository`. `AuthService` ghi tài khoản và hồ sơ trong cùng giao dịch. `AccountRepository.insertUser` nhận email đã chuẩn hóa và password hash. Giá trị trả về `0` nghĩa là email đã tồn tại. [Kiểm thử local và quy trình triển khai](../docs/database/migration-strategy.md)

## Authentication Phase 03

- Sau khi PostgreSQL có schema `tripmind` đến V004 hoặc mới hơn, cấu hình `JWT_SECRET` là Base64 của ít nhất 32 byte ngẫu nhiên. Có thể thêm khóa vào file `.env` bằng trình quản lý bí mật của IDE. Health hoạt động khi chưa cấp khóa, còn API phát token trả 503. Mặc định access token 900 giây, refresh 604800 giây và reset 900 giây.
- Web local dùng cùng hostname cho frontend và backend, ví dụ `http://localhost:8081` → `http://localhost:8080`. `CORS_ALLOWED_ORIGINS` chứa đúng Web origin. Với HTTPS production, đặt `JWT_COOKIE_SECURE=true`, dùng origin HTTPS và ưu tiên frontend/backend cùng site. Nếu buộc khác site, `JWT_COOKIE_SAME_SITE=None` yêu cầu HTTPS và còn phụ thuộc chính sách cookie của trình duyệt.
- Đặt `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `EMAIL_FROM` và `APP_WEB_URL` để gửi email reset qua SMTP STARTTLS. Dùng mật khẩu SMTP của nhà cung cấp, kể cả khi nhà cung cấp cấp thông tin SMTP qua API key. Không đưa các biến này xuống Expo. Nếu SMTP chưa bật, yêu cầu reset vẫn trả 202 với nội dung đồng nhất và không gửi email.
- Rate limit hiện dùng bộ nhớ theo IP kết nối và định danh đăng nhập trong mỗi tiến trình. Khi chạy sau proxy, cấu hình hạ tầng để xác định IP qua proxy tin cậy. Với nhiều instance, cần bộ giới hạn dùng chung.
- Chạy `AuthenticationIntegrationTest` và `LocalPostgresMigrationTest` với biến `TRIPMIND_PG_IT_*` trên PostgreSQL 17 biệt lập. Suite Auth dùng Mock SMTP và dữ liệu giả trên database tạm. [API Contract](../docs/api-documentation.md) · [Cấu hình PostgreSQL test](../docs/database/migration-strategy.md)

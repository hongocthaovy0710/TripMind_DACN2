# TripMind · Hướng dẫn khôi phục cơ sở dữ liệu

Bộ nộp mô phỏng schema `tripmind` đã kiểm tra trên Supabase PostgreSQL 17.12 ở Flyway `005.2`. Dữ liệu trong bộ nộp được tạo trên PostgreSQL cục bộ từ migration nguồn và fixture hư cấu. Các schema do Supabase quản lý như `auth`, `storage` và `vault` nằm ngoài phạm vi database ứng dụng. [Trạng thái migration](migrations/STATUS.md) · [Từ điển dữ liệu](database_dictionary.md) · [Sơ đồ quan hệ](ERD.md) · [Kết quả kiểm thử](VERIFICATION.md)

| Tệp | Cách sử dụng |
| --- | --- |
| `TripMind_Full.sql` | Khôi phục toàn bộ schema và dữ liệu demo bằng `psql`. |
| `TripMind_Schema.sql` | Khôi phục cấu trúc, view, khóa, index, sequence và quyền của các group ứng dụng. |
| `TripMind_Data.sql` | Nạp dữ liệu và trạng thái sequence sau khi đã chạy tệp schema. |
| `TripMind_Backup.dump` | Khôi phục bộ demo tương đương bằng `pg_restore`. |
| `prepare_roles.sql` | Tạo hai group role cần cho các lệnh cấp quyền trong bộ nộp. |
| `csv/` | Dữ liệu minh họa UTF-8 dùng để xem. Tệp tài khoản chỉ có cột phục vụ minh họa và đã lược cột xác thực. |
| `migrations/` | 13 tệp nguồn Flyway và bảng đối chiếu trạng thái. |

## 1. Chuẩn bị PostgreSQL trên Windows

1. Tải trình cài PostgreSQL **17 x64** từ trang PostgreSQL. Chọn **PostgreSQL Server** và **Command Line Tools**. `pgAdmin` là tùy chọn. [Tải PostgreSQL cho Windows](https://www.postgresql.org/download/windows/) · [Hướng dẫn cài của EDB](https://www.enterprisedb.com/docs/supported-open-source/postgresql/installing/windows)
2. Chọn cổng cho PostgreSQL cục bộ, ví dụ `5432`. Nếu cổng đã có dịch vụ đang chạy, chọn cổng khác và thay cổng trong các lệnh bên dưới. Đặt mật khẩu quản trị trực tiếp trong trình cài.
3. Mở PowerShell, chuyển đến thư mục vừa giải nén bộ nộp và kiểm tra công cụ. Thay đường dẫn nếu đã chọn thư mục cài khác.

```powershell
$pgBin = 'C:\Program Files\PostgreSQL\17\bin'
& "$pgBin\psql.exe" --version
& "$pgBin\pg_dump.exe" --version
& "$pgBin\pg_restore.exe" --version
```

## 2. Khôi phục trên PostgreSQL cục bộ

Dùng một database trống riêng. Các lệnh bên dưới yêu cầu `createdb` và một tài khoản quản trị có quyền tạo hai group role. `-W` yêu cầu nhập mật khẩu ngay trong Terminal.

```powershell
$pgConn = @('-h', '127.0.0.1', '-p', '5432', '-U', 'postgres', '-W')
& "$pgBin\createdb.exe" @pgConn tripmind_do_an
if ($LASTEXITCODE -ne 0) { throw 'Cần một database trống mới.' }
& "$pgBin\psql.exe" @pgConn -X -d tripmind_do_an -v ON_ERROR_STOP=1 -1 -f .\prepare_roles.sql
if ($LASTEXITCODE -ne 0) { throw 'Không tạo được các group role.' }
```

Chọn **một** trong ba phương án dưới đây cho database vừa tạo. Các phương án còn lại cũng yêu cầu một database trống riêng.

**Tệp SQL đầy đủ**

```powershell
& "$pgBin\psql.exe" @pgConn -X -d tripmind_do_an -v ON_ERROR_STOP=1 -1 -f .\TripMind_Full.sql
```

**Tệp schema và tệp dữ liệu**

```powershell
& "$pgBin\psql.exe" @pgConn -X -d tripmind_do_an -v ON_ERROR_STOP=1 -1 -f .\TripMind_Schema.sql
if ($LASTEXITCODE -ne 0) { throw 'Khôi phục schema thất bại.' }
& "$pgBin\psql.exe" @pgConn -X -d tripmind_do_an -v ON_ERROR_STOP=1 -1 -f .\TripMind_Data.sql
```

**Tệp backup**

```powershell
& "$pgBin\pg_restore.exe" @pgConn -d tripmind_do_an --no-owner --single-transaction --exit-on-error .\TripMind_Backup.dump
```

Kiểm tra sau restore:

```powershell
& "$pgBin\psql.exe" @pgConn -X -d tripmind_do_an -c "SELECT count(*) FROM pg_tables WHERE schemaname='tripmind'; SELECT version, success FROM tripmind.flyway_schema_history ORDER BY installed_rank;"
```

Kết quả mong đợi là **28 bảng** và **7 migration thành công**, phiên bản cuối là `005.2`.

## 3. Khôi phục vào Supabase project mới

1. Tạo project riêng để chấm thử. Trong **Connect**, chọn kết nối **Direct** nếu mạng hỗ trợ, hoặc **Session pooler** cổng `5432` nếu cần IPv4. Lấy host, database và username đúng như Dashboard hiển thị. [Kết nối PostgreSQL trên Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
2. Kết nối với login PostgreSQL quản trị của project mới. Dùng `-W` để nhập mật khẩu trực tiếp. Nếu project đã có schema `tripmind`, chọn project trống khác để phục hồi.

```powershell
$supabaseConn = @('-h', '<HOST>', '-p', '5432', '-U', '<USERNAME_TU_CONNECT>', '-W')
$previousSslMode = $env:PGSSLMODE
try {
    $env:PGSSLMODE = 'require'
    & "$pgBin\psql.exe" @supabaseConn -X -d postgres -v ON_ERROR_STOP=1 -c "SELECT to_regnamespace('tripmind');"
    if ($LASTEXITCODE -ne 0) { throw 'Kiểm tra kết nối thất bại.' }
} finally {
    $env:PGSSLMODE = $previousSslMode
}
```

3. Khi truy vấn trên trả về NULL, chạy lệnh dưới đây. Hai group role phải được tạo trước khi restore vì bản sao có các quyền theo bảng, cột, view và sequence.

```powershell
$previousSslMode = $env:PGSSLMODE
try {
    $env:PGSSLMODE = 'require'
    & "$pgBin\psql.exe" @supabaseConn -X -d postgres -v ON_ERROR_STOP=1 -1 -f .\prepare_roles.sql
    if ($LASTEXITCODE -ne 0) { throw 'Chuẩn bị quyền thất bại.' }
    & "$pgBin\pg_restore.exe" @supabaseConn -d postgres --no-owner --single-transaction --exit-on-error .\TripMind_Backup.dump
    if ($LASTEXITCODE -ne 0) { throw 'Khôi phục thất bại.' }
} finally {
    $env:PGSSLMODE = $previousSslMode
}
```

Supabase chỉ cần các thành phần PostgreSQL chuẩn cho schema này. `pg_catalog.gen_random_uuid()` có sẵn trong PostgreSQL 17. Để giữ phạm vi truy cập như dự án, chỉ cho backend kết nối PostgreSQL và để `tripmind` ngoài danh sách schema công khai của Data API. Trên nguồn, schema thuộc `tripmind_migrator`. Trên đích, đối tượng do login chạy restore sở hữu.

## 4. Kết nối backend với database đã khôi phục

Trong `psql` đang kết nối bằng tài khoản quản trị **của database đích**, tạo login runtime riêng và đặt mật khẩu tại dấu nhắc ẩn của `psql`:

```sql
CREATE ROLE tripmind_user_runtime LOGIN INHERIT;
GRANT tripmind_user_api TO tripmind_user_runtime;
\password tripmind_user_runtime
```

Tạo cấu hình runtime riêng cho bản backend dùng để chấm. Từ thư mục `backend`, dùng `.env.example` làm mẫu cho `.env` và tạo `.env.runtime` với các biến sau. Thay thông tin trong dấu `<...>` bằng thông tin của database đã restore. Với Supabase, dùng host và username trong **Connect** của login runtime, thêm `?sslmode=require` vào JDBC URL nếu dùng kết nối Session Pooler.

```dotenv
TRIPMIND_RUNTIME_DB_URL=jdbc:postgresql://127.0.0.1:5432/tripmind_do_an
TRIPMIND_RUNTIME_DB_USERNAME=tripmind_user_runtime
TRIPMIND_RUNTIME_DB_PASSWORD=<mat_khau_runtime_moi>
EMAIL_NOTIFICATIONS_ENABLED=false
```

Đặt `EMAIL_NOTIFICATIONS_ENABLED=false` trong cấu hình local, do bộ nộp ở `005.2`. Nếu kiểm tra đăng nhập, đặt `JWT_SECRET` local là chuỗi Base64 của ít nhất 32 byte ngẫu nhiên. Tài khoản hư cấu có trạng thái `CLOSED` và giá trị đánh dấu thay cho password hash. Đăng ký một tài khoản thử mới qua giao diện để kiểm tra luồng đăng nhập.

```powershell
.\mvnw.cmd "-Dspring-boot.run.profiles=supabase-runtime" spring-boot:run
```

Kiểm tra `http://localhost:8080/actuator/health`. Với frontend, chạy `npm.cmd ci` trong `frontend-user` nếu cần, đặt `EXPO_PUBLIC_API_URL=http://localhost:8080` trong `.env.local` rồi chạy `npm.cmd run web -- --localhost --port 8081`. Mở `http://localhost:8081`.

## 5. Dữ liệu và migration

- Dữ liệu tham chiếu lấy từ migration `V004`; địa điểm, tài khoản và chuyến đi trong bộ nộp được tạo riêng. Tên miền `example.invalid` dùng làm địa chỉ và URL minh họa.
- `auth_sessions`, `password_reset_tokens` và `admin_audit_logs` có cấu trúc và không chứa bản ghi. CSV cũng lược những bảng này và bảng vận hành Flyway.
- Các bản ghi Flyway được tạo bởi Flyway khi dựng database demo. Chúng giữ nguyên phiên bản, tên script và checksum nguồn; người chạy và thời gian là thông tin từ lần dựng local.
- Bộ SQL và backup đã ở mốc `005.2`. Thư mục migration dùng để kiểm tra lịch sử hoặc dựng lại trên database thử nghiệm riêng. Các script từ `V005.3` và `V006` đến `V010` được để nguyên để tham khảo.

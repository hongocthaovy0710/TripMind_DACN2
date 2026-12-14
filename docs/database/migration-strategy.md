# Chiến lược migration

## Phiên bản và phạm vi

SQL Phase 02 nằm trong [db/migration](../../backend/src/main/resources/db/migration/). Flyway 10.20.1 sở hữu lịch sử trong `tripmind.flyway_schema_history`. [Schema draft](schema-draft.sql) và [Validation Report](validation-report.md) là tài liệu thiết kế Phase 01. Dùng các migration versioned để triển khai.

| Mốc | Nội dung | Số bảng tích lũy |
| --- | --- | ---: |
| V001 | Tài khoản, hồ sơ, phiên, reset token, sở thích, audit và view tài khoản Admin | 7 |
| V002 | Quốc gia, vùng, phân loại và địa điểm | 13 |
| V003 | Chuyến đi, điểm đến, sở thích, ngày và lịch thủ công | 18 |
| V004 | Dữ liệu tham chiếu cơ sở gồm Việt Nam, loại địa điểm và sở thích | 18 |
| V005 | Mẫu lịch trình và khám phá theo mùa | 24 |
| V005.1 | Quản lý chuyến đi, người đồng hành và địa điểm riêng tư | 27 |
| V005.2 | Quyền tạo vùng tham chiếu cho điểm đến quốc tế | 27 |
| V005.3 | Xác minh email, tùy chọn thông báo, outbox và delivery attempts | 31 |
| V006–V007 | Lưu trữ AI và liên kết dịch vụ | 34 |
| V008–V009 | Checklist, chi phí và seed danh mục tương ứng | 40 |
| V010 | Yêu thích, đánh giá, lịch sử và hai view điểm đánh giá | 44 |

- V003 bảo đảm các FK tương lai tới mẫu và job AI giữ NULL cho tới khi V005 và V006 tạo bảng đích rồi gắn FK. Các bảng mở rộng và tùy chọn `trip_members`, `trip_bookings`, `review_reports` chưa có migration.
- V001 cấp quyền nền tảng Auth cho `tripmind_user_api`, và quyền đọc view tài khoản cho `tripmind_admin_api`. Các module sau cấp quyền đọc danh mục/view. Quyền ghi của các module còn lại, hàm quản trị trạng thái, JWT, audit nghiệp vụ và quyền cấp bản ghi vẫn theo các PR của tính năng tương ứng.
- Hai backend chạy bằng login runtime riêng. Flyway tắt trong runtime, SQL init là `never`. Chạy migration bằng Maven với login owner riêng và target đã duyệt. `baselineOnMigrate=false`, `cleanDisabled=true`. Với schema có đối tượng sẵn, dừng để thống nhất kế hoạch chuyển đổi dữ liệu.

## Kiểm thử trên PostgreSQL 17 cục bộ

Chạy `LocalPostgresMigrationTest` khi có PostgreSQL 17 biệt lập cài đặt trên máy. Suite chỉ kết nối `127.0.0.1` và database `tripmind_phase02_test`. Từ tài khoản quản trị của cụm local, tạo hai group role `NOLOGIN` là `tripmind_user_api` và `tripmind_admin_api`. Tạo ba login có password riêng cho cụm test:

| Login | Quyền |
| --- | --- |
| `tripmind_test_migrator` | Chủ database test và schema do Flyway tạo |
| `tripmind_test_user` | Thành viên kế thừa của `tripmind_user_api` |
| `tripmind_test_admin` | Thành viên kế thừa của `tripmind_admin_api` |

Tạo database trống `tripmind_phase02_test` với owner `tripmind_test_migrator`. Trong terminal test, đặt `TRIPMIND_PG_IT_PORT` thành cổng local và cấp `TRIPMIND_PG_IT_MIGRATOR_PASSWORD`, `TRIPMIND_PG_IT_USER_PASSWORD`, `TRIPMIND_PG_IT_ADMIN_PASSWORD` bằng biến môi trường của tiến trình. Chạy từ `backend`:

```powershell
.\mvnw.cmd '-Dtest=LocalPostgresMigrationTest' test
```

Suite chạy Flyway bằng login migrator, Hibernate `validate` bằng login User và kiểm tra repository cùng quyền User/Admin. Test ghi fixture trong transaction được rollback. Từ terminal thường, `mvnw.cmd clean package` chạy bộ test mặc định. Các test cần PostgreSQL là opt-in.

## Chuẩn bị áp dụng lên Supabase TripMind-DEV

Chỉ thực hiện sau khi hai thành viên chốt Database Contract, owner `TripMind_DACN2` và target. Xác minh migration đã qua test, kiểm tra đúng project/target và hiện trạng schema đích, có bản sao lưu phù hợp với kế hoạch phục hồi, rồi lấy xác nhận thực thi của người dùng.

1. Trên đúng project, kiểm tra bằng truy vấn chỉ đọc. Rà các bảng/view trùng tên ở `public` và `tripmind`, các quyền mặc định, ownership và lịch sử migration nếu có. Nếu có dữ liệu hoặc bảng đã tồn tại cần giữ, rà kế hoạch baseline/chuyển dữ liệu với Admin trước.
2. Khi đã được phép chuẩn bị môi trường, DBA tạo hai group role nói trên, login runtime riêng và login migration có quyền sở hữu schema `tripmind`. Nếu migrator không có quyền tạo schema, DBA tạo schema trống và gán owner cho migrator trước. Kiểm tra role runtime không được kế thừa quyền owner, cũng không có quyền bảng rộng hơn grant theo cột. Giữ schema ngoài danh sách Supabase Data API.
3. Dùng kết nối PostgreSQL trực tiếp hoặc **Session Pooler cổng 5432** với TLS, đúng login migrator. Username Session Pooler chứa tên DB role và project ref theo Dashboard. Cấp credential bằng biến môi trường của terminal, hoặc CI secret. [Hướng dẫn kết nối Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)

```sql
SELECT current_database(), current_user, version();

SELECT nspname, pg_get_userbyid(nspowner) AS owner, nspacl
FROM pg_namespace
WHERE nspname IN ('tripmind', 'public');

SELECT table_schema, table_name, table_type
FROM information_schema.tables
WHERE table_schema IN ('tripmind', 'public')
ORDER BY table_schema, table_name;

SELECT pg_get_userbyid(defaclrole) AS owner, defaclnamespace, defaclobjtype, defaclacl
FROM pg_default_acl
WHERE defaclnamespace = 0 OR defaclnamespace = to_regnamespace('tripmind');
```

Các lệnh sau chạy từ `backend`, sau khi qua các điều kiện trên. Target `004` áp dụng 18 bảng nền. Thay target chỉ khi cả nhóm duyệt mốc tiếp theo. URL nhập vào không chứa mật khẩu.

```powershell
$env:FLYWAY_URL = Read-Host 'JDBC URL của TripMind-DEV'
$env:FLYWAY_USER = Read-Host 'Username của migration role'
$env:FLYWAY_PASSWORD = [System.Net.NetworkCredential]::new(
    '', (Read-Host 'Mật khẩu migration role' -AsSecureString)
).Password

try {
    .\mvnw.cmd '-Dflyway.target=004' flyway:info
    if ($LASTEXITCODE -ne 0) { throw 'Flyway info thất bại' }

    # Đọc kết quả info và chỉ chạy hai lệnh tiếp sau xác nhận thực thi.
    if ((Read-Host 'Nhập đúng TripMind-DEV V004 để áp dụng') -cne 'TripMind-DEV V004') {
        throw 'Chưa xác nhận mục tiêu'
    }
    .\mvnw.cmd '-Dflyway.target=004' '-Dflyway.group=true' flyway:migrate
    if ($LASTEXITCODE -ne 0) { throw 'Flyway migrate thất bại' }
    .\mvnw.cmd '-Dflyway.target=004' flyway:validate
    if ($LASTEXITCODE -ne 0) { throw 'Flyway validate thất bại' }
} finally {
    Remove-Item Env:FLYWAY_URL, Env:FLYWAY_USER, Env:FLYWAY_PASSWORD
}
```

`flyway.group=true` gộp V001–V004 trong một transaction. Đã diễn tập V004 lỗi trên PostgreSQL biệt lập, kiểm tra bảng nghiệp vụ rollback và chạy lại thành công.

Sau khi thành công, mở **Supabase Table Editor**, chọn schema `tripmind`, kiểm tra các bảng theo target và `flyway_schema_history`. Ở V004 sẽ có 18 bảng nghiệp vụ, bảng lịch sử Flyway và view `admin_user_directory`. User Backend dùng profile `supabase-runtime` để nạp `TRIPMIND_RUNTIME_DB_URL`, `TRIPMIND_RUNTIME_DB_USERNAME` và `TRIPMIND_RUNTIME_DB_PASSWORD` từ `backend/.env.runtime` và bật Hibernate `validate`. Giữ thông tin quản trị ở file riêng, rồi kiểm tra Health với login runtime. Cấu hình Admin tương ứng theo mốc đã triển khai. [Hợp đồng Admin](admin-data-contract.md)

Khi phát hành tiếp, bổ sung migration mới và chạy qua môi trường thử nghiệm trước. Backup và quyền phục hồi cần phù hợp với chiến lược của project. Khi có lỗi, đối chiếu lịch sử/schema, ưu tiên migration sửa tiến và chỉ dùng `repair` sau khi cả nhóm duyệt trạng thái. [Flyway Maven Goal](https://documentation.red-gate.com/flyway/reference/usage/maven-goal)

**Phase 05.1.** Sau khi Migration Owner được phép triển khai, dùng quy trình trên với target `005` ở cả `info`, `migrate` và `validate`. V005 thêm 6 bảng, nâng lên 24 bảng nghiệp vụ và bổ sung FK cho `trips.source_template_id`. Sau xác nhận cho nội dung, chạy [file nạp danh mục](../../backend/src/main/resources/db/seed/phase05_vietnam_catalog.sql) bằng Migration Owner. File chứa 12 địa danh, 8 lịch trình và gợi ý cho cả 12 tháng. Một giao dịch nạp dữ liệu chỉ tạo các slug chưa có và chỉ gắn ảnh, mùa, thẻ, ngày/hoạt động và vị trí nổi bật vào các mục vừa tạo. Các mục đã tồn tại do Admin tiếp tục quản lý.

Kiểm tra điểm khôi phục trước V005 trong Dashboard Supabase. Nếu cần bản sao riêng, dùng `pg_dump --format=custom --schema=tripmind` và lưu ngoài Git. Chuẩn bị các role tương ứng trên PostgreSQL biệt lập rồi kiểm chứng bằng `pg_restore --single-transaction` vào database trống. Sau triển khai, đối chiếu Flyway History, quyền đọc và kết quả API. Nếu migration lỗi, dừng ở Flyway History để xác định trạng thái. Nếu V005 đã thành công nhưng seed lỗi, kiểm tra giao dịch seed và xử lý nguyên nhân trước khi nạp lại. [Sao lưu Supabase](https://supabase.com/docs/guides/platform/backups) · [Khôi phục PostgreSQL](https://www.postgresql.org/docs/17/app-pgrestore.html)

**Phase 07.** Từ V005 dùng target `005.1` trong `info`, `migrate` và `validate` theo quy trình trên. Bắt đầu sau khi có điểm khôi phục của trạng thái V005 hiện tại, đã diễn tập khôi phục trên PostgreSQL biệt lập và có xác nhận triển khai. V005.1 bổ sung 3 bảng riêng tư và quyền thực thi cho User API. DDL `trip_saved_places` được chuyển từ V007 dự thảo vào V005.1. V006 vẫn dành cho lưu trữ AI. Sau khi áp dụng, kiểm tra 27 bảng nghiệp vụ, Flyway History thành công và Admin không có quyền truy cập các bảng chuyến riêng tư.

**Phase 05.2 · Quyền điểm đến quốc tế.** Migration `V005.2__global_planner_destinations.sql` chỉ cấp quyền `SELECT, INSERT` trên `countries`, `regions` và sequence `regions_id_seq` cho role `tripmind_user_api`; không tạo bảng hoặc nạp seed. Target dưới đây cố ý giới hạn ở `005.2`, không chạy V006–V010. Tài khoản trong `backend/.env` là tài khoản chạy ứng dụng; không dùng nếu Flyway đã báo thiếu quyền ghi lịch sử hoặc không có quyền cấp grant. Cần Migration Owner có quyền áp dụng grant và ghi `tripmind.flyway_schema_history`.

1. Trong Supabase Dashboard, mở đúng project **TripMind-DEV** → **Connect** → chọn Session Pooler (IPv4) hoặc Direct connection phù hợp với mạng. Đối chiếu project ref với URL API của project. Dashboard trước đó hiển thị branch `main (PRODUCTION)`; xác nhận branch đó thực sự là DB mục tiêu và có điểm khôi phục trước khi ghi.
2. Lấy đúng username từ phần Connection details trong **Connect**. Với shared Session Pooler, username của custom role có dạng `<role>.<project-ref>` (ví dụ cấu trúc `tripmind_migrator.<project-ref>`); với Direct connection, dùng chính tên role. Không tự đoán host hoặc bỏ project ref. `FATAL: password authentication failed` thường là username/password không khớp; `rolcanlogin=true` chỉ xác nhận role có thuộc tính LOGIN, không xác nhận mật khẩu đã đặt/đúng.
3. Mở PowerShell tại thư mục backend. Nhập connection URL không kèm mật khẩu, username lấy từ **Connect** và mật khẩu khi được hỏi. Lệnh chuyển mật khẩu SecureString sang biến môi trường tiến trình trong thời gian chạy, không ghi mật khẩu vào file/repository/chat:

```powershell
Set-Location 'D:\TripMind_DACN2\backend'
$env:FLYWAY_URL = Read-Host 'JDBC URL của TripMind-DEV, không kèm mật khẩu'
$env:FLYWAY_USER = Read-Host 'Username của Migration Owner'
$securePassword = Read-Host 'Mật khẩu Migration Owner' -AsSecureString
$env:FLYWAY_PASSWORD = [System.Net.NetworkCredential]::new('', $securePassword).Password
```

4. Chạy bước chỉ đọc trước:

```powershell
.\mvnw.cmd '-Dflyway.target=005.2' flyway:info
```

   Chỉ tiếp tục nếu thông tin kết nối đúng project/database TripMind-DEV, current version là `005.1`, migration `005.2` là Pending, và điểm khôi phục đã được xác nhận. Nếu hiện project khác, version khác, hoặc `005.2` đã Success/Failed, dừng lại; không chạy `repair`.

5. Khi các điều kiện trên đúng và Migration Owner đã xác nhận, áp dụng đúng target:

```powershell
.\mvnw.cmd '-Dflyway.target=005.2' flyway:migrate
if ($LASTEXITCODE -ne 0) { throw 'Migration thất bại; dừng và kiểm tra Flyway history, không tự chạy repair.' }
.\mvnw.cmd '-Dflyway.target=005.2' flyway:validate
if ($LASTEXITCODE -ne 0) { throw 'Flyway validate thất bại; dừng để Migration Owner kiểm tra.' }
.\mvnw.cmd '-Dflyway.target=005.2' flyway:info
```

6. Xác nhận `005.2` hiển thị Success và `validate` thành công. Có thể dọn biến môi trường sau đó:

```powershell
Remove-Item Env:FLYWAY_URL, Env:FLYWAY_USER, Env:FLYWAY_PASSWORD
Remove-Variable securePassword -ErrorAction SilentlyContinue
```

Nếu Flyway báo `permission denied` trên `flyway_schema_history`, `countries` hoặc `regions`, tài khoản đó không phải Migration Owner phù hợp; dừng và nhờ owner chạy các bước trên bằng role đúng. Không cấp quyền cho `PUBLIC`, không sửa thủ công Flyway history và không chạy target lớn hơn `005.2` trong thao tác này.

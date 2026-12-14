# Email Notification & Customer Care TripMind

Cập nhật 13/12/2026. Mục tiêu là database Supabase **TripMind-DEV**, hiện schema đã được xác nhận ở `005.2`. Migration `V005.3` và source đã được chuẩn bị; không có migration nào được chạy trên Supabase.

## Trạng thái triển khai

- `EmailProvider` giữ ranh giới transport; `SmtpEmailProvider` là adapter Spring Mail, cấu hình Gmail SMTP qua STARTTLS.
- HTML và text tiếng Việt cho xác minh email, chào mừng, đặt lại/thay đổi mật khẩu, xác nhận/chỉnh sửa/hủy chuyến đi, nhắc trước chuyến đi, ngày khởi hành, cảm ơn và lời mời góp ý.
- Khi `EMAIL_NOTIFICATIONS_ENABLED=true`, đăng ký mới tạo tài khoản cần xác minh và xếp email trong cùng giao dịch. Token chỉ được tạo sau khi worker nhận job; database/log không lưu token gốc. Token xác minh 32 byte ngẫu nhiên, chỉ lưu SHA-256 digest, một lần dùng, hạn 24 giờ.
- Quên mật khẩu chuyển sang outbox bền vững khi cờ này bật; lúc tắt giữ executor cũ. Response quên mật khẩu vẫn chung `202` để không tiết lộ tài khoản. Thay đổi/đặt lại mật khẩu thu hồi các session và enqueue thông báo bảo mật.
- `POST /api/v1/trips/{id}/email-confirmation` kiểm tra chủ sở hữu, giới hạn tần suất và thêm job bền vững. Cập nhật/hủy chuyến đi chỉ gửi khi người dùng bật cập nhật hành trình.
- Cài đặt có thể xem/sửa ở `GET/PUT /api/v1/me/notification-preferences`. Nhắc chuyến đi và mời đánh giá mặc định tắt; email xác minh/bảo mật không phụ thuộc các lựa chọn này.
- Worker claim bằng `FOR UPDATE SKIP LOCKED`, lease, tối đa 5 lần thử, backoff giới hạn và lưu mã lỗi đã làm sạch. Thời gian SMTP có timeout 5 giây. Reminder dùng múi giờ IANA ngày đầu chuyến đi; scheduler gửi 09:00 địa phương, quá hạn trên 2 giờ thì hết hạn. Job chuyến đã hủy/xóa bị hủy; khi ngày đi đổi, job cũ được hủy và lịch mới được tạo.
- Email SMTP tắt hoặc cờ chưa bật trong cấu hình mặc định. Không có email thật nào được gửi trong kiểm thử.

## Tương thích tài khoản và dữ liệu cũ

Migration không cập nhật bất kỳ dòng hiện hữu nào. `email_verification_required` mặc định `false`; `email_verified_at` giữ `NULL`. Tài khoản cũ tiếp tục đăng nhập và không bị đánh dấu là đã xác minh. Khi email notification được bật sau migration, chỉ tài khoản đăng ký mới được đặt `email_verification_required=true`; login của nhóm này yêu cầu `email_verified_at` khác NULL. Không có email gửi hàng loạt.

Các tài khoản cũ giữ nguyên ý nghĩa: chưa được xác minh bằng hệ thống token mới, nhưng được miễn yêu cầu xác minh để tránh khóa ngoài dự kiến. Nếu sau này muốn bắt tài khoản cũ xác minh, cần quyết định chính sách riêng và thông báo người dùng trước.

## Migration V005.3

File đầy đủ: [`V005.3__email_notifications.sql`](../backend/src/main/resources/db/migration/V005.3__email_notifications.sql).

### Đối tượng được tạo hoặc sửa

- `ALTER TABLE accounts`: thêm `email_verified_at timestamptz NULL` và `email_verification_required boolean NOT NULL DEFAULT false`.
- Bảng mới `email_verification_tokens`: FK account cascade, hash token `bytea` đúng 32 byte, created/expiry/used; unique hash và index account/expiry.
- Bảng mới `notification_preferences`: một dòng/account; bốn tùy chọn lịch trình, nhắc đi, thời tiết, mời đánh giá mặc định `false`.
- Bảng mới `email_outbox`: account/trip, event, unique dedupe key, payload JSON object, lịch gửi/hạn, số lần thử, lease, status, sent/cancelled và mã lỗi.
- Bảng mới `email_delivery_attempts`: lịch sử attempt, trạng thái và mã lỗi; không lưu nội dung email.
- Index gồm expiry token, outbox due/lease/account history/trip schedule và lịch sử attempts.
- `CHECK` kiểm tra event/status, kích thước hash, payload, attempts, expiry và tính nhất quán lease/sent/cancelled.

### Grants

Migration trước hết `REVOKE ALL` trên bốn bảng mới khỏi `PUBLIC`, `tripmind_user_api` và `tripmind_admin_api`, rồi chỉ cấp cho group role runtime `tripmind_user_api`: INSERT `accounts.email_verification_required`, UPDATE `accounts.email_verified_at`; SELECT/INSERT và UPDATE `used_at` trên verification tokens; SELECT, INSERT các cột opt-in, UPDATE các cột preference; SELECT, INSERT trường job, UPDATE trường vận hành worker trên outbox; SELECT/INSERT và UPDATE trường kết quả trên attempts. Không cấp DELETE cho runtime; cleanup theo FK/cascade chỉ phát sinh khi xóa account/trip bằng quyền sở hữu phù hợp.

Migration không đổi thuộc tính role, không cấp cho `tripmind_migrator` bất kỳ SUPERUSER/CREATEDB/CREATEROLE nào, không dùng migration login trong backend. Các grant chỉ có hiệu lực nếu role runtime đang được quản trị cấp quyền schema và backend tiếp tục kết nối bằng `tripmind_user_api`.

### Thao tác dữ liệu, ảnh hưởng và khôi phục

- DML trực tiếp: **không có**. Không có INSERT, UPDATE hoặc DELETE dữ liệu hiện tại.
- Không đổi status account, password hash, JWT/session, reset token hoặc dữ liệu chuyến đi.
- Thêm hai cột nullable/default trên `accounts`, tạo 4 bảng, index, constraint và grants; không xóa object cũ.
- Migration 006–010 không nằm trong phạm vi: target `005.3` giữ chúng ở trạng thái `Above Target`. V010 có tính năng đánh giá trong source SQL, nhưng chưa áp dụng và không có API đánh giá hiện hành. Email mời góp ý hiện mở trang chi tiết chuyến đi; luồng gửi/ghi nhận review hoàn chỉnh cần V010 và API review sau này. Weather alerts có preference nhưng chưa có nguồn dự báo, nên chưa enqueue alert giả.
- Migration là DDL PostgreSQL transactional qua Flyway. Nếu thực thi thất bại giữa transaction, kiểm tra `info`/`validate` và schema trước khi chạy lại; không sửa `flyway_schema_history` thủ công. Sau khi đã migrate thành công, phục hồi cần Migration Owner: backup trước đó hoặc migration tiến để gỡ feature. Không chạy `clean`/reset trên Supabase.
- Migration cần quyền sở hữu schema phù hợp để tạo bảng, alter `accounts`, grants và ghi Flyway history. Đợt kiểm tra chỉ đọc ngày 13/12/2026 xác nhận schema/history owner hiện là `tripmind_migrator`; kiểm tra quyền mới của V005.3 vẫn chỉ có thể làm sau khi migration được áp dụng.

### Bản sao lưu trước khi áp dụng

Supabase Dashboard trước đây hiển thị `No backups`; trước khi thực thi cần tạo logical dump riêng và thử khôi phục trên PostgreSQL 17 local. Không commit file backup hoặc lưu trong thư mục dự án. Dùng host/username hiển thị ở **Connect → Session pooler** của đúng TripMind-DEV; nhập password khi `pg_dump` hỏi, không gắn vào lệnh:

```powershell
Get-Command pg_dump
$env:PGSSLMODE = 'require'
$backupDir = 'D:\TripMind-DEV-Backups'
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
$backupFile = Join-Path $backupDir ('tripmind-dev-before-0053-' + (Get-Date -Format 'yyyyMMdd-HHmmss') + '.dump')
pg_dump --format=custom --host='<Session Pooler host>' --port=5432 `
  --username='<Session Pooler username>' --dbname=postgres --file=$backupFile --verbose --password
Get-Item -LiteralPath $backupFile | Select-Object FullName,Length,LastWriteTime
Get-FileHash -Algorithm SHA256 -LiteralPath $backupFile
Remove-Item Env:PGSSLMODE
```

Đảm bảo kích thước lớn hơn 0 và giữ hash cùng file ở ổ đĩa riêng có quyền truy cập phù hợp. `pg_dump` sao lưu dữ liệu database, không sao lưu role/password của project; giữ role credentials riêng trong password manager. Sau đó phục hồi dump vào database local trống bằng `pg_restore --clean --if-exists --no-owner --dbname=<local-test-db> <file.dump>` (chỉ chạy lệnh này với database local biệt lập), kiểm tra tables và một số hàng. Không dùng lệnh restore vào Supabase làm rollback nhanh: nó có thể ghi đè thay đổi được tạo sau thời điểm backup. Nếu cần phục hồi production, dừng ghi ứng dụng và để Migration Owner chọn khôi phục/forward fix theo dữ liệu đã phát sinh.

## Gmail SMTP local

Google yêu cầu 2-Step Verification trước khi tạo App Password; App Password bị thu hồi khi đổi mật khẩu Google. SMTP dùng `smtp.gmail.com:587`, xác thực TLS/STARTTLS. [Google: App Passwords](https://support.google.com/accounts/answer/185833), [Google: SMTP client settings](https://support.google.com/mail/answer/7104828?hl=en), [Google: SMTP errors/TLS](https://support.google.com/mail/answer/3726730?hl=en).

1. Dùng một Gmail do nhóm sở hữu dành riêng cho đồ án, đăng nhập Google Account → **Security** → **2-Step Verification**, bật theo các bước Google.
2. Sau khi bật, tìm **App passwords** trong Security, đặt tên `TripMind local`, tạo và chỉ sao chép một lần. Nếu mục này không xuất hiện, tài khoản có thể thuộc Workspace/Advanced Protection hoặc chính sách bảo mật không cho App Password; không dùng mật khẩu Gmail chính.
3. Nếu chạy `mvn spring-boot:run` từ thư mục `backend`, điền `backend/.env` (được gitignore). Với profile `supabase-runtime`, điền thêm vào `backend/.env.runtime`; file đó đã được import theo profile. Không đặt SMTP secret ở `frontend-user`, không commit, không gửi qua chat.
4. Thêm các biến sau; nhập 16 ký tự App Password liền nhau, bỏ khoảng trắng mà Google hiển thị. `EMAIL_FROM` phải là Gmail dùng xác thực SMTP. Bật notifications chỉ sau khi migration 005.3 được người dùng duyệt và áp dụng:

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=<địa chỉ Gmail đầy đủ>
SMTP_PASSWORD=<Gmail App Password>
EMAIL_FROM=<cùng địa chỉ Gmail>
EMAIL_FROM_NAME=TripMind
EMAIL_NOTIFICATIONS_ENABLED=false
EMAIL_WORKER_DELAY=5000
EMAIL_SCHEDULE_DELAY=60000
APP_WEB_URL=http://localhost:8081
```

5. Kiểm tra đường mạng trước, không gửi mail: `Test-NetConnection smtp.gmail.com -Port 587`. `TcpTestSucceeded=True` chỉ xác nhận cổng tới được, chưa xác nhận tài khoản SMTP.
6. Không có route SMTP-test công khai. Khi migration đã được áp dụng, SMTP được cấu hình, và người dùng xác nhận inbox nhận thử, có thể gửi đúng một thư qua chức năng xác minh tài khoản test hoặc nút xác nhận chuyến đi. Sau khi nhận, kiểm tra From `TripMind`, nội dung, link localhost và mục spam. Không dùng inbox người khác khi chưa được phép.
7. Nếu lỗi 535, tạo App Password mới và kiểm tra username là Gmail đầy đủ. Nếu đổi mật khẩu Google, tạo lại App Password. Lỗi STARTTLS/530 thường là cổng/TLS; adapter luôn yêu cầu STARTTLS và xác minh chứng thư.

Worker là at-least-once ở ranh giới SMTP: nếu SMTP đã nhận thư nhưng kết nối đứt trước ACK, hệ thống không thể biết chắc thư đã tới và lần retry có thể gửi trùng. Dedupe ngăn enqueue trùng trong ứng dụng nhưng SMTP không cung cấp idempotency key. Worker lease giúp phục hồi job sau restart; scheduler không gửi backlog đã quá hạn.

## Kiểm thử và báo cáo số lượng

- Chạy `mvn clean test` yêu cầu dependency Maven Central. Không bật `TRIPMIND_RUN_DB_TEST` hoặc `TRIPMIND_PG_IT_PORT`; do đó không test ghi trên Supabase hoặc DB dùng chung.
- Frontend kiểm tra bằng `npm run typecheck` và `npm run build` (Web export).
- Giải thích số test cũ: báo cáo “44” là tổng test case được phát hiện, không phải 44 test đã chạy thành công; 27 bị skip thì chỉ còn 17 test thực sự chạy/pass. Báo cáo “23 passed” tương ứng bộ 50 case, 27 skip, tức 23 chạy/pass. Không có test bị xóa; 6 case thêm vào so với tổng 44.
- Kiểm thử DB thực sự cho V005.3 cần PostgreSQL 17 biệt lập. Sau khi source được duyệt: test migration, grants user/admin/migrator, token dùng một lần/hết hạn, outbox dedupe/retry/restart, lịch đổi ngày/múi giờ/hủy và SMTP mock. Sau đó mới thử một thư thật tới địa chỉ được cho phép.

## Kết quả kiểm tra SMTP và Supabase ngày 13/12/2026

- Backend hiện được chạy bằng profile `supabase-runtime`; `.env.runtime` dùng login `tripmind_user_runtime`, credential hiện diện và kết nối PostgreSQL 17 thành công. `start-dev.ps1` xác thực role, nạp cấu hình chung từ `.env`, cấu hình runtime/SMTP từ `.env.runtime`, chờ Backend health rồi mới xác nhận Frontend. Script không chạy migration.
- SMTP Gmail được cấu hình trong cả `.env` và `.env.runtime`; App Password trong runtime giữ nguyên như file gốc. `EMAIL_FROM` trùng `SMTP_USERNAME`, `EMAIL_NOTIFICATIONS_ENABLED=false`. Lần kiểm tra trước đã gửi đúng một thư thử nghiệm và Gmail trả `250`; lần này không gửi thư nào.
- Kết nối chỉ đọc xác nhận project ref đúng TripMind-DEV qua Session Pooler, PostgreSQL 17, current schema version `005.2`, V005.3 pending và bốn bảng V005.3 chưa tồn tại.
- `tripmind_migrator`: `LOGIN=true`, `SUPERUSER=false`, `CREATEDB=false`, `CREATEROLE=false`, `BYPASSRLS=false`; là owner của schema `tripmind` và `flyway_schema_history`. Hai group roles `tripmind_user_api` và `tripmind_admin_api` không có LOGIN hoặc đặc quyền elevated. Các login `tripmind_user_runtime` và `tripmind_admin_runtime` kế thừa đúng group tương ứng; cả hai có `LOGIN=true` và không có SUPERUSER/CREATEDB/CREATEROLE/BYPASSRLS.
- Grants hiện hành đã được kiểm tra bằng kết nối runtime: SELECT accounts/trips hoạt động; runtime có column INSERT trên `accounts.email` và `accounts.password_hash`, nhưng chưa có `email_verification_required` vì cột chỉ xuất hiện từ V005.3. Không thấy lỗi permission denied ở các API GET. Static audit tìm thấy INSERT của outbox ghi `available_at` nhưng grant thiếu cột này; migration nguồn đã được cập nhật để cấp INSERT trên `available_at`, và cấp INSERT cho ba cột đăng ký accounts mà code dùng sau migration. Database vẫn ở `005.2`; các grant chưa được áp dụng.
- API sau khi chạy runtime: health 200; featured 200/6 kết quả; seasonal tháng 12 200/3; suggested 200/6; autocomplete 200/5; home, places, filters, interests và templates đều 200. Login bằng email giả trả 401 `INVALID_CREDENTIALS`; register/login body rỗng trả validation 400; trips không xác thực trả 401. Không tạo tài khoản/chuyến đi. Backend hiện không có route Weather; không gọi AI planner để tránh sử dụng quota. `backend/.env` có Gemini và Geoapify, không có biến WEATHER.
- Khi migration notifications chưa bật, `EmailOutboxService` trước đây bị loại khỏi context trong khi các service khác yêu cầu bean đó. Đã sửa để outbox là no-op khi cờ false, trả mặc định cho preference GET và từ chối thao tác cần schema mới; Backend giờ khởi động được trước V005.3. Migration nguồn đã thêm quyền INSERT `available_at` như trên.
- Bộ Backend test: 50 tests, 23 passed, 0 failures/errors, 27 skipped do cần PostgreSQL biệt lập. `pg_dump` và `pg_restore` chưa cài hoặc không có trong PATH. Chưa tạo backup. Không sửa Supabase, không chạy migration, không gửi email trong đợt kiểm tra này.

## Flyway sau khi được phê duyệt

Không chạy lệnh migrate cho đến khi người dùng xác nhận. Trong lần kiểm tra hiện tại, session công cụ không có `FLYWAY_URL`, `FLYWAY_USER`, `FLYWAY_PASSWORD`, nên `info` và `validate` chưa được gọi. Mở PowerShell nơi bạn đã cấu hình ba biến đó (hoặc cấu hình lại kín), vào `D:\TripMind_DACN2\backend`, rồi chạy các lệnh chỉ đọc sau; không in password:

```powershell
./mvnw.cmd '-Dflyway.target=005.3' flyway:info
```

Xác nhận kết quả là đúng `TripMind-DEV`, current `005.2`, `V005.3` pending và V006–V010 `Above Target`. Sau khi người dùng cho phép thực thi, lệnh migrate có target chính xác:

```powershell
./mvnw.cmd '-Dflyway.target=005.3' flyway:migrate
./mvnw.cmd '-Dflyway.target=005.3' flyway:validate
./mvnw.cmd '-Dflyway.target=005.3' flyway:info
```

Nếu `info` không khớp điều kiện trên, dừng; không thử migrate. Kiểm tra sau migration phải cho current `005.3`, migration V005.3 success, V006–V010 Above Target. Không chỉnh history thủ công.

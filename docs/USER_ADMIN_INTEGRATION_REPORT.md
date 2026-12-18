# Báo cáo đối chiếu và tích hợp User–Admin

Đối chiếu `TripMind_DACN2 main@d461ee5` và `TripMind_Admin main@cd96f1e`. Cả hai checkout có công việc local. User có V011 và V012 dưới dạng file chưa được Git theo dõi tại mốc kiểm tra. V012 phía User đã định nghĩa hồ sơ mở rộng, view tổng hợp hành trình, RLS của chi tiêu và hành lý. Đợt tích hợp dùng lại các cấu trúc đó và thêm CRM ở V013. Bản bàn giao Admin được dùng để đối chiếu source gateway và màn hình.

Supabase TripMind-DEV chạy PostgreSQL 17.12. Truy vấn metadata chỉ đọc bằng `tripmind_user_runtime` xác nhận có cột ghé thăm của V011, chưa có view V012 hoặc bảng phiếu CRM V013, không có quyền CREATE và login Admin có quyền danh bạ nhưng không đọc trực tiếp accounts/trips. Runtime User không có quyền đọc Flyway history. Mốc 14 migration versioned thành công lấy từ báo cáo ngày 17/12/2026. [Báo cáo kiểm tra database của User](DATABASE_AUDIT.md)

## Ma trận chức năng

| Tên chức năng | Dữ liệu hiện có | Bảng/cột database | API User | API Admin | Admin quản lý được | Phần còn thiếu | Đề xuất triển khai | Ưu tiên |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Đăng ký, hồ sơ, sở thích | Đã hoạt động trên User | `accounts`, `user_profiles`, `user_interests`, `travel_interests` | `/api/v1/auth/*`, `GET/PATCH /me`, `PUT /me/interests` | `GET /api/v1/admin/customers`, `/{id}`, `/summary` | Tra cứu tên, UUID, trạng thái, ngày đăng ký qua view | Admin chưa nối chi tiết 360° | Giữ danh bạ hiện tại, nối CRM read cho chi tiết | P0 |
| Điện thoại, nơi cư trú, ngôn ngữ | Cần V012 trên Supabase, có UI/API User | `user_profiles.phone_number`, `residence`, `preferred_language` | `GET/PATCH /api/v1/me` | GET contact nội bộ đã có phía User | Chi tiết che số, quyền riêng mới xem đủ | Admin chưa có UI riêng xem liên hệ | Duyệt V012, dùng `CRM_CONTACT_SERVICE_KEY` theo quyền | P0 |
| Hành trình và thống kê | User có CRUD, xóa mềm, archive, nhật ký ghé và thống kê | `trips`, `trip_days`, `trip_destinations`, `itinerary_activities`, `trip_companions` | `/api/v1/trips`, `/statistics`, `/days/.../visit`, nội bộ CRM | Chưa có proxy chi tiết/chuyến đi trong Admin | API giới hạn có số chuyến, trạng thái, tiến độ, AI và ngân sách dự kiến | Admin thiếu UI và proxy | Nối chi tiết và phân trang trước khi mở bất kỳ quyền ghi nào | P0 |
| AI planner | Đã có API tạo/lưu, hoạt động nguồn AI trong chuyến | `itinerary_activities.source`, `ai_plan_requests/results` theo đặc tả | `/api/v1/ai-planner/*` | CRM chỉ đếm chuyến có hoạt động AI đã lưu | Tổng theo dữ liệu đã lưu | Số lần tạo AI chưa lưu thiếu nguồn bền vững được cấp quyền | Hiện số đã lưu; thống nhất đo lường riêng nếu cần | P1 |
| Yêu thích và lịch sử ghé | Đã có User Web/Mobile và API. V011 thêm nơi ngoài catalog và timestamp ghé | `favorite_places`, `itinerary_activities.status/visited_at`, `trip_external_places` | `/api/v1/me/favorites`, `GET /trips/statistics` | CRM customer/dashboard qua User | Tổng yêu thích, nơi được đánh dấu ghé, thống kê quốc gia/thành phố theo dữ liệu có | Tổng toàn hệ thống cần V013 | Giữ RLS, chỉ lấy số liệu tổng hợp ở dashboard | P1 |
| Ngân sách và chi tiêu | Ngân sách đã hoạt động. Checkout User có chi tiêu và hành lý qua V012 | `trips.budget_amount/currency_code`, `trip_expenses`, `trip_packing_items` | `/api/v1/trips/{id}/expenses`, `/packing` | CRM trả ngân sách dự kiến theo tiền tệ | Tổng ngân sách và chi phí dự kiến theo chuyến | Chi tiêu do User ghi là dữ liệu riêng | Giữ ghi/đọc chi tiết theo chủ chuyến, nhóm ngân sách theo tiền tệ | P1 |
| Đánh giá | Đã có schema V010, view thống kê đã duyệt, API công khai có projection catalog | `reviews`, `place_review_stats`, `template_review_stats` | Thống kê catalog và CRM read; chưa có CRUD review trong mốc triển khai này | Dashboard tổng hợp qua V013 | Tổng, điểm trung bình đã duyệt, số theo trạng thái, top điểm đến | Thiếu API viết đánh giá và kiểm duyệt, quyền riêng cho sửa trạng thái | Dùng aggregate hiện có. Duyệt phạm vi API review trước khi triển khai | P1 |
| Email nghiệp vụ | Đã có service, worker, scheduler và lịch sử attempts từ V005.3 | `accounts.email_verified_at`, `email_verification_tokens`, `notification_preferences`, `email_outbox`, `email_delivery_attempts` | Auth, lựa chọn thông báo, xác nhận chuyến | Chưa có quyền đọc raw outbox | Health tổng hợp qua User | SMTP thật cần xác nhận riêng | Dùng lại một worker và transport | P1 |
| Email CRM | Có API và UI Admin kiểm tra, xếp hàng, lịch sử. Bổ sung adapter User | V013 `crm_email_checks`, cột trên `notification_preferences` và `email_outbox` | Bốn route CRM và opt-in User mới | `/api/v1/admin/email/*` có sẵn | Chăm sóc/thông báo đối với người đủ điều kiện | Cần V013, key dịch vụ và chuyển loại thư từ UI Admin | Bật thử queue đã cô lập, kiểm tra category, history và retry trước SMTP thật | P1 |
| Dashboard | Admin có ba KPI tài khoản. User cung cấp API tổng hợp mới | Accounts, trips, place/region, visits, reviews, consent, outbox | `GET /internal/v1/crm/dashboard` | Admin chưa nối API này | Thống kê theo khoảng thời gian và snapshot consent | Chưa có số DAU, UI còn thiếu | Hiển thị trạng thái nguồn số liệu null, không dùng ACTIVE làm DAU | P1 |
| Giám sát | Đã có health cục bộ và contract CRM | Kết nối PostgreSQL, metadata outbox, quan sát worker | `GET /api/health`, `GET /internal/v1/crm/system/health` | Admin có health Admin và Supabase, cần nối health User | Có thể hiển thị configured/disabled/trạng thái quan sát | Chưa có telemetry Weather, maps và SMTP live | Hiện thời điểm kiểm tra, giữ health không gọi nhà cung cấp | P2 |
| Audit và quyền Admin | Có bảng `admin_audit_logs`; gửi CRM có actor, timestamp, outcome ở phiếu và outbox | `admin_audit_logs`. CRM ghi `crm_email_checks`, `email_outbox`, `email_delivery_attempts` | CRM audit gửi và log đọc liên hệ | Basic Admin riêng | Có thể đối soát job và người yêu cầu | Chưa có actor UUID Admin để liên kết bảng audit tổng quát | Chốt quản lý danh tính Admin trước khi mở audit thay đổi tài khoản | P2 |
| Quản lý tài khoản và dữ liệu nhạy cảm | Tài khoản có role và trạng thái. User JWT đã kiểm tra trạng thái và phiên còn sống | `accounts.status`, `auth_sessions` | API của chủ tài khoản | Không có route khóa/mở hay quyền trực tiếp | Tra cứu read-only | Khóa/mở cần API riêng, kiểm tra phiên hiện có và audit | Giữ ngoài phạm vi phát hành hiện tại. Không cấp đọc token, mật khẩu, chuyến riêng ngoài DTO hoặc vị trí GPS | P2 |

## Schema, khóa và quyền

| Migration | Mô hình được dùng trong tích hợp |
| --- | --- |
| V001 | Tài khoản UUID, hồ sơ 1–1, sở thích FK, phiên/credential riêng User, view `admin_user_directory`. |
| V002–V004 | Catalog quốc gia, vùng, danh mục và điểm đến. Chuyến, vai trò chủ chuyến, ngày, hoạt động và seed nền. |
| V005–V005.2 | Nội dung khám phá, mẫu, quan hệ chuyến cá nhân, nơi ngoài catalog và vùng planner toàn cầu. |
| V005.3 | Xác minh email, consent chuyến đi, hàng đợi và lần gửi. Unique dedupe và index xử lý đến hạn. |
| V006–V008 | Lưu AI, external listing và packing. CRM dựa vào hoạt động AI được lưu. |
| V009–V010 | Ngân sách/chi tiêu và đánh giá/yêu thích/ghé thăm. |
| V011 | Khóa yêu thích theo `(account_id,target_key)`, RLS sở hữu, trạng thái `DONE` và trigger `visited_at`. |
| V012 | Ba trường hồ sơ tùy chọn, view `admin_customer_journey_summary(account_id,created_trips,completed_trips)`, RLS riêng cho expenses/packing. |
| V013 | Consent từng loại, phiếu CRM gắn outbox, unique `(crm_check_id,account_id)`, trạng thái SMTP không rõ, hàm aggregate review và favorites giới hạn. |

`tripmind_user_runtime` kế thừa `tripmind_user_api`. Login Admin riêng kế thừa `tripmind_admin_api`, đọc danh bạ và view hành trình khi có V012. Role Admin không có SELECT trực tiếp trên `accounts`, `trips`, `email_outbox`. Raw expenses/packing/favorites dùng scope theo chủ tài khoản. Hai hàm aggregate mới dùng `SECURITY DEFINER` với search path cố định, tham chiếu đầy đủ schema và cấp EXECUTE riêng User runtime, không trả hàng chi tiết. Cả hai runtime đều tách credential migration.

## V012 và V013

V012 thuộc phần User đang làm và giữ nguyên. V013 phụ thuộc outbox/preferences V005.3, review/favorite V010–V011 và mốc V012 theo thứ tự Flyway. V013 mặc định tắt opt-in, không thay đổi hồ sơ cũ, không thêm số điện thoại lần hai và giữ nguyên các event transactional. Có chi phí khóa DDL khi thêm constraint và tạo index trên outbox. Chọn cửa sổ triển khai phù hợp sau khi chủ dự án duyệt, xác nhận backup, chạy `flyway:validate` trên đúng schema và chạy smoke test bằng runtime.

Kiểm thử cục bộ ghi nhận rollback giao dịch V013 về V012 khi một câu lệnh cố ý thất bại, sau đó migrate đến V013 và Flyway validate thành công. Có 16 migration versioned thành công. Fixture từ V011 xác nhận điện thoại nullable, consent CRM tắt và consent chuyến đi cũ còn nguyên.

## Kiểm thử

| Hạng mục | Kết quả |
| --- | --- |
| Backend User | PASS với PostgreSQL 17.12 cục bộ. Maven chạy 64 bài, 63 đạt, 0 lỗi và 1 bài Supabase opt-in bỏ qua. |
| Các luồng CRM mới | PASS cho đăng nhập lại và chuẩn hóa/xóa số điện thoại, cách ly khoá đọc và liên hệ, JWT User bị chặn khỏi CRM, opt-in riêng theo loại, idempotency, mất consent trước enqueue hoặc trước worker, SMTP 4xx giả lập rồi xử lý lại, phân trang và tiến độ 50%, favorites và dashboard theo ngày. |
| HTTP giữa hai backend | PASS trên PostgreSQL cô lập. Admin xác thực HTTP Basic, tra đúng khách hàng theo UUID, đọc capability, kiểm tra người nhận, xác nhận hai lần cho cùng một job và đọc lịch sử `PENDING`. SMTP tắt. Admin chạy từ classpath đã biên dịch vì cache offline thiếu thành phần đóng gói. |
| TypeScript | PASS `npm run typecheck`. |
| Expo dependency check | EXIT 0 trong chế độ offline. Expo dùng thông tin version cục bộ và báo dependencies up to date. |
| Web export | PASS `expo export --platform web` trên bản sao hoàn chỉnh của frontend và dependency cục bộ. |
| Android và iOS export | PASS, cả hai bundle Hermes được xuất bằng Expo offline. Đây là kiểm tra build. |
| Supabase thật | PASS cho truy vấn metadata bằng login runtime User. Flyway history live dùng kết quả audit ngày 17/12 vì runtime thiếu quyền đọc lịch sử migration. |
| Thiết bị Android/iOS, thao tác UI Admin mới, SMTP thật | Chưa thử trên thiết bị hoặc môi trường thật. Kiểm thử worker dùng transport giả lập. |

## Giới hạn nghiệp vụ

- Báo cáo loại chuyến xóa mềm. `COMPLETED` là trạng thái lưu. Chuyến hết ngày còn PLANNED giữ trạng thái gốc. Chuyến archive tính vào tổng lịch sử, hiển thị riêng và không tính vào đang diễn ra/sắp tới.
- Tiến độ dùng hoạt động có điểm đến, bỏ SKIPPED khỏi mẫu số. `DONE` là đã đánh dấu ghé. Dashboard theo thời gian cần timestamp `visited_at`. Các bản ghi cũ không có timestamp vẫn có thể góp vào thống kê lịch sử cá nhân theo trạng thái.
- Kế hoạch, yêu thích, booking và doanh thu là dữ liệu khác nhau. Không suy ra lượt ghé từ yêu thích, không suy ra giao dịch từ chuyến đã tạo, và không cộng tiền khác loại.
- Chưa lưu DAU hoặc lần hoạt động cuối. Review CRUD/kiểm duyệt và khóa tài khoản thuộc scope riêng. Giao diện Admin do Codex bên Admin tiếp tục.

[Bàn giao chính](USER_TO_ADMIN_HANDOFF.md) · [Chi tiết API](USER_ADMIN_API_CONTRACT.md) · [Theo dõi hạng mục](USER_ADMIN_TODO.md)

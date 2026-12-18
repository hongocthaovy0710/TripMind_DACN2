# Bàn giao từ TripMind User cho Codex Admin

Mốc mã nguồn là `TripMind_DACN2 main@d461ee5` cộng working tree và `TripMind_Admin main@cd96f1e`. Supabase TripMind-DEV ở mốc V011 theo báo cáo ngày 17/12/2026. Truy vấn runtime chỉ đọc xác nhận PostgreSQL 17.12 và dấu hiệu V011, chưa có V012/V013. V012 thêm hồ sơ và trip tools trong checkout User. V013 là migration CRM của đợt này. Cả hai đã thử local và cần chủ dự án xác nhận trước khi áp dụng lên Supabase.

## Admin dùng được gì

| Phạm vi | Trạng thái tích hợp |
| --- | --- |
| Danh bạ hiện tại | Dùng `tripmind.admin_user_directory(id, display_name, status, created_at)` và `accounts.id` làm UUID nối. `tripmind_admin_api` chỉ đọc projection. |
| Số chuyến | Sau V012, có thêm `tripmind.admin_customer_journey_summary(account_id, created_trips, completed_trips)`. Có thể nối trực tiếp view hoặc gọi API User đã tính đầy đủ. |
| Hồ sơ 360° và chuyến đi | User có endpoint chỉ đọc cho chi tiết, phân trang chuyến và contact scope riêng. Admin hiện chưa nối UI và proxy. |
| Email CRM | User có bốn route tương thích gateway Admin. Lịch sử cần V013 và email service key. Xếp hàng cần bật cờ trên môi trường đã kiểm thử. SMTP chạy ở User và giữ tắt trong lượt bàn giao. |
| Dashboard và trạng thái | User có API tổng hợp và health nội bộ. Admin cần nối các trang hiện tại vào read scope. |
| Lịch sử, bản đồ cá nhân, hành lý và chi tiêu | User API lấy chủ sở hữu từ JWT. Tọa độ, khoản chi và ghi chú riêng nằm ngoài DTO CRM. |
| Hỗ trợ, thông báo trong ứng dụng và phản hồi AI | Chưa có luồng dữ liệu và quyền thao tác Admin. Dữ liệu đánh giá địa điểm đã có projection công khai ở V010. |

User hoàn thành phần chuẩn hóa số điện thoại và trường cập nhật hồ sơ, tùy chọn hai loại email trong Cài đặt Web/Mobile, thống kê/chi tiết CRM, adapter xếp hàng và lịch sử, health cache. Luồng bố trí chuyến đi, sở thích, ảnh, phiên đăng nhập và tùy chọn thông báo cũ tiếp tục dùng API sẵn có. Trong checkout User, trip tools có thể dùng đầy đủ khi V012 khả dụng. Chi tiết nguồn và trạng thái từng hạng mục nằm trong [báo cáo tích hợp](USER_ADMIN_INTEGRATION_REPORT.md).

## Route, cấu hình và quyền

| Admin Backend gọi User | Endpoint |
| --- | --- |
| Read scope | `GET /internal/v1/crm/customers/{id}`, `GET /internal/v1/crm/customers/{id}/trips`, `GET /internal/v1/crm/dashboard`, `GET /internal/v1/crm/system/health` |
| Contact scope | `GET /internal/v1/crm/customers/{id}/contact` kèm actor |
| Email scope | `GET /internal/v1/crm/email/capabilities`, `POST /internal/v1/crm/email/check`, `POST /internal/v1/crm/email/{id}/enqueue`, `GET /internal/v1/crm/email/history` |

Admin Basic Auth xác thực trước khi gọi User. Cấu hình keys riêng cho từng scope và chỉ chuyển actor đã xác minh ở backend. `GET /customers/{uuid}` trả số điện thoại đã che. Nếu chưa có cách phân quyền xem liên hệ cho từng Admin, giữ contact key trống và dùng hồ sơ đã che. Bảng quyền DB, HTTP methods, query, DTO, JSON ví dụ, filter, sort và mã lỗi có trong [hợp đồng API](USER_ADMIN_API_CONTRACT.md).

| Tiến trình | Biến |
| --- | --- |
| User Backend | `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` hoặc cấu hình profile `supabase-runtime` với `TRIPMIND_RUNTIME_DB_*`, `JWT_SECRET`, `CRM_EMAIL_SERVICE_KEY`, `CRM_READ_SERVICE_KEY`, `CRM_CONTACT_SERVICE_KEY`, `CRM_EMAIL_SEND_ENABLED`, `EMAIL_NOTIFICATIONS_ENABLED`, `SMTP_*`, `EMAIL_FROM`. Keys và SMTP chỉ từ cấu hình máy chủ. |
| User Expo | `EXPO_PUBLIC_API_URL=http://localhost:8080` khi phát triển Web cùng máy. Với native dùng origin truy cập được từ thiết bị. |
| Admin Backend | `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_CORS_ORIGINS`, `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `CRM_EMAIL_USER_BASE_URL`, `CRM_EMAIL_SERVICE_KEY`. Read/contact gateway mới có thể dùng chung origin và thêm hai key scope theo hợp đồng. |
| Admin Frontend | `VITE_API_BASE_URL=http://localhost:8082/api` nếu đổi cổng backend Admin để tránh Expo 8081. |

## Quy tắc hiển thị

- `COMPLETED` từ trạng thái chuyến đã lưu. Dùng `displayStatus` khi hiển thị sắp tới hoặc đang diễn ra để khớp timezone đầu/cuối hành trình. Dùng trạng thái gốc `status` khi lọc API.
- Tiến độ là số hoạt động điểm đến `DONE` chia số hoạt động điểm đến còn visitable, bỏ SKIPPED. Hiển thị chưa có tiến độ nếu `null`. `withSavedAiActivities` đếm chuyến có hoạt động AI được lưu. Chi tiêu chi tiết thuộc chủ chuyến.
- `ACTIVE` là trạng thái tài khoản. `lastActiveAt`, `recentActive` đang `null`. Tách `plannedBudget` theo tiền tệ và hiển thị ngày tạo chuyến riêng với ngày ghé.
- Email CRM yêu cầu `ACTIVE`, email đã xác minh và opt-in đúng nhóm. UI cũ dùng mặc định `CUSTOMER_CARE`. Khi mở mẫu bảo trì phải truyền `category=SERVICE_NOTICE` hoặc `templateId=maintenance`. `ACCEPTED_BY_SMTP` chỉ báo SMTP đã chấp nhận. `UNKNOWN` cần đối soát trước gửi lại. [Chi tiết email](CRM_EMAIL_INTEGRATION.md)

## Chạy và kiểm tra tích hợp

1. Dùng PostgreSQL thử nghiệm với Flyway V011 rồi chạy V012/V013 theo thứ tự. Tạo runtime User và Admin riêng, xác nhận view Admin đọc được và raw accounts/trips/outbox bị từ chối.
2. Chạy User Backend bằng cấu hình JDBC của DB thử nghiệm và `mvn spring-boot:run` trong `backend`. Có thể chạy User Web với `npm run web` trong `frontend-user`. Giữ `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD` trống và `EMAIL_NOTIFICATIONS_ENABLED=false` cho kiểm thử hàng đợi.
3. Đặt Backend Admin sang `SERVER_PORT=8082` nếu Expo giữ cổng `8081`. Frontend Admin mặc định `5173`. Đặt origin User `http://localhost:8080` và matching key ở hai backend, chừa các key khác nếu chưa mở scope.
4. Tạo hai tài khoản fixture trên DB thử. Chỉ bật CRM enqueue trong DB thử. Kiểm tra trường liên hệ, quyền giữa hai tài khoản, thống kê và phân trang. Xác minh một tài khoản thử bằng fixture test, bật consent phù hợp và giữ một tài khoản opt-out, kiểm tra job xếp đúng một người. Gọi lại cùng phiếu, tắt consent trước khi worker gửi giả lập, rồi đọc lịch sử. Giữ bản triển khai thật ở trạng thái tắt gửi cho tới khi chủ dự án xác nhận riêng.

## Công việc Admin còn lại

- Tạo proxy S2S có quyền đọc khách hàng, trips, dashboard và health. Giữ Basic Auth hiện tại và scope theo route. Contact dùng key và quyền riêng kèm audit. Không đưa secret hoặc private fields vào browser.
- Thêm phần chi tiết 360°, bảng chuyến phân trang và filter, dashboard có khoảng ngày và nhóm tiền tệ, các trạng thái health. Giữ view danh bạ và fallback khi V012/V013 chưa áp dụng.
- Nối thêm lựa chọn loại CRM và mẫu chuẩn, lịch sử cần hiển thị category và các trạng thái đúng. Nút gửi dựa vào capability. Báo rõ trạng thái người nhận thiếu opt-in.
- DAU, audit thống nhất actor UUID, duyệt review và khóa/mở tài khoản chưa có contract phát hành. Nếu triển khai khóa tài khoản, kiểm thử invalidation JWT và refresh token đã phát hành trước khi mở quyền.
- Trung tâm hỗ trợ và thông báo trong ứng dụng cần quyền riêng kèm audit theo actor, thao tác, đối tượng và thời gian. Đánh giá sản phẩm hoặc AI có thể thống nhất số lượt, phân phối điểm và nhóm vấn đề trong đợt riêng. [Tiến độ mở rộng User](USER_FEATURE_EXPANSION_TODO.md)

## Prompt chuyển nguyên văn cho Codex Admin

> Tôi tiếp quản `D:\TripMind_Admin`. Đọc `D:\TripMind_DACN2\docs\USER_TO_ADMIN_HANDOFF.md`, `USER_ADMIN_API_CONTRACT.md`, `CRM_EMAIL_INTEGRATION.md` và đối chiếu source. User `main@d461ee5` có thay đổi local, Admin `main@cd96f1e`. Supabase TripMind-DEV ở V011 theo báo cáo ngày 17/12/2026. V012 hồ sơ/trip tools và V013 CRM được thử local. Hãy giữ Flyway trong repo User, không áp dụng lên Supabase và không bật SMTP thật nếu chưa có xác nhận.
>
> Triển khai phía Admin. Giữ danh bạ đọc view `tripmind.admin_user_directory` với login riêng `tripmind_admin_api`, nối bằng UUID `accounts.id`. Thêm proxy S2S chỉ đọc cho chi tiết khách hàng, chuyến phân trang, dashboard và health. Proxy đọc dùng `CRM_READ_SERVICE_KEY`. Contact dùng `CRM_CONTACT_SERVICE_KEY` và actor xác thực khi đã có quyền xem chi tiết, mặc định dùng số che. Phân biệt trạng thái dữ liệu thiếu schema với số 0. Giữ login Basic hiện tại.
>
> Nối trang chi tiết, chuyến đi, dashboard và hệ thống vào DTO User. Hiển thị trạng thái gốc, trạng thái hiển thị và tiến độ đúng contract. Ngân sách theo từng tiền tệ. Giữ dữ liệu chi tiêu cá nhân ở User. Đối chiếu gateway email hiện tại với bốn route `capabilities`, `check`, `{id}/enqueue`, `history`. Gửi `category` hoặc templateId tương ứng, chuyển actor từ Basic, bật UI theo capability. Kiểm thử trên PostgreSQL cô lập với fixture và SMTP tắt. Báo cáo PASS, BLOCKED, hoặc còn chờ migration theo kết quả thực. Không ghi đè thay đổi đang có trong repo User hoặc Admin.

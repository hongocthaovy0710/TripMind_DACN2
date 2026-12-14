# Báo cáo kiểm thử TripMind

Cập nhật: 13/12/2026. Phạm vi: frontend người dùng, backend, Supabase TripMind-DEV và request live tới Geoapify/Gemini. Không bao gồm ứng dụng admin.

## Đã kiểm tra

| Hạng mục | Kết quả | Ghi chú |
|---|---|---|
| Backend `mvn test` | PASS có giới hạn | 23 passed, 0 failures/errors, 27 skipped (50 tổng). Các test phụ thuộc PostgreSQL độc lập/Supabase vẫn skip. |
| Backend local và database | PASS | Spring Boot healthy tại cổng 8080; PostgreSQL 17.12 kết nối thành công; Flyway tắt trong lúc app khởi động. |
| Health / catalog | PASS | Health HTTP 200; API catalog đã trả dữ liệu featured, seasonal và suggested. |
| Đăng ký, đăng nhập, profile, session, refresh, logout | PASS | Chạy bằng tài khoản audit `.invalid`; kiểm tra đăng ký hợp lệ/trùng, password sai, profile, interests, session và token refresh/thu hồi. |
| Trip CRUD / optimistic locking | PASS | Tạo/list/detail/sửa/lưu trip, thêm activity/companion/saved place, map, archive/restore và logout. Replay idempotency trả lại cùng trip; version cũ bị từ chối 409. |
| Tìm kiếm địa điểm Geoapify | PASS | Autocomplete và details live cho Tokyo/Paris; 6 truy vấn kiểm tra thành phố khác trước đó đều HTTP 200. |
| Vùng planner quốc tế | PASS | Tokyo và Paris tạo vùng idempotent; endpoint trả 8 ứng viên cho từng nơi. Bản ghi quốc gia JP/FR và vùng thử nghiệm được giữ trong DB theo quyền người dùng đã cấp. |
| Gemini planner và lưu | PASS | Tạo đề xuất live cho Tokyo và Paris; lưu itinerary Tokyo rồi đọc lại từ Supabase (1 ngày, 2 hoạt động). Gemini được người dùng xác nhận Free, chưa gắn billing. |
| Forgot password | PASS có giới hạn | Email tồn tại/không tồn tại đều trả 202 để không lộ tài khoản. SMTP chưa được xác minh gửi thư thực tế. |
| Email templates/provider | PASS | Unit tests kiểm tra HTML escape, plain text và dữ liệu itinerary; không gửi SMTP thật. |
| Email sau đổi/reset mật khẩu | PASS trong code/unit | Notification được đưa vào executor sau DB commit; lỗi gửi không làm hỏng đổi mật khẩu và log không chứa recipient/token/body. Inbox chưa xác minh. |
| Email xác nhận chuyến đi | PASS giới hạn | `POST /api/v1/trips/{id}/email-confirmation` yêu cầu USER JWT, ownership check và rate limit; không xác thực trả 401. Gửi thật cần SMTP và thao tác user. |
| Frontend TypeScript | PASS | `npm run typecheck` exit 0. |
| Expo Web export | PASS | `npm run build` vừa bundle 3.227 modules và export `dist` thành công. |
| Expo dependency check | PASS theo lần kiểm tra trước | Dependency check báo up to date. |
| `npm audit` | CHƯA CẬP NHẬT ĐƯỢC | Lần chạy trước báo 0 vulnerabilities; lượt này không kết nối được npm registry (bulk advisory endpoint), nên kết quả audit mới chưa có. |
| Frontend dev HTTP | PASS | `http://127.0.0.1:8081/` và `/status` trả HTTP 200 / `packager-status:running`; `start-dev.ps1` được chạy thử và tái sử dụng hai server healthy. |
| Hiển thị frontend bằng browser | CHƯA XÁC MINH | Browser automation trên môi trường này không truy cập được browser host ổn định; chưa kiểm tra mắt thường, responsive hoặc console của trang. |
| Migration | PASS theo xác nhận người dùng | Người dùng đã xác nhận Flyway validate/migrate tới 005.2; không chạy lại. 006–010 vẫn ngoài phạm vi. |
| `git diff --check` | PASS | Không phát hiện lỗi whitespace. |

## Sửa lỗi trong đợt này

Endpoint thêm vùng dùng `ON CONFLICT ... DO UPDATE`, yêu cầu quyền `UPDATE` mà runtime role không có. Đổi thành insert-or-ignore rồi đọc vùng đã tồn tại; với vùng bị vô hiệu hóa trả 409. Không cấp thêm quyền DB. Sau sửa, Tokyo và Paris đều tạo được, request lặp idempotent thành công.

## Dữ liệu thử nghiệm được tạo

- Tài khoản audit dùng địa chỉ `example.invalid`, nên không gửi email thật; chúng vẫn tồn tại trong Supabase vì không xóa dữ liệu. Một số trip thử nghiệm đã được lưu trong tài khoản audit.
- Hai vùng dùng chung Tokyo và Paris (cùng các mã quốc gia JP/FR nếu chưa có) được thêm theo sự cho phép tối đa 1–2 vùng thử nghiệm. Không xóa hoặc sửa dữ liệu người dùng khác.
- Mật khẩu test được tạo ngẫu nhiên trong tiến trình và không ghi vào báo cáo.

## Chưa hoàn thiện / chưa được xác minh

- 27 integration tests vẫn skip vì cần PostgreSQL biệt lập hoặc test opt-in; không chạy chúng lên DB dùng chung.
- Chưa có SMTP được xác nhận nên reset password mới kiểm tra phản hồi API, chưa kiểm tra email đến inbox.
- Email thông báo hiện dùng executor trong bộ nhớ; chưa có outbox/retry bền vững qua restart.
- Module thời tiết, khách sạn, nhà hàng, yêu thích, lịch sử, chi phí, đóng gói và đánh giá chưa có đầy đủ endpoint/service/frontend hoạt động; xem `API_INVENTORY.md`.
- Chưa xác minh bản đồ bằng trình duyệt và Geoapify routing live.
- Script `start-dev.ps1` chỉ khởi động app local và kiểm tra health; không chạy migration.

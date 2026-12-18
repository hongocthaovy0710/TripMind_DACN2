# Báo cáo kiểm thử TripMind

## 17/12/2026 · Mở rộng User và CRM

Backend kiểm thử khởi động bằng `tripmind_user_runtime` trên PostgreSQL 17.12 local, với Flyway tự động tắt. Chrome dùng hai tài khoản thử riêng và frontend Expo chạy loopback. Bộ test ghi vào database QA hoặc bản phục hồi. SMTP và gửi CRM giữ tắt trong smoke test và kiểm thử trình duyệt.

| Hạng mục | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Backend Maven | PASS | 64 bài, 63 đạt, 0 lỗi, 1 test Supabase opt-in được bỏ qua. Có integration test PostgreSQL cho hồ sơ, sở thích, chi tiêu, hành lý, sao chép, bản đồ, khóa quyền CRM, consent, thống kê, retry và phạm vi của hai tài khoản. |
| Frontend | PASS | TypeScript, 7 test thời tiết, `expo install --check` và `expo export --platform all` thành công. Có Web export và bundle Android/iOS. |
| Chrome desktop và 390 px | PASS | 10 nhóm thao tác qua. Xác minh hồ sơ sau tải lại, 12/13 lựa chọn sở thích, bản đồ cá nhân khi thiếu tọa độ, chi tiêu CRUD và biểu đồ, hành lý, sao chép và hai công tắc CRM. Không ghi nhận lỗi JavaScript hoặc phản hồi API 5xx trong lượt cuối của các luồng đã thử. |
| Đồng bộ và quyền theo tài khoản | PASS ở mức Web và API kiểu Mobile | Hai phiên Web độc lập và phiên bearer cùng tài khoản đọc trạng thái đã lưu. Tài khoản thứ hai bị chặn ở chi tiêu, hành lý, sao chép hoặc điểm ghé của chủ chuyến. Phiên JWT User bị chặn ở API nội bộ CRM. |
| Tương thích V011 | PASS local | Thử đăng nhập, sửa hồ sơ cơ bản, yêu thích không trùng, ghé/bỏ ghé và cập nhật bản đồ, sao chép, lưu cả ba cờ email và đăng nhập lại. Bản cuối có CRM vẫn trả dữ liệu V011 và báo chờ schema cho các API mở rộng. |
| Khởi động lại môi trường demo | PASS trên Supabase V011 | Backend `supabase-runtime` tại `localhost:8080` trả health `UP`. API danh mục đọc được 12 điểm tham quan. Expo Web `localhost:8081/login` trả HTTP 200. Truy vấn SQL chỉ đọc xác nhận `current_user` và `session_user` là `tripmind_user_runtime`. |
| Flyway và dữ liệu cũ | PASS local | Restore với bộ PostgreSQL sẵn có. `flyway.group=true` áp dụng V012/V013 từ V011 và `validate` thành công. So sánh mã băm các hàng nghiệp vụ cũ và thử quyền của Admin/runtime. |
| Dịch vụ bên ngoài | Có bằng chứng trước đó trên V011 | Geoapify, Gemini và Open-Meteo đã thử thật ở lượt trước. Lượt local mới dùng dữ liệu PostgreSQL thật và giữ Gemini/Geoapify API tắt để tiết kiệm quota. Nhóm điểm dừng mới, tile bản đồ cá nhân và dự báo từ luồng chi tiết mới còn chờ thử live. |
| Thiết bị Android/iOS thật và UI Admin | Chưa kiểm thử | Web 390 px và phiên bearer không thay thế kiểm thử giao diện trên thiết bị. Repo Admin có việc nối proxy và màn hình theo contract. |
| SMTP thật | Chủ động để tắt | Kiểm tra tùy chọn vẫn lưu, bộ test SMTP giả lập kiểm tra hàng đợi và retry. Chưa gửi thư thật. |
| Đánh giá địa điểm, hỗ trợ, thông báo trong ứng dụng, chia sẻ/PDF | Chưa có luồng đầu cuối | Giữ trạng thái theo TODO. Điểm đánh giá đã duyệt có view từ V010. |

Lượt đầu phát hiện gợi ý địa điểm tự gọi nhà cung cấp khi mở lịch trình. Màn hình hiện tải theo nhóm được người dùng chọn. Danh mục trên bản phục hồi có 12 địa điểm công khai thiếu tọa độ, đã kiểm tra phương án danh sách và link chuyến. Sau QA trình duyệt, bản phục hồi có 0 chuyến thử còn hiển thị và 0 thư CRM trong outbox. [Báo cáo mở rộng User](USER_FEATURE_EXPANSION_REPORT.md) · [Kiểm tra database](DATABASE_AUDIT.md)

## 17/12/2026 · Sau khi Supabase lên V011

| Hạng mục | Trạng thái | Bằng chứng |
| --- | --- | --- |
| Backend Maven | PASS | 59 test tổng, 58 đạt, 0 lỗi, 1 Supabase opt-in skip. Các integration test migration và chuyến đi chạy trên PostgreSQL 17.12 local. Kết nối Supabase thật kiểm tra riêng qua health, API và SQL chỉ đọc. |
| Frontend và Expo | PASS | TypeScript, 7 test thời tiết, `expo install --check`, Web export và export bundle Android/iOS đều đạt. Expo SDK 58 báo dependencies up to date sau khi căn chỉnh. |
| Web desktop | PASS các luồng chính | Chrome thử đăng ký, login, hồ sơ, tìm kiếm, Yêu thích từ bốn vị trí, lịch sử, ngân sách dự kiến, chỉnh hoạt động, tiến độ, ba công tắc và lưu lịch trình AI vào Supabase. |
| Web ở 390 px | PASS trong Chrome | Kiểm tra Khám phá, Yêu thích, Chuyến đi, Cài đặt, Hồ sơ và không cuộn ngang ở các trang đã thử. Kiểm tra khôi phục cookie sau tải lại, logout/login và công tắc giữ trạng thái. |
| Phiên native API | PASS | Đăng nhập bằng bearer/refresh token riêng, đổi refresh token, xác nhận dữ liệu cùng tài khoản xuất hiện trên Web và client native API. Tài khoản thứ hai bị chặn với chuyến đi và không thay đổi được Yêu thích của chủ tài khoản. |
| Dịch vụ thật | PASS trong lượt cuối | Geoapify tìm địa danh và trả ứng viên. Một đề xuất Gemini được tạo và lưu. Open-Meteo trả HTTP 200 và hiển thị dự báo giờ/ngày trong Chrome. Mốc bản đồ Tràng An mở trên Web. |
| Console và network | PASS các bước kiểm tra cuối | Không có lỗi JavaScript được ghi nhận. Lượt chạy nhanh ban đầu có `401` khi khôi phục phiên và một lần tải dự báo thất bại. Lượt kiểm tra có chờ khôi phục hoàn tất, đăng xuất/đăng nhập lại và tải dự báo đã qua. |
| Build chạy trên điện thoại thật | Chưa kiểm thử | Bundle native đã xuất và Metro trả manifest Android qua IP LAN. Responsive 390 px là Web mô phỏng, chưa xác nhận RN UI trên Android hoặc iOS thật. |
| Chi tiêu thực tế, hành lý, đánh giá | Thiếu triển khai | Không có luồng ghi User để thử. Budget dự kiến đã thử thành công. |
| SMTP thật | Chưa kiểm thử | Tắt trong toàn bộ lượt test. Không có email gửi từ tài khoản QA. |

Các chuyến được tạo để thử được xác minh theo chủ sở hữu và tên trước khi xóa mềm bằng API. Dữ liệu cũ được đối chiếu với backup. [Database audit](DATABASE_AUDIT.md)

## Lịch sử kiểm thử trước V011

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

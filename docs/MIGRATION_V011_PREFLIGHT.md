# Kiểm tra trước khi triển khai Flyway V011

Ngày kiểm tra 17/12/2026. Project Supabase `TripMind-DEV`, schema `tripmind`, PostgreSQL 17.12. Kết luận **PASS để triển khai V011** trong thời điểm ít hoạt động. Supabase vẫn ở V005.2 tại thời điểm kiểm tra cuối. Các migration và thao tác ghi thử chỉ chạy trên bản phục hồi PostgreSQL local.

## Sao lưu và phục hồi

- Archive PostgreSQL custom tạo bằng bộ công cụ PostgreSQL 17.12 có sẵn trong `.tmp/tripmind-db-tools`. Backup bao gồm cấu trúc, dữ liệu, sequence, owner, ACL và Flyway history của `tripmind`.
- File `TripMind-DEV-tripmind-pre-V011.dump` có 142.028 byte, được lưu ngoài repo tại `%LOCALAPPDATA%/TripMind/Backups/TripMind-DEV-Pre-V011-20261217-183735250`. Thư mục có danh sách TOC, SHA-256 và log Flyway của lần diễn tập.
- SHA-256 `382e2a3748c54dfa5ef5434d9fb17fa22df50013c684709e705f2bc1096d1c49`.
- `pg_restore --list` đọc đủ 272 mục. Khôi phục bằng `pg_restore --single-transaction --exit-on-error` vào database trống trên PostgreSQL 17.12 local, tái tạo trước các role cần thiết. Restore giữ đúng owner và ACL, đọc được Flyway V005.2 và 28 bảng gồm bảng lịch sử Flyway.
- Đây là bản sao schema `tripmind` tại thời điểm tạo backup. Role cấp cluster và các schema khác của Supabase nằm ngoài phạm vi archive. File có dữ liệu nghiệp vụ và dữ liệu xác thực của ứng dụng, cần giữ riêng trong máy.

## Bảy migration đang chờ

| Mốc | Kết quả | Phụ thuộc, quyền và tác động |
| --- | --- | --- |
| V005.3 | PASS | Dựa vào `accounts` và `trips`. Hai cột xác minh mới giữ mặc định `false` và `NULL` cho tài khoản cũ. Bốn bảng email mới cấp các quyền đọc/ghi cần thiết cho User API. Ba công tắc email hiện có trên Web lưu và đọc lại được kể cả khi tắt SMTP. |
| V006 | PASS | Dựa vào `accounts`, `trips`, `itinerary_activities` và constraint `itinerary_activities_ai_module_pending`. Thay constraint tạm bằng FK `(trip_id, ai_request_id)` đến `ai_plan_requests`. Không có tham chiếu AI cũ khác `NULL`. Hai bảng lưu yêu cầu/kết quả AI này không cấp thêm quyền runtime. |
| V007 | PASS | Dựa vào `places`. Thêm `place_external_listings`, giữ nguyên `trip_saved_places` đã có từ V005.1. User API và Admin API có quyền đọc danh mục liên kết. |
| V008 | PASS | Thêm bốn bảng checklist và sáu danh mục mới, phụ thuộc `trips` và các bảng danh mục/mẫu trong migration. User API và Admin API đọc được các bảng danh mục và mẫu. Không sửa bản ghi chuyến đi cũ. |
| V009 | PASS | Thêm hai bảng ngân sách và sáu danh mục chi mới. FK liên kết khoản chi với `trips` và danh mục. User API và Admin API có quyền đọc danh mục. |
| V010 | PASS | Thêm bảng yêu thích, đánh giá, lượt ghé và hai view thống kê. FK dựa vào `accounts`, `places`, `itinerary_templates` và `trips`. Các bảng mới bắt đầu rỗng. Hai role API đọc được các view theo grant. |
| V011 | PASS | Dùng `favorite_places` từ V010, `trip_external_places` từ V005.1 và `itinerary_activities`. Khóa `(account_id, target_key)` và CHECK tách địa điểm nội bộ khỏi Geoapify. RLS giới hạn từng tài khoản. Trigger lưu hoặc xóa thời điểm ghé khi đổi trạng thái. Mã quốc gia của địa điểm ngoài và giờ ghé của dữ liệu cũ để `NULL`. |

## Xác minh cách chạy và hành vi ứng dụng

- Flyway 10.20.1 chạy `-Dflyway.target=011 -Dflyway.group=true` từ V005.2 trên bản phục hồi. Áp dụng đủ 7 migration và `flyway:validate` đạt với 14 migration. Không có constraint chưa validate.
- Trên database local thứ hai, cố ý tạo trước `itinerary_activities.visited_at`. V011 lỗi đúng do trùng cột. Cả nhóm rollback về V005.2, các bảng email và Yêu thích chưa tồn tại sau rollback, constraint AI cũ còn nguyên.
- Đối chiếu số dòng và SHA-256 của các giá trị ở cột gốc. 505 dòng trong 27 bảng nghiệp vụ cũ khớp hoàn toàn sau migration. Mười tài khoản cũ giữ trạng thái xác minh mặc định, chín hoạt động đã ghé có địa điểm giữ `DONE` và chưa có dấu thời gian.
- Dùng API với `tripmind_user_runtime` và hai tài khoản thử. Thêm Yêu thích hai lần chỉ có một mục, đăng nhập lại vẫn thấy, bỏ lưu thành công, tài khoản khác không xem hoặc bỏ lưu hộ. SQL dưới runtime xác nhận khóa sinh tự động với Geoapify, CHECK từ chối hai loại ID trong cùng một bản ghi, và RLS chặn cả đọc lẫn ghi sai tài khoản.
- Đánh dấu đã đi cập nhật tiến độ từ `0/2` lên `1/2`; đọc lại vẫn thấy thời điểm ghé. Bỏ đánh dấu đưa về `0/2` và xóa thời điểm. Thống kê, bộ lọc chuyến đã hoàn thành và kiểm tra quyền tài khoản khác đều đạt.
- Bật từng công tắc cập nhật lịch trình, nhắc chuyến đi và mời đánh giá. Đăng nhập lại vẫn thấy giá trị đã lưu. Tài khoản thứ hai giữ tùy chọn riêng. Gửi và nhận thư SMTP thật nằm ngoài lượt kiểm tra này.

## Điều kiện triển khai

- Dùng `tripmind_migrator` trên Session Pooler cổng 5432. Giữ backend chạy bằng `tripmind_user_runtime`, với Flyway tự động và gửi email tắt. Trên Supabase, role User và Admin runtime không kế thừa owner. `anon` và `authenticated` không có `USAGE` trên `tripmind`.
- Chọn lúc ít thao tác để giảm chờ khóa trên `accounts`, `itinerary_activities` và `trip_external_places`. Chạy lại `flyway:info` trước migrate để kiểm tra đúng ba điểm là project, V005.2 và bảy file pending. Nếu đã có dữ liệu ghi thêm sau thời điểm backup và cần giữ chúng trong phương án khôi phục, tạo backup mới sát giờ chạy.
- Chạy từ `backend` với `mvn.cmd '-Dflyway.target=011' '-Dflyway.group=true' flyway:migrate`, sau đó `flyway:validate` và `flyway:info` với target `011`. Khi thành công, thử Yêu thích, đã ghé, tiến độ và các công tắc trên Supabase bằng tài khoản thử. Nếu migration lỗi, xem Flyway history để xác định trạng thái trước bước tiếp theo.

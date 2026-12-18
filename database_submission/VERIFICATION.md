# Kiểm tra nguồn và khôi phục

- Nguồn Supabase PostgreSQL **17.12**, qua Session Pooler IPv4 cổng 5432 với SSL. Kiểm tra catalog và Flyway trong giao dịch `READ ONLY`.
- Cấu hình `.env.runtime` dùng login runtime và trỏ cùng project, host, database và chế độ TLS với kết nối đã kiểm tra. Giá trị cấu hình được giữ ngoài bộ nộp.
- Schema `tripmind` có **28 bảng** (27 bảng nghiệp vụ và 1 bảng Flyway), 1 view và 5 sequence. Không có function, trigger do ứng dụng định nghĩa, policy hay phụ thuộc catalog liên schema được phát hiện trong `tripmind`.
- Extension cài trên nguồn gồm `pg_stat_statements`, `pgcrypto`, `plpgsql`, `supabase_vault` và `uuid-ossp`. Schema demo khôi phục trên PostgreSQL chuẩn với phần mặc định của máy chủ. Hàm tạo UUID là `pg_catalog.gen_random_uuid()`.
- Hai group ứng dụng là `tripmind_user_api` và `tripmind_admin_api`. Bản dựng local trùng danh sách đối tượng, cột nghiệp vụ, khóa/ràng buộc nghiệp vụ, index nghiệp vụ, view và quyền hai group đã đối chiếu trên nguồn.
- Cả ba hình thức khôi phục đã được chạy trên PostgreSQL 17.12 ở ba database local trống. Danh sách cột, ràng buộc, index, tổng hàng, checksum nội dung từng bảng và trạng thái sequence đều trùng bản demo gốc. Hai cách biểu diễn phép ép kiểu mảng tương đương trong CHECK đã được chuẩn hóa khi so sánh.
- Login runtime được kiểm tra quyền đọc danh mục và chuyến đi, chèn tài khoản thử trong giao dịch rollback, và bị giới hạn đọc bảng Flyway.
- Bảng token phiên, đặt lại mật khẩu và audit đều trống. Hiện trạng V005.2 chưa có bảng token xác minh email.
- Các lệnh khôi phục đã chạy trên PostgreSQL local. Quy trình Supabase project mới được cung cấp để giảng viên sử dụng với quyền quản trị phù hợp.
- CSV có 24 tệp và 41 dòng dữ liệu nghiệp vụ. Chỉ tài khoản hư cấu `khach.demo@example.invalid` xuất hiện trong bộ nộp. Cột `password_hash` của tài khoản này có giá trị đánh dấu cố định trong SQL và backup; CSV tài khoản bỏ cột đó.

## Bản ghi demo

Tổng **49 bản ghi**, gồm **41 bản ghi nghiệp vụ** và **8 dòng lịch sử Flyway được tái tạo** (gồm một dòng tạo schema local).

| Bảng | Số bản ghi |
| --- | ---: |
| `accounts` | 1 |
| `admin_audit_logs` | 0 |
| `auth_sessions` | 0 |
| `countries` | 1 |
| `flyway_schema_history` | 8 |
| `home_features` | 2 |
| `itinerary_activities` | 2 |
| `itinerary_templates` | 1 |
| `password_reset_tokens` | 0 |
| `place_categories` | 10 |
| `place_images` | 1 |
| `place_interests` | 1 |
| `place_opening_hours` | 1 |
| `place_seasons` | 1 |
| `places` | 2 |
| `regions` | 2 |
| `template_activities` | 1 |
| `template_days` | 1 |
| `travel_interests` | 5 |
| `trip_companions` | 1 |
| `trip_days` | 1 |
| `trip_destinations` | 1 |
| `trip_external_places` | 1 |
| `trip_interests` | 1 |
| `trip_saved_places` | 1 |
| `trips` | 1 |
| `user_interests` | 1 |
| `user_profiles` | 1 |

## Dung lượng tệp

| Tệp | Byte |
| --- | ---: |
| `ERD.md` | 8574 |
| `README_DATABASE.md` | 9014 |
| `TripMind_Backup.dump` | 109679 |
| `TripMind_Data.sql` | 12301 |
| `TripMind_Full.sql` | 77852 |
| `TripMind_Schema.sql` | 66223 |
| `csv/accounts.csv` | 177 |
| `csv/countries.csv` | 24 |
| `csv/home_features.csv` | 322 |
| `csv/itinerary_activities.csv` | 763 |
| `csv/itinerary_templates.csv` | 312 |
| `csv/place_categories.csv` | 405 |
| `csv/place_images.csv` | 146 |
| `csv/place_interests.csv` | 60 |
| `csv/place_opening_hours.csv` | 111 |
| `csv/place_seasons.csv` | 108 |
| `csv/places.csv` | 617 |
| `csv/regions.csv` | 219 |
| `csv/template_activities.csv` | 280 |
| `csv/template_days.csv` | 177 |
| `csv/travel_interests.csv` | 148 |
| `csv/trip_companions.csv` | 86 |
| `csv/trip_days.csv` | 181 |
| `csv/trip_destinations.csv` | 68 |
| `csv/trip_external_places.csv` | 246 |
| `csv/trip_interests.csv` | 59 |
| `csv/trip_saved_places.csv` | 164 |
| `csv/trips.csv` | 543 |
| `csv/user_interests.csv` | 62 |
| `csv/user_profiles.csv` | 180 |
| `database_dictionary.md` | 36374 |
| `migrations/STATUS.md` | 1866 |
| `migrations/V001__accounts_and_profiles.sql` | 5370 |
| `migrations/V002__place_catalog.sql` | 5504 |
| `migrations/V003__trips_and_manual_itinerary.sql` | 6348 |
| `migrations/V004__base_reference_data.sql` | 879 |
| `migrations/V005.1__personal_trip_management.sql` | 3115 |
| `migrations/V005.2__global_planner_destinations.sql` | 387 |
| `migrations/V005.3__email_notifications.sql` | 7407 |
| `migrations/V005__templates_and_discovery.sql` | 6475 |
| `migrations/V006__ai_plan_storage.sql` | 3150 |
| `migrations/V007__external_listings_and_saved_places.sql` | 1274 |
| `migrations/V008__packing_checklists.sql` | 3398 |
| `migrations/V009__trip_budget_and_expenses.sql` | 1647 |
| `migrations/V010__reviews_favorites_and_visits.sql` | 4685 |
| `prepare_roles.sql` | 1006 |

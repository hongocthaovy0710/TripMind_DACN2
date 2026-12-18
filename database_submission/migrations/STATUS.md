# Trạng thái Flyway

Đối chiếu trực tiếp với `tripmind.flyway_schema_history` trên Supabase PostgreSQL 17.12 ngày 15/12/2026. Mốc gần nhất là **005.2**. Bảy checksum migration được xác nhận trùng khi tái tạo lịch sử bằng Flyway 10.20.1 trên database local.

| Migration | Trạng thái trên Supabase | Checksum |
| --- | --- | ---: |
| [V001__accounts_and_profiles.sql](V001__accounts_and_profiles.sql) | Đã áp dụng | 1119815127 |
| [V002__place_catalog.sql](V002__place_catalog.sql) | Đã áp dụng | 1659831443 |
| [V003__trips_and_manual_itinerary.sql](V003__trips_and_manual_itinerary.sql) | Đã áp dụng | 1646453874 |
| [V004__base_reference_data.sql](V004__base_reference_data.sql) | Đã áp dụng | 864561132 |
| [V005__templates_and_discovery.sql](V005__templates_and_discovery.sql) | Đã áp dụng | 1740119727 |
| [V005.1__personal_trip_management.sql](V005.1__personal_trip_management.sql) | Đã áp dụng | 1161156755 |
| [V005.2__global_planner_destinations.sql](V005.2__global_planner_destinations.sql) | Đã áp dụng | -692092333 |
| [V005.3__email_notifications.sql](V005.3__email_notifications.sql) | Chưa áp dụng | — |
| [V006__ai_plan_storage.sql](V006__ai_plan_storage.sql) | Chưa áp dụng | — |
| [V007__external_listings_and_saved_places.sql](V007__external_listings_and_saved_places.sql) | Chưa áp dụng | — |
| [V008__packing_checklists.sql](V008__packing_checklists.sql) | Chưa áp dụng | — |
| [V009__trip_budget_and_expenses.sql](V009__trip_budget_and_expenses.sql) | Chưa áp dụng | — |
| [V010__reviews_favorites_and_visits.sql](V010__reviews_favorites_and_visits.sql) | Chưa áp dụng | — |

Các migration chưa áp dụng chỉ được đính kèm dưới dạng tệp nguồn, ngoài cấu trúc và dữ liệu của bộ restore 005.2.

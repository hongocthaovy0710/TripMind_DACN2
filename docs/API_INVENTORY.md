# Danh mục API TripMind

**Quy ước:** chỉ đánh dấu API đã kiểm thử live khi có request thành công. Các trạng thái LIVE bên dưới là ảnh chụp lịch sử đến 13/12/2026; những thay đổi source sau đó cần được kiểm thử lại trước khi coi là trạng thái hiện tại.

## API nội bộ

| Nhóm / API | Method và endpoint | Source | Auth | Trạng thái / cấu hình |
|---|---|---|---|---|
| Health | GET `/actuator/health` | Spring Actuator, `application.properties` | Public | WORKING: HTTP trả `UP`; DB health được xác nhận. |
| Health | GET `/api/health` | `HealthController.java` | Public | Đã trả HTTP 200 trong lượt audit; không tự chứng minh DB. |
| Trang chủ | GET `/api/v1/home` | `EditorialCatalogController.java` | Public | NOT TESTED. |
| Địa điểm | GET `/api/v1/places`, `/places/{key}`, `/places/filters`, `/places/{key}/guide` | Controller; `catalog.ts` | Public | BLOCKED; DB/catalog. |
| Khám phá | GET `/api/v1/destinations/seasonal?month=...`, `/destinations/featured`, `/destinations/suggested` | Controller; `catalog.ts` | Public | WORKING: tháng 12 trả 3, featured 6, suggested 6 items. |
| Sở thích | GET `/api/v1/travel-interests` | Controller; `catalog.ts` | Public | BLOCKED; DB. |
| Mẫu lịch trình | GET `/api/v1/itinerary-templates/curated`, `/itinerary-templates`, `/itinerary-templates/{key}` | Controller; `catalog.ts` | Public | BLOCKED; DB. |
| Gợi ý cá nhân | GET `/api/v1/recommendations/personalized` | Controller; `catalog.ts` | USER JWT | BLOCKED; DB/JWT. |
| Auth | POST `/api/v1/auth/register`, `/login`, `/refresh`, `/logout`, `/forgot-password`, `/reset-password`, `/change-password` | `AuthController.java`; `auth.ts` | Login/register/reset public; change-password USER | LIVE PASS: register, duplicate, wrong/good login, refresh rotation/logout đã chạy bằng tài khoản `.invalid`. Forgot-password trả 202 cho địa chỉ tồn tại/không tồn tại; SMTP delivery chưa xác minh. |
| Hồ sơ | GET/PATCH `/api/v1/me`; PUT `/me/interests`; GET `/me/sessions`; DELETE `/me/sessions/{id}` | `MeController.java`; `auth.ts` | USER JWT | LIVE PASS: profile, interests, sessions và logout/session invalidation đã kiểm tra. |
| Chuyến đi | GET/POST `/api/v1/trips`; GET/PATCH `/trips/{id}`; PATCH `/status`; PUT `/archive`; DELETE `/trips/{id}`; POST `/trips/{id}/email-confirmation` | `TripController.java`; `trips.ts` | USER JWT | LIVE PASS: create/list/detail/update/archive/restore; idempotent replay khớp ID. Email confirmation có owner check/rate limit; unauth trả 401; SMTP send chưa chạy. DELETE chưa kiểm thử. |
| Email account | POST `/api/v1/auth/forgot-password`, `/reset-password`, `/change-password` | `AuthController.java`; `AuthService.java`; email services | Public hoặc USER JWT | Reset có token hash một lần, rate limit và response không lộ tài khoản. Đổi/reset password phát email sau commit. SMTP chưa xác minh; account verification chưa có (migration pending). |
| Lịch trình | GET `/trips/{id}/days`; PATCH `/days/{dayId}`; POST/PATCH/DELETE `/days/{dayId}/activities`; PUT `/activity-order`; PUT `/{activityId}/day` | `TripController.java`; `trips.ts` | USER JWT, chủ sở hữu | LIVE PASS: đọc days, thêm activity; version cũ bị từ chối 409. Mọi biến thể endpoint chưa được kiểm tra riêng. |
| Người đi cùng/địa điểm đã lưu | GET/POST/DELETE `/companions`; GET `/saved-places`; POST `/saved-places`; DELETE `/saved-places/{placeId}` | `TripController.java`; `trips.ts` | USER JWT, chủ sở hữu | LIVE PASS: thêm companion, thêm và đọc saved place; delete chưa kiểm thử. |
| Bản đồ chuyến | GET `/trips/{tripId}/map`; GET `/days/{dayId}/map`; POST `/days/{dayId}/route` | `TripMapController.java`; `maps.ts` | USER JWT | Trip/day map endpoint đã gọi thành công trong luồng trip; route provider chưa xác minh live. |
| AI planner | POST `/api/v1/ai-planner/candidates`, `/proposals`, `/proposals/{id}/save` | `AiPlannerController.java`; `planner.ts` | USER JWT | LIVE PASS lịch sử: Tokyo và Paris trả 8 candidates và đã tạo/lưu proposal. Source hiện đã thay giới hạn bằng collector 12–70 candidates, 1–7 ngày, tối đa 49 stops; thay đổi mới chưa được live-test trong lượt này. |
| Địa điểm ngoài | GET `/api/v1/places/autocomplete`, `/external/search`, `/external/details`; POST `/api/v1/places/destination` | `ExternalPlaceController.java`; `catalog.ts` | GET public; destination USER | LIVE PASS: Geoapify autocomplete/details; tạo vùng Tokyo/Paris và gọi lặp idempotent. Cần vùng dùng chung cho destination mới; quyền ghi tối đa 2 vùng test đã được user cho phép. |

## Dịch vụ bên thứ ba / dịch vụ mạng

| Dịch vụ | Cách dùng / cấu hình | Trạng thái |
|---|---|---|
| PostgreSQL trên Supabase | Spring JDBC, datasource `DB_URL`, user/password; Session Pooler được hướng dẫn trong README | LIVE PASS: backend kết nối PostgreSQL 17.12; đăng nhập và CRUD test account ghi/đọc được. |
| Geoapify Places, autocomplete, details | `GEOAPIFY_ENABLED`, `GEOAPIFY_API_KEY`, base mặc định `https://api.geoapify.com` | LIVE PASS: autocomplete/details Tokyo và Paris; autocomplete spot checks cho 6 thành phố HTTP 200. |
| Geoapify routing/matrix | Backend providers trong `service/place`; cùng Geoapify key/quota nội bộ | DISABLED / NOT TESTED. |
| Geoapify map tiles | Frontend `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` | MISSING KEY. MapLibre code tồn tại; không dùng Google Maps/Places trong source. |
| Gemini API | `GeminiAiProvider`, key `GEMINI_API_KEY`, model config `GEMINI_MODEL`, timeout config | LIVE PASS: proposal Tokyo và Paris sinh thành công. Người dùng xác nhận quota Free, không billing; theo dõi rate/usage trong AI Studio. |
| Weather | Frontend `src/features/weather/WeatherPage.tsx` gọi Open-Meteo `/v1/forecast`; Geoapify backend autocomplete dùng để lấy tọa độ | Frontend đã nối current/hourly/7-day; typecheck và export đạt. Live API chưa xác minh trong lượt redesign; Open-Meteo không cần API key cho phạm vi prototype phi thương mại. |
| Email SMTP | `SmtpEmailService`, SMTP host/port/user/password/from | NOT CONFIGURED; reset email hiện không gửi nếu SMTP trống. |
| GitHub | Git remote `origin` tồn tại ở repository | Source control đã có remote. Dashboard Supabase chưa kết nối repo theo ảnh; kết nối đó không cần thiết để chạy local API. |

## API inventory bổ sung

Các endpoint Admin và các module chưa có frontend User client được mô tả trong `docs/api-documentation.md`; chúng không được coi là API đang chạy chỉ vì có hợp đồng tài liệu. Trạng thái endpoint Admin phải xác nhận trong repository Admin/backend tương ứng.

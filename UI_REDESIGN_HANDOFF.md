# TripMind — bàn giao UI/UX redesign

Bản đồ màn hình và logic nghiệp vụ cần giữ nguyên. Giao diện đã được cập nhật cho Home, Explore, AI Planner, Trip Detail, Weather, My Trips, Hotels và Restaurants. Ngày 14/12/2026, Home desktop được mở trực tiếp để kiểm tra hero, carousel, attribution và typography. Chưa hoàn thành audit mobile/toàn bộ route. Chi tiết token, ảnh và kiểm tra nằm trong `DESIGN_SYSTEM.md`, `IMAGE_ASSET_INVENTORY.md`, `UI_UX_REDESIGN_REPORT.md` và `FUNCTIONAL_VERIFICATION_REPORT.md`.

## Route và màn hình

### Public
| Route | Màn hình / API |
|---|---|
| / | Trang chủ: home, featured/suggested/seasonal, templates, recommendations khi đăng nhập |
| /explore | Khám phá: places, filters, Geoapify search/autocomplete, map |
| /destinations/[slug] | Chi tiết địa điểm nội bộ / place guide |
| /destinations/external/[provider]/[externalId] | Chi tiết Geoapify |
| /itinerary-templates, /itinerary-templates/[slug] | Danh sách/chi tiết lịch trình mẫu |
| /ai-planner | Candidates, AI proposal, preview, save |
| /weather | Open-Meteo current/hourly/7-day forecast; Geoapify autocomplete hiện có để chọn tọa độ |
| /hotels, /restaurants | Tra cứu Geoapify theo khu vực; chỉ hiển thị tên, địa chỉ, giờ mở cửa và liên hệ khi nguồn trả về |
| /about, /support, /contact, /terms, /privacy, /photo-credits | Trang thông tin |

### Auth
/login, /register, /forgot-password, /reset-password, /resend-verification, /verify-email. API auth register/login/refresh/logout/forgot/reset/resend/verify. Giữ validation, loading/busy, error, success. Email phụ thuộc V005.3.

### Private
| Route | Màn hình / API |
|---|---|
| /profile, /profile/edit | Hồ sơ: /api/v1/me |
| /profile/change-password | Đổi mật khẩu |
| /profile/sessions | Sessions và thu hồi |
| /settings | Notification preferences; email hiện tắt |
| /trips | Danh sách chuyến đi |
| /trips/create | Wizard regions/templates/interests/places |
| /trips/[id], /trips/[id]/edit | Chi tiết, activities, companions, saved places, map/routing, sửa trip |
| /favorites, /travel-history | Placeholder chưa có API |

## API groups
- Auth: /api/v1/auth/*
- Catalog: /api/v1/home, /places, /places/filters, /places/{key}/guide, /travel-interests, /destinations/{featured,suggested,seasonal}, /itinerary-templates*, /recommendations/personalized
- Geoapify: /api/v1/places/autocomplete, /external/search, /external/details; POST /destination có ghi vùng dùng chung.
- AI: /api/v1/ai-planner/candidates, /proposals, /proposals/{id}/save.
- User: /api/v1/me, interests, sessions, notification preferences.
- Trips: /api/v1/trips và subroutes cho days, activities, companions, saved places, map, route, archive/delete/email-confirmation.
- Health: /api/health, /actuator/health.

## Components dùng chung
- src/components/TripUI.tsx: responsive container, controls, actions, dialogs/toast, empty states.
- src/components/Typography.tsx: typography và fonts.
- src/navigation/AppShell.tsx, src/navigation/routes.ts: shell và navigation responsive.
- src/features/catalog/EditorialUI.tsx: cards, headings, status/loading/retry.
- src/features/auth/ui.tsx, useSession.ts: auth UI và session.
- src/features/trips/TripControls.tsx: fields/chips/dates/errors.
- src/features/maps/MapSurface*, MapCanvas.tsx: map và lỗi tile.

## Logic nghiệp vụ cần giữ
1. Browse public dùng anonymous; trip/AI/profile cần USER session.
2. Giữ refresh/session/logout/revoke và safe-return.
3. Giữ validation wizard cho điểm đến/ngày/party size/ngân sách/title; giữ draft khi API lỗi.
4. AI chỉ xếp candidate IDs backend cung cấp; giữ ngày liên tục, khung giờ, route matrix, xử lý timeout/rate limit/output sai.
5. Phân biệt địa điểm TripMind và Geoapify; giữ attribution và verify external ID.
6. Giữ quyền sở hữu trip, thứ tự activities, version/conflict và map stale handling.
7. Không bật email tự động khi migration pending; cài đặt chăm sóc phải opt-in.
8. Giữ loading/error/empty/success, retry, accessibility, responsive, reduced-motion và map fallback.

## Baseline kiểm thử
Health 200; home 200; featured 6; seasonal 3; suggested 6; curated templates 8; autocomplete 5; places query 5. AI/save trip chưa được kiểm thử end-to-end do chưa có session test.

Sprint fix: lỗi AI candidates do gọi `pollFirstEntry()` trên `LinkedHashMap` đã được sửa; backend unit/security suite đạt. Ngân sách nhận tổng chuyến tùy chọn, không tính lại theo người/ngày và không ép các mức gợi ý. Interest IDs được phép tối đa 100 trong DTO request.

## Màn hình đã redesign

- `/`: cinematic hero có 2 ảnh được ghi nguồn, tìm kiếm Geoapify, gallery điểm nổi bật và mùa vụ dùng API hiện có. Số lượng hiện quan sát được: 12 điểm nổi bật và 3 gợi ý tháng 12; không tạo hoặc lặp bản ghi để lấp đầy carousel.
- `/explore`: banner tràn chiều ngang; tìm kiếm submit tra cả danh mục TripMind và kết quả Geoapify, giữ filter/map.
- `/ai-planner`: hero full-bleed mới; giữ wizard, validation, candidate IDs, preview và save. Ngân sách toàn chuyến bằng VND là tùy chọn, cho nhập số tùy ý trong giới hạn; không preset/default. Save/Gemini chưa E2E-verified trong lượt này.
- `/trips/[id]`: cover và hero full-width; giữ tabs, cập nhật, archive/delete, map và activities.
- `/weather`: hero full-width; forecast Open-Meteo, Geoapify autocomplete, loading, timeout, retry và attribution.
- `/trips`: hero full-width; giữ filters, sort, paging, detail/edit.
- `/hotels`, `/restaurants`: tìm địa điểm Geoapify sau khi nhập và submit khu vực; không tạo giá, rating hay tình trạng đặt phòng giả.

Kiểm thử cập nhật 14/12/2026: TypeScript PASS, 7 weather unit tests PASS, Expo Web export PASS; backend 23 PASS, 27 database tests SKIPPED, 0 failure/error. Home desktop được kiểm tra trực tiếp; coverflow arrow đổi được điểm đến trung tâm. Geoapify rate-limit được thấy ở gợi ý khách sạn/nhà hàng. Chưa kiểm tra mobile, gọi Gemini, ghi chuyến đi, gửi email hoặc chạy migration. Be Vietnam Pro là font duy nhất trong font bundle; Playfair Display đã được gỡ.

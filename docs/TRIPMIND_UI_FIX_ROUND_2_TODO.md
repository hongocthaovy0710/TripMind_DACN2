# TripMind — UI Fix Round 2

Ngày cập nhật: 14/12/2026

Không chạy migration, không ghi dữ liệu Supabase, không import dữ liệu, không gửi email và không gọi Gemini/Geoapify live trong lượt này. `[x]` chỉ dùng cho phần đã kiểm tra bằng source/test; checklist nghiệm thu browser vẫn để mở khi chưa chụp được màn hình thật.

## R2-01 — Hero trang chủ · P0 · IMPLEMENTED · [ ]

- [x] Giữ đúng ảnh số 1 là `catalog/ha-long.jpg` (Vịnh Hạ Long) và dùng ảnh số 2 `trang-an-hero.jpg` (Tràng An) như người dùng vừa chọn.
- [x] Bỏ ảnh catalog Tràng An có cầu/thuyền khỏi carousel; carousel chỉ còn Hạ Long và Tràng An, giữ autoplay/điều khiển, credit Hạ Long và nhãn `Ảnh minh họa AI` cho Tràng An.
- [ ] Kiểm tra chuyển ảnh/autoplay trực tiếp trên browser và lưu screenshot.
- **Nguyên nhân:** ảnh artwork Hà Giang có người đeo balo bị đưa nhầm vào hero.
- **Giải pháp:** dùng đúng hai asset được chọn; ảnh minh họa AI được ghi nhãn rõ ràng, ảnh Hạ Long giữ attribution.
- **File:** `frontend-user/src/pages/Home/HomePage.tsx`, `frontend-user/src/features/catalog/catalogPhotos.ts`, `frontend-user/src/assets/catalog/ha-long.jpg`, `frontend-user/src/assets/trang-an-hero.jpg`, `IMAGE_ASSET_INVENTORY.md`.
- **Kiểm thử:** đã đối chiếu ảnh 2 với asset `trang-an-hero.jpg`; `npm run typecheck` và `npm run build` đều PASS sau khi thay ảnh. Browser screenshot sau thay đổi chưa thực hiện được.
- **Blocker:** browser automation host không khả dụng; dừng trước khi chuyển tab Brave do phát hiện thao tác người dùng.

## R2-02 — Coverflow điểm đến · P0 · IMPLEMENTED · [ ]

- [x] Mũi tên là control riêng hai bên stage; card giữ autoplay, dots, thao tác swipe và chọn card.
- [x] Stage mở overflow, card giữa lớn hơn card bên cạnh; nội dung ảnh dùng resolver chung.
- [ ] Kiểm tra card hai bên không che chữ/không làm tràn ngang ở 1920, 1440, 1280, 1024, 768 và 390px.
- **Nguyên nhân:** nút điều khiển và vùng clip trước đây bó hẹp carousel.
- **Giải pháp:** nới stage theo chiều ngang, tách mũi tên khỏi vùng card và giữ giới hạn trong viewport.
- **File:** `frontend-user/src/pages/Home/HomePage.tsx`, `frontend-user/src/features/catalog/DestinationImage.tsx`.
- **Kiểm thử:** Typecheck/export đạt; chưa có browser screenshot hoặc kiểm tra tương tác.
- **Blocker:** như R2-01.

## R2-03 — Layout responsive toàn website · P0 · IMPLEMENTED · [ ]

- [x] `ResponsiveContainer` dùng gutter theo viewport: mobile 16px, tablet 20px, desktop 24–48px và màn rất rộng 64px; bỏ max-width chung 1440px.
- [x] Các form, modal, ô tìm kiếm và đoạn nội dung vẫn giữ giới hạn riêng khi cần đọc/nhập liệu.
- [ ] Browser audit đủ sáu viewport, gồm overflow ngang, chữ/card bị cắt và khoảng trắng hai bên.
- **Nguyên nhân:** wrapper dùng max-width toàn cục khiến dashboard và gallery quá hẹp.
- **Giải pháp:** chuẩn hóa gutter toàn cục và giữ full-bleed riêng cho hero.
- **File:** `frontend-user/src/components/TripUI.tsx`, `frontend-user/src/navigation/AppShell.tsx`, các page đang dùng `ResponsiveContainer`.
- **Kiểm thử:** Typecheck/export đạt; visual audit theo ma trận chưa chạy.
- **Blocker:** browser automation không khả dụng.

## R2-04 — Pagination và dữ liệu toàn cầu · P1 · BLOCKED · [ ]

- [x] Trang Explore chọn 1–5 cột theo chiều rộng và gửi page size bằng 4 hàng; dùng `totalPages` từ API.
- [x] Repository đếm trên bộ lọc trước pagination; ảnh là `LEFT JOIN LATERAL`, nên thiếu ảnh không làm hụt trang. Geoapify search nằm ngoài pagination của catalog.
- [ ] Đọc lại response `totalElements/totalPages/page/size` từ backend đang chạy.
- [ ] Bổ sung dữ liệu quốc tế đã kiểm chứng và seasonal reasons cho đủ quốc gia/tháng; không tạo số liệu hoặc nhập hàng loạt khi chưa duyệt.
- **Nguyên nhân:** catalog seed hiện tại chỉ có dữ liệu biên tập Việt Nam; V005.2 chỉ cấp quyền tạo region/country ổn định, không seed hàng loạt quốc tế.
- **Giải pháp:** dùng tìm kiếm Geoapify động cho địa điểm ngoài catalog; sửa page size theo grid.
- **File:** `frontend-user/src/pages/ExplorePage.tsx`, `backend/src/main/java/com/travelplanner/user/repository/EditorialCatalogRepository.java`, `backend/src/main/resources/db/seed/phase05_vietnam_catalog.sql`.
- **Kiểm thử:** logic được rà soát source; chưa gọi API/backend live.
- **Dữ liệu đã xác minh trong source:** 1 quốc gia được seed (Việt Nam), 12 điểm tham quan biên tập, 12 ảnh catalog địa phương. Đây không phải số đếm hiện thời của Supabase; database không được truy vấn trong lượt này.
- **Blocker:** thêm 30–50 quốc gia/500–1.000 điểm cần nguồn, license review, import có dry-run và duyệt riêng; không import vào project.

## R2-05 — Destination Image Resolver · P0 · BLOCKED · [ ]

- [x] Ưu tiên URL ảnh đã lưu, ảnh catalog khớp địa danh, rồi ảnh Wikimedia exact match; kiểm tra HTTPS/license, cache dương/âm, throttle, timeout và fallback khi URL hỏng.
- [x] Nếu không có ảnh exact, có thể dùng ảnh bài viết quốc gia khớp đúng quốc gia và gắn nhãn rõ “Ảnh minh họa khu vực”. Không lấy ảnh quốc gia khác.
- [x] Dùng chung cho destination cards/editorial, Geoapify Explore, AI preview, trip cards/detail hero/activity, khách sạn/nhà hàng và map fallback.
- [ ] Kiểm tra live Wikimedia/API, URL lỗi, cache reload và chuyến đi Paris/Tokyo/chuyến cũ chưa có ảnh.
- [ ] Cung cấp ảnh cho mọi địa điểm toàn cầu kể cả khi nguồn ảnh không khả dụng.
- **Nguyên nhân:** ảnh trước đây hardcode một số thành phố; trip chưa có cover rơi về nền trơn.
- **Giải pháp:** resolver mới trong `DestinationImage.tsx`; không lấy tên chuyến đi tự đặt làm truy vấn ảnh.
- **File:** `frontend-user/src/features/catalog/DestinationImage.tsx`, `EditorialUI.tsx`, `HomePage.tsx`, `ExplorePage.tsx`, `MyTrips.tsx`, `TripDetail.tsx`, `PlannerPage.tsx`, `MapCanvas.tsx`, `TripMap.tsx`.
- **Kiểm thử:** typecheck/export đạt. Chưa kiểm tra response ảnh live; khi mọi nguồn hợp lệ thất bại, component hiện thông báo có thiết kế thay vì ảnh không liên quan.
- **Blocker:** không thể đảm bảo ảnh thật cho mọi địa danh khi Wikimedia không có ảnh có license hoặc không truy cập được; muốn bảo đảm cần một kho ảnh đã kiểm duyệt.

## R2-06 — Bản đồ và fallback ảnh · P0 · BLOCKED · [ ]

- [x] Giữ MapLibre thật làm chế độ chính; lỗi tile/map, thiếu tọa độ hoặc thiếu key chuyển sang ảnh điểm đến, thông báo, thử lại và link chỉ đường.
- [x] `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` hiện **thiếu hoặc rỗng** trong `frontend-user/.env.local` (chỉ kiểm tra trạng thái, không in giá trị).
- [ ] Xác nhận tile, marker, ngày, tọa độ, route và timeout với browser/backend live.
- **Nguyên nhân:** key bản đồ frontend rỗng nên không có căn cứ xác nhận tile Geoapify hoạt động.
- **Giải pháp:** fallback ảnh không giả làm bản đồ; có link chỉ đường và thông báo map tạm không khả dụng.
- **File:** `frontend-user/src/features/maps/MapCanvas.tsx`, `MapSurface.web.tsx`, `TripMap.tsx`, `mapStyle.ts`, `DestinationImage.tsx`, `frontend-user/.env.local` (không sửa).
- **Kiểm thử:** static code, TypeScript và web export đạt; chưa thực hiện request map.
- **Blocker:** cần key map hợp lệ trong file local nếu muốn thử map thật; không phát sinh request/quota trong lượt này.

## R2-07 — Yêu thích, đã tham quan và tiến độ · P1 · BLOCKED · [ ]

- [x] Nút đã tham quan dùng trạng thái activity `DONE` hiện có, cập nhật lạc quan và hoàn tác nếu API báo lỗi; progress lấy số activity DONE/tổng activity.
- [ ] Tích hợp favorite API và xác nhận trạng thái tồn tại sau reload/đăng nhập.
- [ ] Kiểm tra `place_visits`/quyền DB trên schema đang chạy.
- **Nguyên nhân:** migration `V010__reviews_favorites_and_visits.sql` định nghĩa `favorite_places` và `place_visits`, nhưng theo lần `flyway:info` gần nhất trong hội thoại DB đang ở 005.2; 006–010 ở Above Target. Không xác minh lại trực tiếp trong lượt này.
- **Giải pháp:** không tạo bảng/endpoint giả; trạng thái visit theo activity dùng API đã có. Favorite báo rõ là chưa lưu được.
- **File:** `frontend-user/src/features/trips/TripDetail.tsx`, `frontend-user/src/services/trips.ts`, `backend/src/main/resources/db/migration/V010__reviews_favorites_and_visits.sql`.
- **Kiểm thử:** unit test planner không bao phủ persistence; chưa gọi trip API live.
- **Blocker:** không chạy V010 theo phạm vi được phép; favorite còn cần endpoint và duyệt migration. `V005.3` cũng chưa được chạy theo hướng dẫn trước.

## R2-08 — Trip Dashboard · P0 · BLOCKED · [ ]

- [x] Overview mặc định là một màn hình cuộn: cột trái lịch trình/bản đồ; cột phải tiến độ, overview mục tiêu, gợi ý khách sạn/ăn uống từ Geoapify, ghi chú và hành động quản lý.
- [x] Desktop dùng hai cột gần tỷ lệ 65/35; mobile về một cột. Hero full-width có nút quay lại, ngày, số người, trạng thái và chỉnh sửa.
- [ ] Kiểm tra trực tiếp trip cũ/new Tokyo/Paris, hotel/food và map fallback.
- [ ] Expense breakdown/chi phí thực tế, booking provider, PDF và share chưa có API khả dụng; chưa có thông báo thành công giả.
- **Nguyên nhân:** nội dung trước đây phân tán trong tab, hero thiếu ảnh và metadata bị lặp.
- **Giải pháp:** dashboard overview một trang; ngân sách được ghi là mục tiêu dự kiến, không hiện chi phí thực tế/báo giá không có nguồn.
- **File:** `frontend-user/src/features/trips/TripDetail.tsx`, `MyTrips.tsx`, `TripMap.tsx`, `DestinationImage.tsx`.
- **Kiểm thử:** typecheck/export đạt; chưa kiểm tra bằng tài khoản trình duyệt.
- **Blocker:** backend không chạy trong lượt này; booking, expenses, PDF/share chưa được hỗ trợ bởi API hiện có.

## R2-09 — AI itinerary preview và chống lặp · P0 · BLOCKED · [ ]

- [x] Preview hiển thị accordion theo ngày, timeline, sắp xếp theo giờ, card có ảnh, mô tả ngắn và link bản đồ; ảnh dùng resolver chung.
- [x] Collector chuẩn hóa Unicode/diacritics, dấu câu và biến thể Tour/Tower Bắc/Nam; truy vấn catalog đến 3× candidate target (12–70) để bù bản ghi trùng.
- [x] Unit test chuẩn hóa tên: 3/3 pass; `GeminiAiProviderTest` 3/3 pass.
- [ ] Kiểm tra Gemini live dùng quota hiện có, tạo lịch trình thực và lưu/xem lại trên DB.
- **Nguyên nhân:** biến thể cùng địa danh có thể thành nhiều ứng viên; preview thiếu ảnh và timeline trực quan.
- **Giải pháp:** normalize key theo tên; không gộp hai địa điểm khác tên chỉ vì cùng hướng; dựng activity card ảnh/timeline.
- **File:** `backend/src/main/java/com/travelplanner/user/service/planner/PlannerCandidateCollector.java`, `backend/src/test/java/com/travelplanner/user/service/planner/PlannerCandidateCollectorTest.java`, `frontend-user/src/features/planner/PlannerPage.tsx`, `DestinationImage.tsx`.
- **Kiểm thử:** backend suite đạt 26 pass, 27 skip, 0 fail; frontend typecheck/export đạt. Chưa gọi Gemini live hoặc ghi trip.
- **Blocker:** cần DB/runtime và tài khoản test đang được phép sử dụng; icon favorite/visited trên bản preview chưa lưu trước khi trip được tạo.

## R2-10 — Hero chi tiết chuyến đi · P0 · IMPLEMENTED · [ ]

- [x] Bỏ hàng back button riêng; chuyển nút vào góc trên bên trái hero.
- [x] Hero ảnh full-width cao 380px, gradient, tên trip, vùng, ngày, số ngày/đêm, số người, trạng thái và nút chỉnh sửa.
- [x] Bỏ card overview lớn lặp metadata; dùng module ngắn trong dashboard bên phải.
- [ ] Kiểm tra Paris/Tokyo và mobile trực tiếp.
- **Nguyên nhân:** hero rơi về nền màu và nút quay lại đẩy hero xuống.
- **Giải pháp:** hero dùng `DestinationImage`; back control nằm trong hero; không lặp lại overview.
- **File:** `frontend-user/src/features/trips/TripDetail.tsx`, `DestinationImage.tsx`.
- **Kiểm thử:** typecheck/export đạt; browser check chưa thực hiện.
- **Blocker:** browser automation host không khả dụng và không thể mở DB trip trong lượt này.

## Kiểm thử và nghiệm thu

- [x] `npm run typecheck` — PASS.
- [x] `npm run build` — Expo Web export PASS.
- [x] `npm run test:weather` — 7/7 PASS.
- [x] `mvn -Dtest=PlannerCandidateCollectorTest test` — 3/3 PASS.
- [x] `mvn test` — 53 tests, 26 PASS, 27 SKIPPED, 0 FAIL. Nhóm bị skip cần PostgreSQL/Supabase hoặc cấu hình test tích hợp.
- [ ] Browser screenshots: homepage, recommendation/season, Explore, My Trips, AI preview, Paris/Tokyo, map và mobile.
- [ ] Viewports: 1920, 1440, 1280, 1024, 768 và 390px; kiểm tra horizontal overflow.
- [ ] Live API/DB, Gemini, Geoapify tile, persistence, favorite/visit reload và trip cũ.
- **Lý do thiếu screenshot/live test:** browser host báo unavailable; Brave báo có thao tác người dùng. Backend không lắng nghe ở 8080 khi kiểm tra; Expo preview dừng lại sau khi thử khởi chạy. Không migration, không DB write.

## Trạng thái kết thúc

Vòng 2 đã có code cho layout, carousel, resolver, map fallback, dashboard, trip hero và AI timeline. Chưa thể đánh dấu giai đoạn này hoàn tất: thiếu screenshot nghiệm thu browser, DB/API live và favorite migration/API; catalog biên tập vẫn chỉ có dữ liệu Việt Nam. Không chạy bất kỳ migration nào trong lượt này.

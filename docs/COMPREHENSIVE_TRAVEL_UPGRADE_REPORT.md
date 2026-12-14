# Báo cáo nâng cấp dữ liệu, ảnh, bản đồ và AI Planner

**Ngày:** 14/12/2026  
**Phạm vi:** rà soát và cập nhật source TripMind User theo prompt nâng cấp du lịch. Không ghi database, không chạy migration, không gửi email, không gọi Gemini/Geoapify live.

## Tóm tắt trạng thái

| Hạng mục | Trạng thái | Kết quả |
|---|---|---|
| Hình ảnh điểm đến | PASS phần giao diện | Dùng chung `DestinationImage`: ảnh đã có → tra cứu Wikipedia/Wikimedia chính xác → ảnh minh họa AI có nhãn. Không để khung ảnh rỗng. |
| Bản đồ | BLOCKED để xác nhận live | MapLibre/Geoapify đã có trong source. `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` đang trống trong `frontend-user/.env.local`, nên tile map tương tác không thể hoạt động cho đến khi thêm public key hợp lệ. Các màn có fallback vẫn hiện ảnh, trạng thái thật và link chỉ đường. |
| AI Planner điểm gợi ý | PASS ở source; live chưa xác nhận | Bỏ cap cứng 8. Collector nhắm 12–70 kết quả theo số ngày/nhịp độ; số thực tế phụ thuộc dữ liệu và quota. Hỗ trợ 1–7 ngày và tối đa 3/5/7 điểm mỗi ngày. |
| Lịch trình đề xuất | PARTIAL | Trang chủ dùng lịch trình mẫu đã publish từ database. Không tạo mẫu giả; số card phụ thuộc dữ liệu hiện có. |
| Gợi ý mùa | PARTIAL | Đã có tự chuyển tháng sau 3 giây, cache 6 giờ, dừng khi tương tác/hover/focus/tab ẩn và tôn trọng reduced motion. Chưa thêm địa điểm mùa vào database vì chưa có bộ dữ liệu đủ nguồn để xác minh. |
| Xem trước AI | PARTIAL | Có timeline theo ngày, ảnh, giờ, chặng di chuyển, bản đồ marker, tóm tắt 70/30 và gợi ý Geoapify về lưu trú/ăn uống/vui chơi. Giá và đánh giá không có nguồn nên được ghi là chưa cập nhật. Thay đổi chi tiết từng hoạt động vẫn thực hiện sau khi lưu tại trang chuyến đi. |
| Tiến độ tham quan | PASS phần logic hiện có | Đếm điểm có liên kết place, loại các mục `SKIPPED`; trạng thái `DONE` vẫn lưu qua API chuyến đi. Yêu thích cá nhân vẫn chờ API/schema khả dụng. |
| Database/Migration | KHÔNG THAY ĐỔI | Không kết nối database, không migration, seed, sửa Flyway history hoặc thay dữ liệu. Trạng thái gần nhất do người dùng cung cấp là 005.2; 005.3 pending và 006–010 chưa áp dụng. |
| Kiểm thử | PASS có giới hạn | Frontend typecheck/build đạt; weather 7/7; backend 55 test, 28 pass, 0 fail, 27 skip. Test bị skip cần PostgreSQL/Supabase tích hợp. |

## Nguyên nhân gốc

### Ảnh

- Nhiều record trong catalog không có `imageUrl`; Geoapify Places cũng không trả ảnh trong DTO hiện tại.
- Các màn hình từng dùng placeholder cục bộ hoặc chỉ lấy ảnh đã lưu. Ảnh ngoài chưa có cơ chế chung để tra cứu theo tên và tọa độ.
- Bộ ảnh catalog khớp gần đúng có thể gán nhầm ảnh của thành phố khác. Resolver hiện chỉ dùng ảnh catalog khi tên đã chuẩn hóa khớp chính xác; nếu không, tìm trang Wikipedia phù hợp và kiểm tra tọa độ khi có.
- Wikimedia/Wikipedia không tìm được ảnh xác minh thì dùng ảnh minh họa TripMind, hiển thị nhãn “Ảnh minh họa du lịch”, không nhận đó là ảnh thật của địa danh.

### Bản đồ

- Source lấy tile key từ `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` và tải raster tiles Geoapify bằng MapLibre.
- Key này trống trong `frontend-user/.env.local`; vì vậy MapLibre chưa thể tải tile. Kiểm tra này chỉ đọc trạng thái có/không, không đọc hay in key bí mật.
- Backend có biến `GEOAPIFY_API_KEY` riêng cho Places/routing. Không được đưa server key đó vào frontend bundle.
- Các màn Khám phá, chi tiết địa điểm, preview AI và chuyến đi có thông báo/fallback rõ ràng. Khi thiếu key, fallback là ảnh và link chỉ đường; nó không giả làm bản đồ tương tác.

### Giới hạn AI Planner

- Trước đó collector, DTO và luồng chọn/generate bị chặn ở 8 điểm.
- Backend giờ tính mục tiêu ứng viên theo thời lượng/nhịp độ, tăng Geoapify result limit lên 70, và giới hạn số điểm được đưa vào lịch theo sức chứa 3/5/7 mỗi ngày.
- Gemini chỉ xếp thứ tự và phân ngày. Sau đó backend hỏi ma trận đường Geoapify cho các chặng liền kề, kiểm tra giới hạn thời gian/đoạn đường, rồi mới tạo preview. Ở giới hạn 7 ngày × 7 điểm/ngày, ma trận cần tối đa 252 ô route trong ngân sách cục bộ 300 ô/ngày.
- Kết quả 12–70 là mục tiêu truy vấn, không đảm bảo đủ nếu catalog/Geoapify không có đủ điểm phù hợp. Không nhân bản địa điểm.

## Thay đổi source

- `frontend-user/src/features/catalog/DestinationImage.tsx`: fallback ảnh lập tức, tra cứu Wikipedia/Wikimedia có cache tích cực 7 ngày/âm 6 giờ, timeout, hàng đợi giới hạn tần suất, kiểm tra tên chính xác/tọa độ, attribution và giấy phép.
- `frontend-user/src/features/catalog/TravelSuggestions.tsx`: component dùng chung cho gợi ý Geoapify (lưu trú, ăn uống, vui chơi), ảnh, chỉ đường và cache 10 phút; không tự đặt giá/rating.
- `frontend-user/src/features/catalog/PlaceDetails.tsx`: trang địa điểm Geoapify dùng ảnh resolver thay cho placeholder.
- `frontend-user/src/features/maps/ExploreResultsMap.tsx`, `MapCanvas.tsx`, `PlaceMap.tsx`: fallback ảnh/điểm đến và chỉ đường khi thiếu tile key hoặc điểm tọa độ; thông báo vẫn nêu rõ trạng thái bản đồ.
- `frontend-user/src/features/planner/PlannerPage.tsx`: danh sách điểm có tìm kiếm/lọc/chọn hàng loạt, ảnh, map links, hỗ trợ tối đa 7 ngày, preview timeline và bản đồ marker, module tóm tắt/ngân sách minh bạch, dùng chung gợi ý Geoapify.
- `frontend-user/src/features/trips/TripDetail.tsx`: dùng chung gợi ý Geoapify và tiến độ chỉ đếm điểm hợp lệ chưa bị bỏ qua.
- `frontend-user/src/pages/Home/HomePage.tsx`: tự chuyển tháng có cache, nút dừng/tiếp tục, reduced-motion, tạm dừng khi người dùng tương tác; section “Lịch trình đề xuất” lấy mẫu đã publish.
- `frontend-user/.env.example`: mô tả map key frontend là public và cần giới hạn domain.
- `backend/src/main/java/com/travelplanner/user/service/planner/PlannerCandidateCollector.java`, `AiPlannerService.java`, `PlannerRequests.java`, `GeoapifyClient.java`: mở rộng số ngày/ứng viên/điểm chọn, lọc ứng viên theo nhóm du lịch và tính route sau khi AI xếp lịch.
- Test: cập nhật `PlannerCandidateCollectorTest`, `GeminiAiProviderTest`, `GeoapifyClientTest` theo hợp đồng mới; sửa `List.getFirst()` trong test để chạy được với JDK tương thích.

## Dữ liệu, migrations và tính năng còn chặn

- Chưa thêm seasonal data: endpoint vẫn lấy các địa điểm đã biên tập trong database; hiện mỗi tháng chỉ có một số ít gợi ý. Không tự tạo 12–20 hàng/tháng khi chưa xác minh mùa, tọa độ, nội dung và nguồn. Cần chuẩn bị một bộ seed review riêng rồi mới xin phép áp dụng.
- Chưa backfill tọa độ vào Supabase. Danh sách địa điểm mới từ Geoapify cần có tọa độ hợp lệ; record cũ thiếu tọa độ vẫn có thể không xuất hiện thành marker.
- Chưa thêm lịch trình mẫu giả. Carousel chỉ có số lượng record published hiện có; các thuộc tính như giá, phong cách, tổng số hoạt động không được API template cung cấp nên UI không tự dựng số liệu.
- Favorites chưa có endpoint User khả dụng trong source hiện tại. Migration V010 có schema yêu thích/visit nhưng chưa được áp dụng theo trạng thái gần nhất người dùng cung cấp. Không báo yêu thích đã được lưu.
- Budget Planner hiển thị ngân sách do người dùng đặt và các khoản chưa có giá; không giả lập giá khách sạn, vé, bữa ăn hay đặt xe.
- Chưa thay đổi bất kỳ migration nào; lần này không chạy Flyway và không đọc/ghi database.

## API và biến môi trường

- Geoapify backend: Places, autocomplete, details và route matrix dùng `GEOAPIFY_API_KEY` trong backend; kiểm tra biến trong `backend/.env` chỉ ở dạng có/không. Chưa gọi API live trong lượt này.
- Geoapify map tiles: **còn thiếu** `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` trong `frontend-user/.env.local`. Tạo một key riêng cho map tiles, giới hạn referrer/origin theo localhost và domain deploy. Key `EXPO_PUBLIC_` sẽ nằm trong bundle; không dùng server secret.
- Gemini: `GEMINI_API_KEY` có trong `backend/.env` theo kiểm tra có/không; không gọi Gemini trong lượt này, không kiểm tra quota hoặc phát sinh usage.
- Weather: dùng Open-Meteo không cần key; chỉ unit test bộ xử lý/timeout, chưa gọi forecast live trong lượt này.
- Ảnh: Wikipedia API/Wikimedia là nguồn tìm kiếm không dùng key; ảnh local catalog và ảnh minh họa được bundle trong app.
- SMTP: các biến SMTP có trong `backend/.env` theo kiểm tra có/không; runtime `.env.runtime` không đọc được trong sandbox. Không gửi email và không thay `EMAIL_NOTIFICATIONS_ENABLED`.

## Kiểm thử

- `frontend-user`: `npm run typecheck` — PASS.
- `frontend-user`: `npm run build` — PASS, Expo Web export thành công.
- `frontend-user`: `npm run test:weather` — PASS, 7/7.
- `backend`: `mvn -q test` — PASS; 55 test, 28 pass, 0 failure/error, 27 skip. Các integration test bị skip phụ thuộc PostgreSQL/Supabase; không coi đây là xác nhận live database.
- Chưa xác nhận trực tiếp trên trình duyệt các breakpoint 1920/1440/1280/1024/768/390px, map tile HTTP status, console, đăng nhập, lưu trip, Gemini, Geoapify hay SMTP. Không phát sinh dữ liệu/email/API request live trong lượt này.

## Thao tác cần làm để hiện bản đồ tương tác

1. Trong Geoapify Dashboard, tạo hoặc chọn key có quyền map tiles và đặt allowed origin/referrer phù hợp.
2. Mở `frontend-user/.env.local`, thêm `EXPO_PUBLIC_GEOAPIFY_MAP_KEY=<public-map-key>`; không gửi key qua chat và không dán backend API key vào file này.
3. Nếu frontend chạy ở `localhost:8082`, thêm origin đó trong phần restriction; đồng thời cho phép `http://localhost:8082` trong `CORS_ALLOWED_ORIGINS` backend.
4. Dừng Expo, khởi động lại Metro với `npx expo start --web --clear` để biến môi trường được bundle lại. Kiểm tra Network tab xem request tile trả 2xx.

## Chạy ứng dụng

**PowerShell** — dùng script đã có để xác thực runtime riêng, chạy profile `supabase-runtime`, đợi health rồi mới chạy Expo; script không chạy migration:

```powershell
Set-Location D:\TripMind_DACN2
.\start-dev.ps1
```

Nếu chạy hai terminal riêng:

```cmd
cd /d D:\TripMind_DACN2\backend
mvn.cmd "-Dspring-boot.run.profiles=supabase-runtime" spring-boot:run
```

```cmd
cd /d D:\TripMind_DACN2\frontend-user
npm.cmd run web -- --port 8081
```

Mở `http://localhost:8081`. Nếu cổng đã bận, dừng process cũ hoặc chọn một cổng khác rồi cập nhật CORS/origin tương ứng. Không chạy Flyway từ lệnh khởi động.

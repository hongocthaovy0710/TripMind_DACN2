# TripMind — UI/UX Redesign V2

## Trạng thái

Đã triển khai các thay đổi giao diện ưu tiên cho Homepage, Explore, AI Planner, Trip Detail, Weather và My Trips. Các trang Hotels và Restaurants hiện có form tìm địa điểm theo khu vực. Không thay đổi Admin, database, migration, email automation hay nghiệp vụ lưu chuyến đi.

## Những phần đã đổi

- Homepage: hero tràn khung luân phiên giữa hai ảnh Tràng An và Vịnh Hạ Long, chuyển cảnh nhẹ, zoom ảnh chậm, điều khiển trước/sau/tạm dừng, chỉ preload slide kế tiếp. Thanh điều hướng trong suốt trên hero và chuyển về nền sáng sau khi cuộn theo cơ chế AppShell sẵn có.
- Homepage: tìm kiếm điểm đến toàn cầu dùng Geoapify autocomplete có debounce, giới hạn 5 gợi ý và attribution. Chọn gợi ý/submit mở Explore với query.
- Homepage: điểm nổi bật và gợi ý theo tháng dùng gallery thẻ đồng nhất, có điều khiển cuộn; mặc định tháng theo múi giờ Việt Nam.
- Explore: banner ảnh tràn toàn chiều ngang; submit query hiển thị kết quả danh mục TripMind và tìm kiếm Geoapify song song.
- AI Planner, Weather, My Trips, Trip Detail, Hotels, Restaurants: hero/background tràn chiều ngang; nội dung bên trong vẫn theo `ResponsiveContainer`.
- Hotels/Restaurants: tra cứu Geoapify theo tên thành phố/khu vực; chỉ hiển thị trường có trong response.
- Shared control: thêm CSS transition ngắn cho hover/focus state trên Web.

## Kiểm tra

- `npm run typecheck` — PASS.
- `npm run build` (`expo export --platform web`) — PASS.
- Trình duyệt automation host — BLOCKED: host không khả dụng trong phiên. Không chụp được màn hình 1440 px/390 px.
- Live Geoapify, Weather, đăng nhập, Gemini, database và lưu trip — chưa gọi trong lượt V2; không phát sinh request external hoặc ghi dữ liệu từ kiểm tra này.

## Giới hạn còn lại

- Cần xem trực tiếp ở desktop/mobile để tinh chỉnh crop, chiều cao, menu và dropdown theo kích thước thật.
- Hotels/Restaurants đã nối endpoint `external/search`, nhưng kết quả phụ thuộc Geoapify đang bật và backend có thể kết nối được.
- Danh mục TripMind là dữ liệu tuyển chọn riêng; kết quả toàn cầu hiển thị ở lớp Geoapify, không tự ghi vào danh mục dùng chung.

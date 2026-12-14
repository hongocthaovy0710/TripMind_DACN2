# Hotel and restaurant API report

## Routes

- `/hotels` dùng `LocalPlaceFinder` với category `HOTEL`.
- `/restaurants` dùng `LocalPlaceFinder` với category `FOOD`.
- Sau khi nhập và submit tên khu vực, frontend gọi `GET /api/v1/places/external/search` với `area`, `q=""`, `category` tương ứng.
- Backend Geoapify hiện geocode khu vực rồi tìm POI quanh tọa độ; Geoapify search giới hạn tối đa 12 kết quả theo code hiện tại.

## Fields shown

Chỉ dùng dữ liệu API trả về: tên, vùng, địa chỉ, giờ mở cửa, website. Chi tiết địa điểm giữ route Geoapify và attribution. Giao diện không tự đặt giá, xếp hạng, tình trạng phòng trống/đặt bàn hoặc ảnh khi nguồn không trả về.

## Safety and verification

- Chỉ gửi yêu cầu sau hành động tìm kiếm của người dùng; không tìm tự động khi mở trang.
- Không ghi DB, không gọi endpoint tạo destination.
- Typecheck và build Web PASS.
- Live API chưa được gọi trong lượt V2; cần backend/Geoapify được cấu hình để xác nhận kết quả ở máy chạy dự án.

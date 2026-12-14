# Global explore report

## Lý do Explore chỉ hiện khoảng 12 địa điểm

- `/api/v1/places` là danh mục TripMind nội bộ đã tuyển chọn, có bộ lọc và phân trang. Đây không phải cơ sở dữ liệu toàn thế giới.
- Frontend Explore dùng `PAGE_SIZE = 9` cho trang hiện tại; số item và `totalElements` do backend trả về. Nếu tổng chỉ khoảng 12, đó là tổng bản ghi phù hợp trong danh mục đang công khai, không phải giới hạn toàn cầu của ô tìm kiếm.
- Geoapify là nguồn ngoài riêng. Backend `GeoapifyClient` trả tối đa 12 kết quả cho mỗi lần external search; những kết quả này không được thêm vào bảng `places`.

## V2 behavior

- Home autocomplete gọi `/api/v1/places/autocomplete` sau 3 ký tự và debounce 450 ms.
- Submit từ Home truyền query sang `/explore?q=...`.
- Explore submit gọi danh mục nội bộ theo page/filter và Geoapify external search cùng query; kết quả Geoapify có thể xem dạng list hoặc map và có attribution.
- Autocomplete là read-only; không gọi `/api/v1/places/destination`, không tạo vùng chung và không ghi dữ liệu.
- Không gửi request cho mỗi phím gõ ở Explore external search; người dùng submit hoặc bấm nút tìm ngoài mới gọi.

## Scope / kiểm tra

Không seed hay mở rộng dữ liệu. Mã giao diện và service hiện có được nối lại; chưa gọi API live trong lượt V2. Số kết quả thực tế phụ thuộc backend, key/quota và khu vực Geoapify hỗ trợ.

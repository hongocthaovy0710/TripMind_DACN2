# Homepage redesign report

## Hero

- Full-bleed hero luân phiên giữa hai ảnh: Tràng An (ảnh minh họa AI có nhãn) và Vịnh Hạ Long (ảnh có giấy phép trong `catalogPhotos.ts`). Các ảnh Hà Giang, Đà Nẵng và Sa Pa đã bị loại khỏi carousel theo yêu cầu.
- Carousel tự chuyển mỗi 7 giây; crossfade 900 ms, zoom nhẹ trong cùng khoảng thời gian.
- Có nút trước/sau, chấm chọn slide và nút pause/play. Tôn trọng cài đặt reduced motion, dừng khi tab bị ẩn, preload một slide kế tiếp.
- Header trong suốt trên hero do AppShell quản lý; trở lại nền sáng khi cuộn khỏi hero.

## Tìm kiếm

- Ô tìm kiếm nổi ở chân hero, hỗ trợ bàn phím và tối đa 120 ký tự.
- Geoapify autocomplete bắt đầu sau 3 ký tự và debounce 450 ms; hiển thị tối đa 5 gợi ý cùng attribution.
- Submit hoặc chọn gợi ý điều hướng sang `/explore?q=...`; Explore gọi danh mục nội bộ và Geoapify.

## Gallery

- Điểm nổi bật dùng gallery ngang thẻ ảnh cùng tỉ lệ, tối đa 6 bản ghi API, có nút cuộn và snap.
- Gợi ý theo mùa dùng 12 tab ngang, mặc định tháng hiện tại theo `Asia/Ho_Chi_Minh`, cùng kiểu thẻ và fade-in khi đổi tháng.
- Nội dung thẻ đến từ API TripMind; khi danh mục rỗng/lỗi, component hiện trạng thái hiện có, không tạo điểm đến giả.

## Files

- `frontend-user/src/pages/Home/HomePage.tsx`
- `frontend-user/src/theme.ts`
- `frontend-user/src/components/TripUI.tsx`
- `frontend-user/src/navigation/AppShell.tsx` (dùng cơ chế trong suốt có sẵn)

## Kết quả kiểm tra

TypeScript PASS; Expo Web export PASS. Trình duyệt screenshot không kiểm tra được do browser host không khả dụng.

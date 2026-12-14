# Việc còn lại cho người chạy demo

Các bước backend auth/trip, Geoapify autocomplete/details, Gemini Tokyo/Paris, và lưu itinerary đã được kiểm tra live trên TripMind-DEV. Migration 005.2 đã áp dụng theo xác nhận của người dùng; không chạy lại. Không cần gửi secret qua chat.

## Khởi động

Tại thư mục gốc `D:\TripMind_DACN2`, mở PowerShell và chạy:

```powershell
.\start-dev.ps1
```

Script xác nhận `backend/.env` có các biến DB/JWT bắt buộc mà không in giá trị, sau đó dùng lại tiến trình lành mạnh hoặc bật backend/frontend. Nó không chạy Flyway. Mở `http://127.0.0.1:8081`; backend health ở `http://127.0.0.1:8080/actuator/health`. Log mới nằm trong `%TEMP%\TripMind-DEV-logs`.

## Kiểm tra giao diện bằng mắt

Mở trang trên Chrome/Edge, đăng nhập bằng tài khoản test mà bạn kiểm soát và thử tạo/xem itinerary. Kiểm tra các tab Console và Network khi phát sinh lỗi. Browser automation của lần audit không truy cập được browser host ổn định, vì vậy đây là bước duy nhất để xác nhận layout/render thực tế.

Không gửi ảnh chụp hoặc log có access token, cookie, URL chứa credential, API key hay password.

## Tính năng tùy chọn

- **SMTP/reset password:** API trả 202 để tránh dò tài khoản; việc gửi email đến inbox chưa được xác nhận. Chỉ cần cấu hình SMTP nếu muốn demo chức năng email.
- **Map tile/routing:** map trip API đã được gọi, nhưng chưa xác minh tuyến đường Geoapify hoặc tile bản đồ từ trình duyệt. Kiểm tra cấu hình map public riêng, giới hạn key theo origin nếu provider hỗ trợ.
- **Gemini/Geoapify:** người dùng xác nhận quota Free còn khả dụng/không gắn billing cho Gemini. Kiểm tra lại dashboard quota/rate-limit trước khi chạy thêm nhiều lượt.
- **Tính năng chưa hoàn thiện:** weather, hotel, restaurant, favorites, travel history, expenses, packing và reviews; xem `API_INVENTORY.md`. Không trình bày như tính năng chạy đầy đủ.

## Database và môi trường

- Dữ liệu audit `.invalid`, các trip thử nghiệm, và hai vùng dùng chung Tokyo/Paris được giữ nguyên; không xóa tự động.
- Các integration tests PostgreSQL cần DB biệt lập; không trỏ chúng vào database Supabase đang có dữ liệu.
- Migration 006–010 chưa được áp dụng và nằm ngoài phạm vi kiểm thử hiện tại. Không chạy reset/repair hoặc chỉnh `flyway_schema_history` để xử lý lỗi ứng dụng.

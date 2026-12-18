# Theo dõi sửa chức năng TripMind

- [x] Xác nhận Supabase V011, 14 migration thành công, backend `tripmind_user_runtime` và Flyway lúc khởi động tắt.
- [x] So khớp 505 dòng cũ trong 27 bảng với backup V005.2 và xác nhận tài khoản khác bị từ chối truy cập dữ liệu riêng.
- [x] Thử bốn điểm đặt nút Yêu thích, không trùng dòng, đọc lại sau tải lại và qua phiên native API.
- [x] Thử đánh dấu và bỏ đánh dấu một hoạt động, phần trăm hoàn thành và cập nhật khi quay lại cửa sổ.
- [x] Thử đường dẫn lịch sử cũ, menu mới, bộ lọc, archive/restore và xóa mềm riêng hai chuyến QA.
- [x] Thử ba công tắc email khi SMTP tắt, đọc lại khi đổi phiên, xác nhận không ghi đè giữa hai cập nhật khác trường và không tạo thư QA.
- [x] Kiểm thử Chrome desktop và chiều rộng 390 px, đăng nhập, hồ sơ, logout/login, Map, Geoapify, Gemini và Open-Meteo bằng dữ liệu thật.
- [x] Chạy backend suite PostgreSQL local, TypeScript, Expo dependency check và export Web/Android/iOS.
- [ ] Dùng Android/iOS thật cùng LAN. Đăng nhập cùng tài khoản với trình duyệt và kiểm tra Yêu thích, đã ghé, tiến độ và công tắc khi đưa mỗi app về foreground.
- [ ] Chốt phạm vi triển khai User cho chi tiêu thực tế, checklist hành lý và đánh giá. Rà lại API, quyền cấp theo cột và chính sách theo chủ dữ liệu trước khi trình SQL migration.
- [ ] Nếu cần pin bản đồ cho tất cả điểm và mọi chặng có điểm đó, rà lại tọa độ catalog còn thiếu. Sáu mốc đã xác minh hiện dùng làm fallback trên trang chi tiết.
- [ ] Thử SMTP thật trong lượt riêng nếu được yêu cầu.

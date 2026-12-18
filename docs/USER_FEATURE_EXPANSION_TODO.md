# Tiến độ mở rộng TripMind User

Đợt kiểm thử ngày 17/12/2026 dùng source hiện tại và PostgreSQL 17.12 local. Cơ sở dữ liệu TripMind-DEV trên Supabase đang ở V011. Các mục đã đánh dấu nêu rõ môi trường hoàn thành.

## P0 · Hoàn thiện để trình diễn

- [x] Đối chiếu V011, quyền runtime, kết quả QA Supabase và các TODO trước đó. Dùng lại luồng Yêu thích, Đã đi, tiến độ và cài đặt email đã có.
- [x] Hồ sơ có ngày tham gia, trạng thái xác minh, chỉnh sửa tên, ảnh URL HTTPS và giới thiệu. Số điện thoại, nơi sinh sống, ngôn ngữ ưu tiên đã lưu được trên V012 local.
- [x] Thống kê theo tài khoản từ dữ liệu thật và tùy chọn tối đa 12 sở thích. Danh mục đủ 15 lựa chọn sau V012 local.
- [x] Hợp nhất lịch sử vào Chuyến đi của tôi. Có tìm kiếm, phân loại, ngày, ảnh với phương án dự phòng, số hoạt động, tiến độ, ngân sách và ngày đếm ngược khi phù hợp.
- [x] Cập nhật chi tiết chuyến đi với lịch hôm nay, hoạt động tiếp theo, địa chỉ, chỉ đường và thời tiết từ tọa độ có sẵn. Có thể sao chép lịch trình sang chuyến riêng với ngày mới.
- [x] Chi tiêu và hành lý trên V012 local. Kiểm tra thêm, sửa, xóa chi tiêu, cơ cấu theo nhóm và tiền tệ của chuyến. Kiểm tra thêm, đánh dấu và bỏ món hành lý.
- [x] Diễn tập V012 theo nhóm trên bản phục hồi, so sánh dữ liệu cũ và xác nhận quyền đọc thống kê giới hạn cho Admin.
- [x] Hợp nhất phần CRM trong workspace. V013 bổ sung hai lựa chọn nhận thư riêng, hàng đợi CRM và API nội bộ theo scope. [Báo cáo tích hợp](USER_ADMIN_INTEGRATION_REPORT.md)
- [x] Kiểm tra bảo mật tài khoản, luồng yêu thích, tiến độ và ba tùy chọn email. Giữ SMTP tắt trong kiểm thử trình duyệt và smoke test.
- [x] Chạy kiểm thử Backend, TypeScript, Expo và kiểm thử Web desktop, Web 390 px, phiên bearer kiểu Mobile.
- [ ] Sau khi chủ project duyệt SQL V012 và phạm vi V013, xác minh backup mới nhất có thể phục hồi, áp dụng các phiên bản được duyệt bằng Migration Owner và smoke test bằng `tripmind_user_runtime`.
- [ ] Chạy trên Android/iOS thật và đối chiếu dữ liệu với Web sau reload, đăng nhập lại và đưa app về foreground.
- [ ] Nối mã Admin với view hoặc CRM read scope, kiểm tra giao diện Admin và quyền liên hệ thực tế.

## P1 · Mở rộng sau P0

- [x] Bản đồ cá nhân và thống kê hành trình từ các địa điểm do chính người dùng đánh dấu. Có phương án hiển thị khi thiếu tọa độ.
- [x] Người dùng chủ động chọn áp dụng sở thích cho AI Planner hoặc xem gợi ý trong Khám phá. Gợi ý Khám phá lấy liên kết sở thích thật của danh mục.
- [ ] Kiểm thử hiển thị các điểm bản đồ cá nhân bằng Geoapify trên Web và điện thoại thật.
- [ ] Trung tâm hỗ trợ có phiếu, hội thoại và quyền xử lý của Admin. Trang hỗ trợ tĩnh vẫn là kênh hiện tại.
- [ ] Thông báo trong ứng dụng với trạng thái đọc, tùy chọn theo loại và nguồn sự kiện. Tích hợp cùng Trung tâm hỗ trợ khi có contract thiết kế và migration được duyệt.
- [ ] Đánh giá ứng dụng và kết quả AI, tổng hợp cho Admin. Đánh giá địa điểm có bảng V010 nhưng còn thiếu luồng ghi và kiểm duyệt đầu cuối.
- [ ] Chia sẻ riêng tư bằng liên kết có thể thu hồi, PDF tiếng Việt, in và gửi tài liệu. Sao chép lịch trình đã hoàn thành ở P0.
- [ ] Tạo lại từng ngày hoặc từng hoạt động AI. Kiểm thử thêm giới hạn thời lượng/chất lượng với ngân sách quota rõ ràng.
- [ ] Quy trình đổi email đăng nhập, yêu cầu xuất dữ liệu hoặc yêu cầu xóa tài khoản nếu được đưa vào phạm vi phát hành.

## P2 · Sau khi ổn định luồng chính

- [ ] Nhật ký riêng tư, tổng kết chuyến đi và ảnh do người dùng cung cấp.
- [ ] Thành tựu từ chuyến đi và địa điểm thực tế.
- [ ] Lịch du lịch và báo cáo nâng cao.

Kết quả và các điểm cần xác nhận nằm trong [báo cáo triển khai](USER_FEATURE_EXPANSION_REPORT.md), [kiểm thử](TEST_REPORT.md) và [bàn giao Admin](USER_TO_ADMIN_HANDOFF.md).

# Tổng quan dự án

TripMind là đồ án chuyên ngành 2 của nhóm hai thành viên, xây dựng ứng dụng Web, Android và iOS để hỗ trợ khách du lịch lập kế hoạch và quản lý chuyến đi với AI.

`TripMind_DACN2` phụ trách giao diện và API User. `TripMind_Admin` phụ trách giao diện và API quản trị. Hai backend dùng chung PostgreSQL trên Supabase.

## Phạm vi dự kiến

- Tài khoản và khám phá gồm xác thực, hồ sơ, sở thích, trang chủ, tìm điểm đến, chi tiết địa điểm, gợi ý theo mùa, lịch trình phổ biến, mẫu chuyến đi và yêu thích. Trang chủ dùng lịch trình mẫu công khai để xếp hạng và giới thiệu.
- Lập kế hoạch gồm AI gợi ý địa điểm và tạo lịch trình, chỉnh sửa lịch trình, kiểm tra giờ mở cửa và trùng lịch, quản lý chuyến đi, thời tiết, danh sách hành lý và ngân sách.
- Dịch vụ du lịch gồm gợi ý và lưu khách sạn, nhà hàng vào chuyến đi, cùng liên kết đặt dịch vụ bên ngoài. Booking Tracker là tùy chọn cho dữ liệu User tự quản lý hoặc tích hợp hợp lệ. Giao dịch, tồn kho và thanh toán thuộc nhà cung cấp.
- Theo dõi trải nghiệm gồm bản đồ chuyến đi, địa điểm đã ghé, lịch sử du lịch, bản đồ cá nhân, đánh giá và phản hồi.
- Quản trị gồm tài khoản User, địa lý, danh mục, địa điểm, mẫu lịch trình, mẫu checklist, trang chủ, mùa phù hợp, kiểm duyệt, trạng thái hệ thống và nhật ký thay đổi.

TripMind sẽ dùng API AI có sẵn. Nhà cung cấp, chi tiết nghiệp vụ và mô hình dữ liệu còn chờ nhóm thống nhất.

## Mục tiêu và tiêu chí Phase 01

- Giúp người đi du lịch tổng hợp điểm đến, lịch, đồ dùng và các khoản chi trong một chuyến. Admin duy trì danh mục và nội dung giới thiệu dùng chung.
- Ưu tiên dữ liệu Việt Nam, hỗ trợ nhiều quốc gia, khu vực và timezone. Một chuyến có thể qua nhiều khu vực.
- MVP dùng chuyến riêng tư của một chủ sở hữu. Schema dự thảo có phần mở rộng chia sẻ với User đã đăng ký, cùng các bảng tùy chọn cho Booking Tracker và báo cáo đánh giá.
- Yêu cầu phi chức năng gồm quyền tối thiểu, bảo vệ dữ liệu cá nhân, ràng buộc toàn vẹn, lịch sử migration có thể kiểm chứng và khả năng sử dụng cùng API trên Web, Android, iOS.
- Phase 01 bàn giao mô hình, SQL và API Contract. Phase 02 bắt đầu sau khi nhóm duyệt các quyết định dùng chung. [Thiết kế dữ liệu](database-design.md) · [Quyết định cần xác nhận](database/design-decisions.md)

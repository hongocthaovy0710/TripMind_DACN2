# Báo cáo mở rộng TripMind User

Ngày 17/12/2026. Source User đã mở rộng hồ sơ, chuyến đi, chi tiêu, hành lý và bản đồ theo tài khoản. V012 và V013 được giữ ở môi trường diễn tập PostgreSQL local. TripMind-DEV trên Supabase vẫn ở V011.

| Luồng | Phạm vi hoàn thành | Dữ liệu |
| --- | --- | --- |
| Hồ sơ | Xem và sửa tên, ảnh đại diện URL HTTPS, giới thiệu. Hiển thị ngày tham gia, ngày cập nhật và xác minh email. Nhập tùy chọn số điện thoại, nơi sinh sống và ngôn ngữ ưu tiên sau V012. | `accounts`, `user_profiles`, `user_interests`. Số Việt Nam hợp lệ được chuẩn hóa `+84`. Số quốc tế có mã nước. Ngôn ngữ là tùy chọn được lưu, phần dịch toàn ứng dụng còn ngoài phạm vi. |
| Sở thích | Chọn hoặc bỏ tối đa 12 sở thích. V012 thêm 10 lựa chọn vào 5 lựa chọn đã có. Người dùng chủ động dùng ở AI Planner hoặc bật gợi ý trong Khám phá. | `travel_interests`, `user_interests`, `place_interests`. Planner gửi sở thích du lịch để lập kế hoạch, giữ dữ liệu liên hệ trong hồ sơ. |
| Chuyến đi | Tìm kiếm, lọc theo trạng thái, chỉnh sửa ngày và hoạt động, lưu trữ và xóa mềm sau xác nhận. Thẻ chuyến có ảnh hoặc phương án dự phòng, ngày, số hoạt động, ngân sách, tiến độ và đếm ngược nếu sắp khởi hành. | `trips`, `trip_days`, `itinerary_activities`. Chỉ xác nhận của người dùng chuyển chuyến đi sang `COMPLETED`. |
| Chi tiết và sao chép | Lịch hôm nay, hoạt động tiếp theo, địa chỉ, bản đồ, thời tiết theo điểm hoặc tìm theo khu vực, ghi chú. Sao chép thành chuyến `DRAFT` ở ngày mới. | Bản sao giữ nội dung kế hoạch, ngân sách dự kiến và điểm lưu. Trạng thái ghé, chi phí thực, danh sách hành lý và thành viên thuộc chuyến gốc. |
| Gợi ý gần điểm đến | Nhóm lưu trú, ăn uống, tham quan và điểm dừng phương tiện công cộng tải khi chọn. | Dùng Geoapify với bộ lọc theo nhóm. Danh sách hiển thị địa điểm và liên kết bản đồ. [Danh mục Geoapify Places](https://apidocs.geoapify.com/docs/places#public-transport) |
| Chi tiêu và hành lý | Thêm, sửa, xóa khoản chi, xem tổng, số còn lại hoặc vượt, tỷ lệ và cơ cấu từng nhóm. Thêm, đánh dấu và bỏ món hành lý. | `trip_expenses` và `trip_packing_items` đã có từ V009 và V008. V012 mở các thao tác theo chủ chuyến. Các khoản thực tế dùng tiền tệ của chuyến. |
| Yêu thích và đã đi | Giữ tính năng đã xác nhận với V011, gồm yêu thích ở bốn vị trí, đánh dấu từng hoạt động và tính tiến độ. | Yêu thích khóa theo tài khoản và đích. Tiến độ tính theo hoạt động có điểm đến, bỏ qua hoạt động `SKIPPED`. |
| Bản đồ cá nhân và thống kê | Danh sách điểm đã ghé, quốc gia, thành phố đã ghi nhận và link về chuyến. Bao gồm số chuyến, chuyến hoàn thành, chuyến đã lưu kết quả AI, ngày đi, lượt ghé và yêu thích. | Dựa trên các hoạt động do tài khoản đánh dấu `DONE`. Thành phố chỉ tính vùng `LOCALITY` có dữ liệu. Điểm thiếu tọa độ vẫn có tên, địa chỉ nếu có và liên kết chuyến. |
| Email và CRM | Ba công tắc chuyến đi đã lưu được với SMTP tắt. Nguồn CRM mới có hai tùy chọn độc lập và API cấp scope cho Admin. | `notification_preferences`, outbox và phiếu CRM sau V013. Hai cờ consent CRM có mặc định tắt. |

Các API User mới gồm `POST /api/v1/trips/{id}/copy`, `GET /api/v1/trips/visited-places`, các route `expenses` và `packing`, cùng trường hồ sơ/thống kê bổ sung. CRM cung cấp `GET/PATCH /api/v1/me/email-preferences` và các route `/internal/v1/crm/*`. [Hợp đồng API](USER_ADMIN_API_CONTRACT.md)

## Quyền Admin và database

- V012 thêm trường hồ sơ nullable, một nhóm chi tiêu, danh mục sở thích, RLS của chi tiêu/hành lý và view số chuyến. Vai trò Admin nhận số chuyến đã tạo và đã hoàn thành qua view. Truy cập liên hệ chi tiết sau tích hợp cần contact scope riêng của CRM và actor Admin đã xác thực. Ghi chú, số tiền thực tế và tọa độ cá nhân thuộc quyền User. [SQL V012](../backend/src/main/resources/db/migration/V012__private_profile_and_trip_tools.sql) · [Bàn giao Admin](USER_TO_ADMIN_HANDOFF.md)
- V013 thêm hai consent mặc định tắt, phiếu xác nhận CRM, liên kết outbox và các thống kê giới hạn. Gửi CRM còn tắt. [SQL V013](../backend/src/main/resources/db/migration/V013__crm_email_and_reporting.sql) · [Tích hợp email CRM](CRM_EMAIL_INTEGRATION.md)
- Trên V011, hồ sơ cơ bản, sao chép chuyến, yêu thích, tiến độ và tùy chọn email chuyến đi tiếp tục dùng được. API trả cờ khả dụng để UI khóa các công cụ cần V012. [Kiểm tra database](DATABASE_AUDIT.md)

## Lỗi đã xử lý và giới hạn còn lại

- Sửa phạm vi quyền truy cập cho chi tiêu và hành lý. Việc tạo lại yêu cầu theo UUID giữ một bản ghi. Đổi đơn vị tiền khi đã có giao dịch trả lỗi rõ ràng.
- Sao chép chuyến giữ hoạt động nhưng đưa chúng về trạng thái lên kế hoạch. Bản đồ cá nhân phản ánh việc bỏ đánh dấu đã đi khi tải lại. UI hiển thị danh sách đối với điểm thiếu tọa độ.
- Gợi ý địa điểm theo từng nhóm và theo thao tác. Trước thay đổi, màn hình lịch trình tự gọi ba lượt tìm kiếm ngay khi mở. Luồng thời tiết từ chuyến thiếu tọa độ chờ người dùng chọn khu vực để tránh hiển thị dự báo của địa danh khác.
- Đánh giá địa điểm vẫn thiếu CRUD và kiểm duyệt đầu cuối. Trung tâm hỗ trợ, thông báo trong ứng dụng, phản hồi AI/ứng dụng, chia sẻ thu hồi được, PDF và in còn trong P1. Nhật ký, thành tựu và lịch du lịch ở P2. [TODO theo giai đoạn](USER_FEATURE_EXPANSION_TODO.md)
- Avatar hiện dùng URL HTTPS hoặc ảnh đại diện mặc định. Đổi email đăng nhập, upload ảnh và xác minh số điện thoại chưa được mở. Chuyến đi có thể mở bản đồ và tìm địa điểm. Đặt vé, phòng hoặc xe trực tiếp chưa được tích hợp.

## Kết quả kiểm thử

Maven có 63 bài đạt, 0 lỗi và 1 bài Supabase opt-in được bỏ qua trong bộ 64 bài. TypeScript, Expo dependency check, 7 bài kiểm thử thời tiết và Expo export Web/Android/iOS đều đạt. Chrome qua cả 10 nhóm thao tác, gồm xác nhận quyền giữa hai tài khoản và đọc lại dữ liệu khi dùng phiên Web 390 px. Lượt cuối có 0 lỗi JavaScript và 0 phản hồi 5xx ở các luồng đã kiểm tra.

Backend demo đã khởi động lại bằng `tripmind_user_runtime` với Supabase V011, health `UP` và API catalog trả dữ liệu thật. Web mở tại `http://localhost:8081`. Flyway tự động, SMTP và gửi CRM được tắt trong môi trường demo. [Báo cáo kiểm thử](TEST_REPORT.md)

## Điều kiện trước khi dùng toàn bộ trên Supabase

Đọc SQL và duyệt phiên bản migration trước. Sao lưu bản TripMind-DEV hiện tại, kiểm tra khả năng khôi phục, chạy Flyway bằng Migration Owner và xác nhận API bằng login runtime sau triển khai. Kiểm thử thao tác trên thiết bị Android/iOS thật và đối chiếu với cùng tài khoản Web. Tích hợp và nghiệm thu các màn hình Admin ở repo Admin. SMTP chỉ mở trong lượt thử có phê duyệt gửi thật. [Báo cáo kiểm thử](TEST_REPORT.md)

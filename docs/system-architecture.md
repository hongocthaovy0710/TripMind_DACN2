# Kiến trúc hệ thống

Tài liệu này mô tả các thành phần, công nghệ, luồng giao tiếp và cách triển khai hệ thống.

## Thành phần và luồng giao tiếp

```mermaid
flowchart LR
    User["Expo User · Web, Android, iOS"] -->|HTTP REST| UserAPI["Spring Boot User · 8080"]
    Admin["React Admin · Vite"] -->|HTTP REST| AdminAPI["Spring Boot Admin · 8082"]
    UserAPI -->|JDBC · tripmind_user_api| DB["Supabase PostgreSQL 17 · tripmind"]
    AdminAPI -->|JDBC · tripmind_admin_api| DB
    UserAPI -.->|AI, bản đồ, thời tiết, dịch vụ| Provider["API bên ngoài"]
```

- Expo Router quản lý điều hướng. Axios gửi request tới Spring Boot theo `EXPO_PUBLIC_API_URL`. Dữ liệu PostgreSQL chỉ được truy cập qua backend.
- Backend User giữ kiến trúc phân lớp và MVC trong package `com.travelplanner.user`. Controller xử lý HTTP, service điều phối nghiệp vụ, repository truy cập dữ liệu qua Spring Data JPA. Tích hợp AI, bản đồ và dịch vụ du lịch dự kiến đi qua các package `integration`.
- Spring Security cho phép kiểm tra health công khai và chặn các tuyến còn lại ở giai đoạn này. JWT sẽ được bổ sung khi triển khai Authentication. Expo Web dùng danh sách origin CORS cấu hình bằng `CORS_ALLOWED_ORIGINS`.
- JDBC dùng Session Pooler cổng `5432`, TLS qua `sslmode=require` và HikariCP giới hạn tối đa 5 kết nối mỗi tiến trình Backend User. Thông tin kết nối nằm ở backend.

Cách cấu hình cả hai ứng dụng, chạy trên điện thoại thật và kiểm tra health có trong [README](../README.md).

## Kiến trúc dữ liệu và xác thực đề xuất

- Các API nghiệp vụ dùng `/api/v1` và `/api/v1/admin` trên backend tương ứng. Actuator tiếp tục cung cấp trạng thái tổng hợp. Hai JDBC role trong sơ đồ là quyền đề xuất cho Phase 02.
- Spring Security quản lý xác thực và JWT. Đề xuất User Backend chỉ phát hành cặp `USER`/`tripmind-user` và `ADMIN`/`tripmind-admin` cho tài khoản hoạt động. Hai backend kiểm tra cả role và audience khi bảo vệ API nghiệp vụ. Admin Backend xác minh phiên còn hiệu lực qua giao tiếp nội bộ với issuer và kiểm tra quyền theo endpoint. Chia sẻ khóa công khai xác minh, giữ khóa ký tại issuer. Supabase cung cấp PostgreSQL trong kiến trúc này.
- Service User truy vấn dữ liệu theo chủ sở hữu, phạm vi tài nguyên lồng nhau và quyền thành viên nếu module chia sẻ được bật. Service Admin đọc projection tối thiểu và thao tác trong phạm vi được cấp. [Hợp đồng dữ liệu Admin](database/admin-data-contract.md)
- AI Trip Planner dùng yêu cầu bất đồng bộ, ghi lại đề xuất đã lọc rồi áp dụng qua một giao dịch có kiểm tra phiên bản chuyến đi. Thời tiết, tuyến đường và bản đồ lấy qua API tương ứng. Điều khoản từng nguồn quyết định các trường được lưu và hạn lưu.
- Repository sở hữu migration dự kiến là `TripMind_DACN2`. CI hoặc tác vụ triển khai dùng role migration riêng. Cả hai backend chỉ dùng role runtime và kiểm tra mapping sau khi migration đã chạy. [Chiến lược migration](database/migration-strategy.md)

Nhà cung cấp tích hợp, cơ chế xác thực giao tiếp nội bộ và môi trường triển khai chờ nhóm duyệt.

# Quyết định thiết kế Phase 01

Các quyết định dưới đây thuộc bản `0.1.0-draft`. Cột **Cả nhóm duyệt** đánh dấu điểm ảnh hưởng cả hai repository hoặc phạm vi sản phẩm.

| Mã | Vấn đề hoặc giả định | Phương án dự thảo | Cả nhóm duyệt |
| --- | --- | --- | --- |
| D01 | Hai backend dùng chung Supabase | Dành schema `tripmind` riêng, cấp hai DB role runtime tối thiểu và một role migration. Đề xuất TripMind_DACN2 sở hữu Flyway. | Có |
| D02 | Chưa có nghiệp vụ xác thực trong source | Một bảng account, một role trên mỗi account. User Backend cấp đúng cặp `USER`/`tripmind-user` hoặc `ADMIN`/`tripmind-admin`. Admin dùng khóa công khai và xác minh trạng thái phiên qua issuer. Tài khoản Admin do vận hành cấp. Phân quyền Admin theo endpoint và nhóm tác vụ, danh sách Admin ban đầu do nhóm duyệt. | Có |
| D03 | Tổng quan trước đây dùng cụm “chuyến đi phổ biến” | Giới thiệu lịch trình mẫu. Xếp hạng phổ biến dùng số lượt sao chép suy từ chuyến còn hiệu lực. Lịch trình, chủ sở hữu và ghi chú cá nhân chỉ hiện cho người được phép. Chia sẻ chuyến cá nhân là EXTENSION. | Có |
| D04 | Tổng quan có theo dõi lượt đặt nhưng yêu cầu Phase 01 đặt điều kiện | MVP gợi ý, lưu địa điểm và đi đến URL ngoài. Booking Tracker là OPTIONAL và dùng dữ liệu User nhập hoặc tích hợp được phép. | Có |
| D05 | Nguồn địa lý, dịch vụ và thời tiết chưa chọn | Ưu tiên Việt Nam. Chốt bộ mã và phiên bản ranh giới tỉnh. URL, rating và ID nguồn chỉ lưu nếu điều khoản cho phép. Lưu hạn trên listing khi cần. Thời tiết và khoảng cách gọi theo nhu cầu, TTL theo nhà cung cấp. | Có |
| D06 | Giới hạn và ý nghĩa chuyến | Tối đa 90 ngày và 100 người. Cần tối thiểu một khu vực và một ngày khi chuyển sang `PLANNED`. `party_size` là số dự kiến, tách thành viên có tài khoản. Mời User đã đăng ký, không dùng token mời qua email ở MVP. | Có |
| D07 | Lịch nhiều vùng/timezone | Một ngày có timezone IANA riêng, mỗi hoạt động theo giờ của ngày. Giờ chưa xác định được phép bỏ trống. Kết thúc sau nửa đêm cần tách theo ngày. Trùng lịch là lỗi, giờ mở cửa, thiếu dữ liệu và thời gian di chuyển là cảnh báo. | Có |
| D08 | Nguồn và vòng đời đề xuất AI | Sử dụng API ngoài, auth và quota do backend giữ. Lưu snapshot và đề xuất đã lọc. Dự thảo TTL đề xuất 7 ngày, metadata job 90 ngày. Áp dụng theo kiểu thay thế lịch có xác nhận. Khi version đổi, gửi yêu cầu mới. | Có |
| D09 | Ngân sách cần cộng được | Tổng tiền chuyến theo một currency, mặc định VND. Khoản chi ngoại tệ được User quy đổi trước khi nhập. Chi phí ước lượng từng hoạt động có currency riêng. | Có |
| D10 | Xử lý review và lịch sử | Một review mỗi User trên mỗi đích, sửa thì duyệt lại. Chỉ review đã duyệt vào điểm trung bình. Lượt ghé suy từ hoạt động DONE của chuyến hoàn thành hoặc xác nhận riêng. Báo cáo review là OPTIONAL. | Có |
| D11 | Dữ liệu riêng tư và vòng đời | Admin chỉ đọc projection tài khoản, không cần email trong màn hình quản trị mặc định. Xóa mềm chuyến, đề xuất thời hạn khôi phục 30 ngày trước khi purge. Chốt quy tắc đóng tài khoản, xóa hoặc pseudonymize, retention audit, chính sách token/phiên trước khi triển khai. | Có |
| D12 | Định tuyến hiện có và dự kiến | Giữ `/actuator/health` và `/api/health` cho phần đang chạy. Chọn `/api/v1` cho API User và `/api/v1/admin` cho API Admin. | Có |
| D13 | Chi phí hạ tầng và truy vấn tọa độ ban đầu | Dùng số thập phân cho lat/lon, lọc khu vực qua FK và lấy ma trận di chuyển qua API theo nhu cầu. Xem xét PostGIS hoặc index tìm kiếm nâng cao sau khi có yêu cầu đo được và cả nhóm đồng ý. | Có nếu bổ sung extension |
| D14 | Kiểm soát DB qua JDBC | Dùng kiểm tra cấp bản ghi ở Service cho MVP, roles/catalog projections cho ranh giới giữa backend. RLS chỉ triển khai sau khi thiết kế context giao dịch và kiểm thử pool. | Có |

## Đối chiếu với source và tài liệu đầu vào

- README, kiến trúc và source khớp ở cổng User 8080, health công khai, `ddl-auto=none`, SQL init và Flyway tắt. Các tài liệu ban đầu chưa chốt schema, route nghiệp vụ hoặc JWT.
- Git working tree đã có thay đổi ở các tài liệu, backend, frontend và file mẫu cấu hình trước Phase 01. Thiết kế dựa trên nội dung trong working tree. User Frontend hiện có trang Expo Router và Axios gọi Actuator. Các lớp entity, repository và DTO chỉ có khai báo package.
- Hai khác biệt về phạm vi là “chuyến đi phổ biến” và Booking Tracker, xử lý theo D03–D04. Yêu cầu PostgreSQL 17 và Admin 8082 do brief cung cấp. Kết nối thực tế và backend Admin là điểm cần xác minh khi triển khai chung.

## Kiểm tra bản dự thảo

Bên dưới là ghi nhận của lần kiểm tra thiết kế đầu tiên. Lần kiểm tra cuối có chạy lại bộ cũ, bổ sung các tình huống và phân loại điều kiện chuyển phase. [Validation Report](validation-report.md)

- PostgreSQL 17.5 nhúng chạy trong bộ nhớ đã tạo được 41 bảng và 3 view từ SQL. Đối chiếu catalog với Data Dictionary và ERD tổng thể cho 295 cột, 64 FK, 84 CHECK và 60 index khai báo riêng. Đối chiếu không thấy index khai báo riêng trùng định nghĩa với index khác.
- Dữ liệu giả kiểm tra 25 tình huống, gồm đúng loại danh mục, không liên kết sai chuyến, chống trùng yêu thích/review/job AI, số tiền, chuyển thứ tự, view kiểm duyệt, giữ hoạt động khi dọn job và purge chuyến. Kiểm tra purge dẫn đến thêm FK trực tiếp từ ngày sang chuyến để xóa dữ liệu thành phần, đồng thời giữ FK kiểm điểm đến để chặn xóa một điểm đến đang được lịch dùng.
- Quyền JDBC thật, RLS nếu chọn triển khai, mapping Hibernate, Flyway, execution plan trên dữ liệu đại diện và hành vi API ở hai repository thuộc Phase 02. Schema draft chỉ được chạy trong môi trường bộ nhớ cục bộ, tách khỏi Supabase.

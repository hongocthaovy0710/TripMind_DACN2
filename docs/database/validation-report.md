# Báo cáo kiểm chứng cuối Phase 01

| Mục | Kết quả |
| --- | --- |
| Ngày kiểm chứng | 27/11/2026 |
| Schema được kiểm tra | `tripmind` · `0.1.0-draft` |
| Cơ sở dữ liệu kiểm thử | PostgreSQL 17.5 nhúng qua PGlite 0.3.14, trong bộ nhớ và dùng dữ liệu giả |
| Kết luận | **CONDITIONAL PASS** |
| Điều kiện chuyển sang Phase 02 | Hai thành viên duyệt hợp đồng, quyền truy cập và phạm vi từng đợt. Xác nhận migration, mapping và phân quyền trên môi trường PostgreSQL thử nghiệm trước khi áp dụng vào Supabase. |

Phase 01 bàn giao schema dùng chung, hợp đồng REST và ranh giới dữ liệu giữa User Backend và Admin Backend. Lần kiểm chứng này đọc lại toàn bộ tài liệu thiết kế trong `docs/`, đối chiếu source Backend User và chạy lại DDL trên database trống trong bộ nhớ. Kiểm tra tĩnh trên source xác nhận Spring Security chỉ mở health, còn nghiệp vụ JWT, service và JPA mapping là thiết kế Phase 02. Cấu hình đang để `ddl-auto=none`, `spring.sql.init.mode=never` và `spring.flyway.enabled=false`. SQL chỉ được chạy trong tiến trình test cục bộ. [Kiến trúc hệ thống](../system-architecture.md) · [Tổng quan dự án](../project-overview.md)

## Thống kê Database Schema

| Hạng mục | Ghi nhận trước kiểm chứng | Kết quả cuối | Cách xác minh |
| --- | ---: | ---: | --- |
| Bảng | 41 | 41 | Catalog PostgreSQL sau khi chạy DDL |
| CORE | 38 | 38 | Nhãn SQL đối chiếu với Data Dictionary và bảng được tạo |
| EXTENSION | 1 | 1 | Cùng cách đếm nhãn |
| OPTIONAL | 2 | 2 | Cùng cách đếm nhãn |
| Cột bảng | 295 | 295 | `pg_attribute`, chỉ cột của bảng, loại cột hệ thống và cột view |
| Primary key | — | 41 | `pg_constraint`, mỗi bảng một PK |
| Foreign key | 64 | 64 | `pg_constraint`, một FK ghép tính là một constraint |
| CHECK | 84 | 84 | `pg_constraint`, tách khỏi `NOT NULL` |
| UNIQUE constraint | — | 29 | `pg_constraint`, tính riêng với PK và unique index tường minh |
| Index khai báo riêng | 60 | 60 | Đối chiếu `CREATE INDEX` và `CREATE UNIQUE INDEX` với `pg_indexes` |
| Tổng index | — | 130 | 60 index tường minh, 41 index PK và 29 index UNIQUE |
| View | 3 | 3 | Catalog PostgreSQL và kiểu cột thực tế |
| Tình huống dữ liệu giả và quyền | 25 | 41 | 25 tình huống cũ chạy lại và 16 tình huống bổ sung |

Ba view là `place_review_stats`, `template_review_stats` và `admin_user_directory`. SHA-256 của file SQL được chạy ở lần kiểm chứng cuối là `4EE20502073FE97825AD7DF9CB322BDA705E615F5BB898D1D8C51FDF3F88BFFE`. [SQL Schema](schema-draft.sql) · [Data Dictionary](data-dictionary.md)

## Danh sách bảng theo phân loại

| Phân loại | Module | Bảng |
| --- | --- | --- |
| CORE (6) | Tài khoản và sở thích | `accounts`, `user_profiles`, `auth_sessions`, `password_reset_tokens`, `travel_interests`, `user_interests` |
| CORE (9) | Địa lý, danh mục và dịch vụ | `countries`, `regions`, `place_categories`, `places`, `place_images`, `place_opening_hours`, `place_seasons`, `place_interests`, `place_external_listings` |
| CORE (4) | Mẫu và trang chủ | `itinerary_templates`, `template_days`, `template_activities`, `home_features` |
| CORE (8) | Chuyến đi, lịch trình và AI | `trips`, `trip_destinations`, `trip_interests`, `trip_days`, `itinerary_activities`, `ai_plan_requests`, `ai_plan_results`, `trip_saved_places` |
| CORE (6) | Checklist và ngân sách | `packing_categories`, `packing_templates`, `packing_template_items`, `trip_packing_items`, `expense_categories`, `trip_expenses` |
| CORE (5) | Tương tác, lịch sử và vận hành | `favorite_places`, `favorite_templates`, `reviews`, `place_visits`, `admin_audit_logs` |
| EXTENSION (1) | Cộng tác | `trip_members` |
| OPTIONAL (2) | Booking Tracker và báo cáo | `trip_bookings`, `review_reports` |

**Đánh giá CORE.** Cả 38 bảng đều có chức năng cụ thể trong phạm vi đã thiết kế. Đề xuất triển khai **18 bảng nền** theo ba nhóm đầu để hoàn thành tuyến đăng nhập → tìm địa điểm → lập lịch thủ công. **20 bảng còn lại** thuộc CORE và được giao theo từng lát nghiệp vụ từ B1 đến B5. Cách chia này giữ đầy đủ chức năng đã thống nhất và giảm số bảng hai thành viên phải tích hợp đồng thời.

## Kiểm tra nghiệp vụ

| Nghiệp vụ | Hỗ trợ trong thiết kế | Bằng chứng và phần còn lại |
| --- | --- | --- |
| Xác thực, hồ sơ, vai trò, thu hồi phiên và sở thích | Có. Account, hồ sơ, bảng phiên, reset token và bảng nối sở thích. | Đã chạy kiểm tra email, digest và grant theo cột với role giả lập. JWT, rotate/reset đồng thời, gửi mail và màn hình tài khoản chờ triển khai. |
| Khám phá, đa quốc gia, ảnh, giờ mở cửa, tháng phù hợp và trang chủ | Có. Cây vùng, danh mục, giờ theo tuần, tháng và slot nội dung liên kết mẫu/địa điểm. | Đã chạy FK khác quốc gia, đúng loại danh mục, tọa độ và đích feature. Quy tắc ẩn vùng, chồng giờ mở cửa và bộ lọc/ranking là kiểm tra tĩnh. |
| Chuyến nhiều vùng, lịch thủ công, sao chép mẫu và cộng tác | Có. Quan hệ chuyến–điểm đến–ngày–hoạt động và bản sao riêng. Cộng tác ở EXTENSION. | Đã chạy thử FK chéo chuyến, đổi thứ tự và xóa. Phạm vi ngày, xung đột thời gian, DST, cảnh báo mở cửa/di chuyển, sao chép và quyền chia sẻ cần test ở service. |
| AI lập lịch và gợi ý địa điểm | Có. Job, lease, kết quả TTL, version chuyến, cảnh báo và `suggestedPlaceIds` tùy chọn trong proposal. | Đã chạy quy tắc một job đang hoạt động, mốc kết thúc và FK provenance. Worker, retry, provider và giao dịch apply chờ triển khai. |
| Khách sạn, nhà hàng, liên kết ngoài và Booking Tracker | Có. Loại dịch vụ, địa điểm lưu vào chuyến, dữ liệu nguồn theo hạn, tracker tùy chọn. | Kiểm tra tĩnh hợp đồng và FK. Theo dõi lượt đặt không mở trước khi có nhu cầu. Điều khoản nguồn và hiệu lực liên kết chưa kiểm thử. Thanh toán và tồn kho thuộc nhà cung cấp. |
| Thời tiết | Có hợp đồng truy vấn theo vùng/địa điểm, ngày và timezone. | Không yêu cầu bảng riêng. Tích hợp nguồn và TTL chỉ triển khai khi có nhà cung cấp được duyệt. |
| Checklist, ngân sách, chi phí | Có. Mẫu, nhập tay, gợi ý AI, ngân sách chuyến và khoản chi phân loại. | Đã chạy chặn NaN. Import, token gợi ý, tổng ngân sách, chuẩn đơn vị tiền tệ và khóa đổi tiền tệ cần test service. |
| Yêu thích, đánh giá và kiểm duyệt | Có. PK ghép chống trùng yêu thích, FK đúng đích và thống kê review đã duyệt. Báo cáo review là OPTIONAL. | Đã chạy kiểm tra chống trùng, review đích duy nhất và hai view rating. Luồng tác giả/kiểm duyệt/báo cáo chờ test API. |
| Lịch sử và bản đồ cá nhân | Có. Nguồn từ chuyến hoàn thành và xác nhận riêng. Mã vùng phục vụ ghép dữ liệu ranh giới. | Đối chiếu tĩnh quyền theo tài khoản, suy cấp tỉnh qua cây và bỏ chuyến đã xóa mềm. Chưa test dedup, dữ liệu ranh giới và lịch sử khi đổi quyền cộng tác. |
| Quản trị, giám sát và audit | Có. Danh mục, công bố, review, view tài khoản, trạng thái hệ thống và nhật ký. | Đã chạy kiểm tra projection Admin và một số quyền từ chối. Hàm đổi trạng thái, thu hồi phiên/audit trong một giao dịch và quyền theo tác vụ chờ Phase 02. |

## Khóa, constraints và indexes

- **PK/FK.** Có đúng một PK mỗi bảng. 64 FK trỏ tới cột hợp lệ, có kiểu khớp theo từng vị trí, gồm FK ghép cho quốc gia của vùng, loại danh mục, ngày của chuyến và gốc AI. Đối chiếu được hành vi xóa trong catalog với Data Dictionary. Đã chạy thử việc chặn xóa địa điểm còn được dùng, purge chuyến xóa thành phần nhưng giữ địa điểm danh mục và dọn job chỉ đặt khóa AI thành NULL.
- **Tính toàn vẹn.** UUID, BIGINT và khóa ghép dùng đúng theo mô hình. Tiền dùng `numeric(19,4)`, kiểm tra giá trị NaN và phạm vi. Hai CHECK được siết mà giữ nguyên số lượng. Các quy tắc liên hàng hoặc phụ thuộc request, như chuyển trạng thái, quyền chủ sở hữu, xung đột lịch, ngày lịch phải nằm trong chuyến và chu trình vùng, được kiểm tra tại service theo hợp đồng.
- **Indexes.** 60 index tường minh khớp catalog, không thấy định nghĩa trùng hoàn toàn với PK, UNIQUE hoặc index khác trên cùng bảng. Đã review tĩnh các đường truy vấn theo chủ chuyến, vùng/loại địa điểm, lịch ngày, job chờ, kiểm duyệt và TTL. UNIQUE có thể defer được kiểm chứng bằng phép hoán vị thứ tự. Hiệu năng với dữ liệu lớn và các index tiền tố có thể dư sau khi đo vẫn là việc Phase 02.
- **Quyền sở hữu.** FK đảm bảo đối tượng tồn tại và đúng quan hệ, quyền theo người gọi thuộc service. Dữ liệu riêng đọc/ghi theo `account_id` từ JWT và `trip_id` của tài nguyên cha. Các bảng tài chính, booking và AI thuộc chủ chuyến trong API. Yêu thích và các bản ghi đã ghé thuộc người dùng hiện tại. Admin Backend dùng runtime riêng, chỉ đọc projection được cấp. Ràng buộc FK không xác minh role của moderator hoặc actor audit. [Thiết kế dữ liệu](../database-design.md) · [Admin Data Contract](admin-data-contract.md)

## Tính nhất quán giữa tài liệu

| Đối chiếu | Kết quả | Loại |
| --- | --- | --- |
| SQL ↔ Data Dictionary | Khớp tên và thứ tự cột, kiểu, nullability, default, PK, UNIQUE, FK, CHECK, index và kiểu cột ba view. Nhãn 38/1/2 khớp. | Catalog PostgreSQL và đối chiếu tĩnh nội dung Markdown |
| SQL ↔ ERD | 41 bảng và 64 cạnh ở ERD tổng thể. So sánh PK, FK, cardinality và cạnh trong sáu sơ đồ module với sơ đồ tổng thể. | Kiểm tra cấu trúc tĩnh kết hợp catalog. Chưa render Mermaid. |
| SQL ↔ Admin Data Contract | 21 bảng trong phụ lục ánh xạ đúng tên cột và kiểu. Ba view và ma trận quyền đã đối chiếu thủ công. Ma trận làm rõ chủ chuyến, cộng tác và dữ liệu riêng theo tài khoản. | Đối chiếu catalog, review tĩnh và test một số quyền bằng role giả lập |
| SQL ↔ API Contract | Đã rà theo từng nhóm endpoint và DTO. Bổ sung `RegionDto.code`, `PlaceDetailDto.visitMinutes` và trường gợi ý trong proposal AI. Làm rõ role/audience, `If-Match` cho trạng thái/lưu trữ/xóa và snapshot cùng version. | Kiểm tra thiết kế. Chưa chạy endpoint nghiệp vụ. |
| Source ↔ hồ sơ kiến trúc và migration | Health công khai, các tuyến còn lại bị chặn trong source Backend User. DDL tự động và Flyway đang tắt. | Kiểm tra tĩnh source/config, không chạy backend hoặc SupabaseConnectionTest. |

## Kiểm thử PostgreSQL thực tế

DDL được nạp lại vào cơ sở dữ liệu trống trong bộ nhớ. Bộ 25 tình huống cũ chạy lại trước và sau sửa. Hai ca hồi quy được chạy trước khi sửa để tái hiện lỗi, rồi chạy lại trên bản cuối. 14 ca bổ sung chạy trong phiên thử biệt lập. Các role `validation_admin`, `validation_user`, `validation_anon` và grant chỉ dùng cho phép thử. Đây là kiểm tra một phần cơ chế quyền PostgreSQL, chưa áp dụng ma trận quyền đầy đủ của hệ thống. [PostgreSQL 17 GRANT](https://www.postgresql.org/docs/17/sql-grant.html) · [PostgreSQL 17 CREATE VIEW](https://www.postgresql.org/docs/17/sql-createview.html)

### 25 tình huống đã chạy lại

| ID | Tình huống | Kết quả cuối |
| --- | --- | --- |
| R01 | Nạp fixture gồm hai chuyến, tài khoản, vùng và danh mục | PASS |
| R02 | Email chữ hoa sai chuẩn | PASS · từ chối `23514` |
| R03 | Digest reset chỉ một byte | PASS · từ chối `23514` |
| R04 | Vùng cha thuộc quốc gia khác | PASS · từ chối `23503` |
| R05 | Địa điểm chọn danh mục sai loại | PASS · từ chối `23503` |
| R06 | Chỉ có vĩ độ, thiếu kinh độ | PASS · từ chối `23514` |
| R07 | Hoạt động dùng ngày của chuyến khác | PASS · từ chối `23503` |
| R08 | Hoạt động dùng job AI của chuyến khác | PASS · từ chối `23503` |
| R09 | Hoạt động chỉ có một đầu khung giờ | PASS · từ chối `23514` |
| R10 | Tạo hai job đang hoạt động cho một chuyến | PASS · từ chối `23505` |
| R11 | Job `SUCCEEDED` thiếu thời điểm kết thúc | PASS · từ chối `23514` |
| R12 | Xóa điểm đến còn được ngày lịch dùng | PASS · từ chối `23503` cuối giao dịch |
| R13 | Xóa địa điểm còn được hoạt động tham chiếu | PASS · từ chối `23503` |
| R14 | Ghi khoản chi NaN | PASS · từ chối `23514` |
| R15 | Ghi địa điểm yêu thích trùng | PASS · từ chối `23505` |
| R16 | Ghi review có hai đích | PASS · từ chối `23514` |
| R17 | Ghi feature thiếu đích | PASS · từ chối `23514` |
| R18 | Ghi review đã duyệt với moderator và thời điểm | PASS |
| R19 | Ghi review trùng tác giả và đích | PASS · từ chối `23505` |
| R20 | View địa điểm tính điểm và số lượt đã duyệt | PASS |
| R21 | View Admin trả hồ sơ fixture User và trạng thái | PASS |
| R22 | Đổi thứ tự điểm đến với UNIQUE deferred | PASS |
| R23 | Dọn job AI đã được hoạt động tham chiếu | PASS |
| R24 | Hoạt động giữ `source=AI` và khóa AI thành NULL sau dọn | PASS |
| R25 | Purge chuyến xóa ngày/hoạt động và giữ địa điểm danh mục | PASS |

### 16 tình huống bổ sung

| ID | Tình huống | Kết quả cuối |
| --- | --- | --- |
| E01 | Job kết thúc trước lúc tạo | PASS · từ chối `23514`. Trước sửa ghi thành công. |
| E02 | Ngày bắt đầu chuyến là `-infinity` | PASS · từ chối `23514`. Trước sửa phép trừ báo `22008`. |
| Z01 | Chuyến 90 ngày tính cả hai đầu | PASS · ghi thành công |
| Z02 | Chuyến 91 ngày tính cả hai đầu | PASS · từ chối `23514` |
| Z03 | View lịch trình mẫu tính điểm và số lượt đã duyệt | PASS |
| Z04 | View địa điểm loại review `PENDING` | PASS |
| Z05 | Mẫu `ARCHIVED` bị loại khỏi view rating | PASS |
| Z06 | Role Admin đọc đúng 4 cột danh bạ, chỉ trả hàng `USER` | PASS |
| Z07 | Role Admin đọc trực tiếp bảng chuyến | PASS · từ chối `42501` |
| Z08 | Role Admin đọc trực tiếp password hash | PASS · từ chối `42501` |
| Z09 | Role Admin đọc trực tiếp bảng phiên | PASS · từ chối `42501` |
| Z10 | Role Admin thiếu UPDATE và không thể đổi trạng thái qua view | PASS |
| Z11 | Role User đăng ký bằng hai cột cho phép, nhận `USER` và `ACTIVE` | PASS |
| Z12 | Role User chèn tài khoản kèm cột `role` | PASS · từ chối `42501` |
| Z13 | Role User sửa cột `role` | PASS · từ chối `42501` |
| Z14 | Role ẩn danh truy cập schema nghiệp vụ | PASS · từ chối `42501` |

## Lỗi phát hiện và cách xử lý

| Mức độ | Phát hiện | Tình trạng |
| --- | --- | --- |
| Trung bình | `ai_plan_requests_finish_valid` chỉ buộc có thời điểm kết thúc, cho phép kết thúc trước lúc tạo. | **Đã sửa.** Bổ sung thứ tự thời gian, đồng bộ Data Dictionary và kiểm chứng lại E01. |
| Thấp | `trips_dates_valid` tính chênh lệch trước khi loại date vô hạn, trả lỗi phép trừ. | **Đã sửa.** Kiểm tra hữu hạn trước phép tính bằng `CASE`. E02, Z01 và Z02 xác nhận giới hạn. |
| Cao nếu triển khai sai | Default role chưa đủ làm ranh giới quyền cho đường tự đăng ký. Ma trận cũ gộp dữ liệu chủ chuyến, cộng tác và dữ liệu cá nhân trong một hàng. | **Đã sửa hợp đồng.** Chỉ cấp insert theo cột cho đăng ký và tách các phạm vi đọc/ghi. Đã kiểm chứng grants tối thiểu bằng role giả lập. Grants thật và tích hợp ORM còn chờ Phase 02. |
| Trung bình | API chưa nói rõ việc kiểm tra cả role/audience ở tuyến User và thiếu điều kiện version ở thao tác đổi trạng thái, lưu trữ, xóa mềm. | **Đã sửa hợp đồng** và đồng bộ kiến trúc. Kiểm tra hành vi runtime còn chờ Phase 02. |
| Thấp | Hợp đồng đọc thiếu mã vùng, thời gian tham quan và trường gợi ý địa điểm AI. | **Đã đồng bộ DTO dự thảo.** Schema có cột tương ứng hoặc JSONB cho proposal. |

### Phần chưa sửa hoặc chưa kiểm thử

| Hạng mục | Rủi ro và điều kiện nghiệm thu |
| --- | --- |
| Phân quyền thực tế | DDL dự thảo có schema, bảng, index và view. Grants của toàn bộ ma trận, hàm quản trị hẹp, audit append-only, quyền kế thừa, Supabase Data API, JWT và quyền cấp bản ghi chưa được kiểm thử với hai backend. Phase 02 cần kiểm tra cả thao tác được phép và bị chặn với User A/B, Admin và migration role. |
| Cạnh tranh giữa transaction | Test nhúng là các tình huống tuần tự. Race khi rotate token, enqueue/apply AI, đổi trạng thái chuyến, xóa thành viên và đổi tiền tệ cần test nhiều kết nối thật. |
| Quy tắc nghiệp vụ phụ thuộc service | Chưa có test cho ngày hợp lệ theo chuyến, vòng lặp vùng, lịch mẫu, hoạt động qua nửa đêm và DST, trùng khung giờ, truy cập lồng nhau, copy mẫu, hiển thị đích còn hiệu lực và xử lý TTL. |
| Xóa, retention và khôi phục | Đã thử cascade và chặn xóa hàng còn được tham chiếu trong PostgreSQL nhúng. Thời hạn giữ chuyến xóa mềm, luồng khôi phục, cách pseudonymize khi đóng tài khoản và retention audit cần chốt. API chưa định nghĩa luồng phục hồi nên thời hạn 30 ngày vẫn là đề xuất. |
| Triển khai và hiệu năng | Chưa chạy Flyway, JDBC/Hikari, Hibernate mapping, nâng cấp từ baseline, khôi phục backup, benchmark chỉ mục hoặc render ERD. Cần dùng PostgreSQL 17 thử nghiệm với dữ liệu đại diện. |
| Nhà cung cấp và dữ liệu địa lý | Chưa kiểm tra provider thật, hạn lưu theo nguồn, quota, trường chia sẻ với AI và phiên bản ranh giới vùng. |

## Quyết định cần thống nhất với Admin

1. **Sở hữu DB và phát hành.** Chốt `TripMind_DACN2` làm owner Flyway, cơ chế review thay đổi dùng chung, profile runtime và số migration thống nhất.
2. **Danh tính và quyền.** Chốt issuer/audience, xác thực service-to-service, phân quyền theo tác vụ, trường tối thiểu Admin được xem, grant theo cột, hàm đổi trạng thái/audit, kế hoạch RLS nếu cần.
3. **Trình tự ra tính năng.** Duyệt 18 bảng nền, các đợt bổ sung CORE, quy tắc xếp hạng/công bố mẫu, thời điểm bật cộng tác, Booking Tracker và báo cáo review.
4. **Quy tắc sản phẩm.** Chốt giới hạn ngày/người, xử lý timezone và cảnh báo lịch, quyền chia sẻ/ghi chú, currency của ngân sách và cách tính điểm đã ghé.
5. **Vòng đời và nguồn dữ liệu.** Chốt lease và TTL AI, retention token/phiên/audit, thời hạn khôi phục chuyến và đóng tài khoản, nguồn danh mục, bản đồ, thời tiết và điều khoản lưu trữ. [Design Decisions D01–D14](design-decisions.md)

## Thứ tự migration đề xuất cho Phase 02

| Thứ tự | Nhóm | Bảng mới | Phụ thuộc và điều kiện phát hành |
| --- | --- | ---: | --- |
| 0 | Bootstrap schema, owner Flyway, role và quyền mặc định | 0 | Duyệt quy trình và baseline, phân biệt runtime với migrator. |
| A1 | Tài khoản, hồ sơ, phiên/reset, sở thích và audit | 7 | `accounts`, `user_profiles`, `auth_sessions`, `password_reset_tokens`, `travel_interests`, `user_interests`, `admin_audit_logs`. Tạo `admin_user_directory` và kiểm tra grant trước khi mở Admin account API. |
| A2 | Khám phá cơ bản | 6 | `countries`, `regions`, `place_categories`, `places`, `place_images`, `place_opening_hours`. Seed địa lý và phân loại. Admin kiểm tra công bố catalog. |
| A3 | Chuyến đi và lịch thủ công | 5 | `trips`, `trip_destinations`, `trip_interests`, `trip_days`, `itinerary_activities`. Sau A1–A2. Giữ `source_template_id` và `ai_request_id` nullable, chưa thêm FK tới module chưa có. Đường ghi A3 chỉ tạo lịch nguồn `MANUAL`. |
| B1 | Mẫu lịch trình, mùa, sở thích địa điểm và trang chủ | 6 | `place_seasons`, `place_interests`, `itinerary_templates`, `template_days`, `template_activities`, `home_features`. Thêm FK `trips.source_template_id` sau khi tạo mẫu. Mở block ranking theo đánh giá sau B5. |
| B2 | AI Trip Planner | 2 | `ai_plan_requests`, `ai_plan_results`. Sau A3. Thêm FK ghép `itinerary_activities` → `ai_plan_requests` trước khi cho phép ghi nguồn AI. |
| B3 | Dịch vụ ngoài và lưu địa điểm | 2 | `place_external_listings`, `trip_saved_places`. Sau A2–A3. Bật hiển thị liên kết khi nguồn được duyệt. |
| B4 | Checklist và ngân sách | 6 | `packing_categories`, `packing_templates`, `packing_template_items`, `trip_packing_items`, `expense_categories`, `trip_expenses`. Sau A3. Tách hai migration checklist (4 bảng) và ngân sách (2 bảng) để hai thành viên review riêng. |
| B5 | Yêu thích, đánh giá và lịch sử | 4 | `favorite_places`, `favorite_templates`, `reviews`, `place_visits`. Sau A1–A3 và B1. Tạo hai view rating sau khi có `reviews`. |
| C | EXTENSION và OPTIONAL | 3 | Tách theo tính năng. `trip_members` và `trip_bookings` sau A3. `review_reports` sau B5. Mở route theo quyết định của nhóm. |

Mỗi đợt gồm DDL, index, seed và grants tối thiểu tương ứng. Chạy kiểm tra upgrade và smoke test trước khi bật API cần bảng mới. Các FK liên module gắn ở đợt tạo bảng đích. Hai backend dùng mapping và route tương ứng với schema đã triển khai. Trước khi có các bảng của B1, B3 và B5, API địa điểm trả danh sách rỗng hoặc giá trị chưa có cho các nhóm DTO tương ứng với tính năng chưa bật, tránh truy vấn bảng hoặc view chưa tạo. [Chiến lược migration](migration-strategy.md)

Kiểm tra tĩnh xác nhận cả 38 bảng CORE xuất hiện đúng một lần trong kế hoạch. Hai FK tham chiếu bảng ở đợt sau là `trips → itinerary_templates` và `itinerary_activities → ai_plan_requests`. Thứ tự này chưa được chạy thành migration Flyway.

## Kết luận

**CONDITIONAL PASS.** DDL dự thảo đã tạo thành công trên PostgreSQL 17.5, số liệu khớp và toàn bộ 41 tình huống chạy cuối đạt. Phase 01 đủ để bàn giao thiết kế và chia việc. Điều kiện để phát hành Phase 02 là hai thành viên duyệt hợp đồng và kiểm chứng migration, mapping, grants thật, kiểm tra quyền cấp bản ghi và các luồng ghi đồng thời trước khi áp dụng vào Supabase.

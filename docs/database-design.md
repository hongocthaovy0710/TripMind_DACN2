# Thiết kế cơ sở dữ liệu

Phase 01 đề xuất schema `tripmind` phiên bản `0.1.0-draft` trên PostgreSQL 17. User Backend và Admin Backend triển khai độc lập và dùng chung Database Contract. Môi trường dự kiến là Supabase `TripMind-DEV` tại Singapore, kết nối JDBC qua Session Pooler cổng 5432. [Kết nối PostgreSQL trên Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)

| Tài liệu | Nội dung |
| --- | --- |
| [ERD](database/erd.md) | Quan hệ tổng thể và theo module |
| [Data Dictionary](database/data-dictionary.md) | Tên cột, kiểu, mặc định, constraint và index chính xác |
| [SQL Schema](database/schema-draft.sql) | DDL dự thảo dùng để review và kiểm tra cục bộ |
| [Migration Strategy](database/migration-strategy.md) | Quyền sở hữu và thứ tự triển khai |
| [Admin Data Contract](database/admin-data-contract.md) | Phạm vi truy cập hai backend |
| [Design Decisions](database/design-decisions.md) | Giả định, mâu thuẫn và điểm cần xác nhận |
| [Validation Report](database/validation-report.md) | Kiểm chứng PostgreSQL, đối chiếu hợp đồng và điều kiện chuyển Phase 02 |
| [API Contract](api-documentation.md) | Định dạng và phân quyền API dự thảo |

## Mô hình logic

| Module | Mô hình và luồng dữ liệu |
| --- | --- |
| Tài khoản | Một `accounts` dùng vai trò `USER` hoặc `ADMIN`. Một User có tối đa một `user_profiles` và nhiều sở thích qua `user_interests`. Phiên và mã reset có vòng đời riêng. |
| Danh mục | `countries` → cây `regions` → `places`. `places.kind` phân loại điểm tham quan, khách sạn và nhà hàng. FK ghép ràng buộc đúng loại của `place_categories`. Mỗi địa điểm có ảnh, giờ mở cửa tuần, tháng phù hợp, sở thích và nguồn ngoài tùy điều khoản. |
| Trang chủ | `home_features` lên lịch hiển thị cho địa điểm hoặc mẫu. Xếp hạng địa điểm theo `popularity_score` hoặc điểm đã duyệt. Xếp hạng mẫu phổ biến theo số chuyến còn hiệu lực đã sao chép mẫu, chỉ hiện danh sách mẫu. Mẫu đánh giá cao xếp theo điểm, số lượt đánh giá và ID. Mẫu chưa có đánh giá có `ratingAverage=null`, `reviewCount=0`. |
| Chuyến đi | Chủ sở hữu → `trips` → khu vực qua `trip_destinations` → ngày qua `trip_days` → `itinerary_activities`. Nhiều ngày dùng cùng khu vực và một ngày có khu vực chính. Các hoạt động của ngày có thể ghé địa điểm ở khu vực khác đã chọn. `trip_saved_places` giữ các điểm đã lưu vào chuyến. |
| Mẫu lịch trình | `itinerary_templates` → `template_days` → `template_activities`. Sao chép trong giao dịch thành bản riêng với ngày thực tế, khu vực và chi phí giữ đơn vị gốc. Bản sao chỉnh sửa độc lập. |
| AI Trip Planner | `ai_plan_requests` theo dõi yêu cầu, retry, lỗi và phiên bản cơ sở. `ai_plan_results` giữ bản đề xuất có hạn. Duyệt áp dụng chuyển đề xuất thành ngày và hoạt động chuẩn hóa có nguồn `AI`. |
| Dịch vụ du lịch | `places` hỗ trợ loại dịch vụ và hạng sao khách sạn. `place_external_listings` quản lý từng nguồn và liên kết đặt ngoài. `trip_bookings` tùy chọn theo dõi lượt đặt cá nhân. |
| Thời tiết | User Backend lấy dự báo theo tọa độ và ngày địa phương khi cần. Cache TTL có thể dùng ở tầng ứng dụng nếu được nhà cung cấp cho phép. |
| Checklist và chi phí | Mục mẫu được sao chép từ `packing_templates` sang `trip_packing_items`. User có thể nhập tay hoặc lưu gợi ý AI. Ngân sách nằm trên chuyến, khoản chi thật nằm trong `trip_expenses` và phân nhóm bằng `expense_categories`. |
| Yêu thích, review | Hai bảng nối yêu thích cho địa điểm và mẫu. Review dùng hai FK đích có CHECK buộc chọn đúng một, và mỗi tài khoản chỉ có một review cho một đích. Sau khi duyệt, điểm trung bình tính qua view. |
| Lịch sử và bản đồ | Đếm chuyến `COMPLETED` chưa xóa. Hợp nhất xác nhận trong `place_visits` với hoạt động `DONE` của chuyến chủ sở hữu đã hoàn thành. Suy khu vực cấp tỉnh từ cây `regions` rồi nối `map_key` với bộ ranh giới. |
| Quản trị | Admin đọc danh mục dùng chung và projection tài khoản, điều hành nội dung, kiểm duyệt và ghi `admin_audit_logs`. Health lấy từ backend và hạ tầng vận hành. |

## Mô hình vật lý và quy ước

- Dùng UUID cho tài khoản, chuyến đi, mẫu và đối tượng API có vòng đời riêng. PostgreSQL 17 cung cấp `gen_random_uuid()`. Dùng BIGINT identity cho catalog nội bộ, ảnh, liên kết nguồn, mục mẫu và audit. Bảng nối dùng khóa ghép. PostgreSQL chưa cần extension ở Phase 01.
- Tiền dùng `numeric(19,4)` và code tiền tệ viết hoa. Service xác thực ISO 4217 và số chữ số lẻ của từng đồng. `trip_expenses.amount` dùng tiền tệ của chuyến. Khóa thay đổi tiền tệ sau khoản chi đầu tiên trong cùng giao dịch với thao tác ghi chi phí để tránh diễn giải lại số tiền. Không cộng estimate hoặc giá danh mục khác tiền tệ khi chưa có quy tắc quy đổi.
- Dùng `TIMESTAMPTZ` cho thời điểm, `DATE` cho ngày địa phương, `TIME` cho giờ địa phương. Lưu timezone IANA của từng ngày và dùng timezone địa điểm khi so giờ mở cửa. Một hoạt động qua nửa đêm tách theo ngày hoặc lưu dưới dạng hoạt động chưa gắn giờ. Giờ mở cửa qua ngày dùng `closes_next_day`.
- `created_at` có mặc định từ PostgreSQL. Service cập nhật `updated_at` ở mọi đường ghi tương ứng, kể cả truy vấn bulk, audit dùng thời điểm ghi. Dữ liệu nối đơn giản chỉ có timestamp khi nghiệp vụ cần. `archived_at` ẩn chuyến khỏi danh sách mặc định nhưng giữ lịch sử. `deleted_at` xóa mềm chuyến và loại khỏi API, lịch sử và thống kê. Danh mục và mẫu dùng trạng thái `ARCHIVED` hoặc `is_active=false`.
- `CASCADE` dành cho dữ liệu thành phần hoặc quan hệ ưu tiên cá nhân, ví dụ ngày/hoạt động khi purge chuyến. `RESTRICT` giữ bản ghi đang còn tham chiếu. `SET NULL` giữ bản sao hoặc hoạt động khi mất liên kết nguồn, riêng FK ghép AI chỉ đặt `ai_request_id` thành NULL. Ngày có FK tới chuyến để purge theo vòng đời chuyến, và FK tới điểm đến dùng `NO ACTION DEFERRABLE INITIALLY DEFERRED` để kiểm tra việc thay đổi khu vực tại cuối giao dịch. [PostgreSQL 17 Constraints](https://www.postgresql.org/docs/17/ddl-constraints.html)
- Chuẩn hóa quan hệ tới 3NF ở phần nghiệp vụ có cấu trúc. Hai cột lặp có chủ đích là `places.kind` (FK ghép kiểm loại) và `itinerary_activities.trip_id` (FK ghép kiểm ngày và yêu cầu AI cùng chuyến). JSONB chỉ dùng snapshot AI và đề xuất có phiên bản.
- Index hỗ trợ chuyến theo chủ và thời gian sửa, địa điểm theo khu vực/loại/trạng thái, lịch theo ngày và thứ tự, tìm yêu cầu AI đang chờ và lease hết hạn, chuỗi lịch sử, các đích review và hàng đợi kiểm duyệt. UNIQUE trên thứ tự có thể defer trong giao dịch sắp xếp. Tìm tên ban đầu dùng `ILIKE` có giới hạn kết quả. Đo `EXPLAIN ANALYZE` trên dữ liệu đại diện trước khi cân nhắc index tìm không dấu hoặc địa lý.

## Ranh giới Database và Service

| Database thực thi | Service thực thi |
| --- | --- |
| PK/FK, chống trùng yêu thích, review và ngày, đúng loại danh mục, đúng chuyến của ngày/AI, ngày bắt đầu/kết thúc hữu hạn và cách nhau tối đa 89 ngày, khung giờ từng hàng, số tiền hợp lệ, một job AI đang hoạt động trên mỗi chuyến và mốc kết thúc job từ lúc tạo trở đi. | Quyền sở hữu/ủy quyền, toàn bộ trạng thái chuyển tiếp, vai trò tài khoản tham gia, URL hợp lệ, timezone, danh mục sử dụng được, độ dài và nội dung trường cho phép. |
| UNIQUE thứ tự có thể defer, FK khu vực ghép cùng chuyến. | Khóa hàng chuyến trong giao dịch ghi dữ liệu con, đối chiếu phiên bản cho nội dung lịch, sắp xếp bằng hoán vị đầy đủ, bảo đảm ngày nằm trong khoảng chuyến và mẫu có ngày liên tiếp. Kiểm tra chu trình vùng trong giao dịch có tuần tự hóa thao tác đổi cha. |
| Hai mốc giờ hợp lệ trong một hàng. | Chặn trùng khoảng có giờ trong cùng ngày theo quy ước `[start,end)`. Kiểm tra giờ mở cửa và buffer di chuyển. Dữ liệu thiếu, ngoại lệ lịch mở cửa và dự báo cho tương lai là cảnh báo. Kiểm tra giờ DST không tồn tại hoặc mơ hồ theo timezone trước khi lưu. |
| Khoảng mở cửa trong từng hàng. | Kiểm tra chồng chéo theo tuần, cả khoảng qua nửa đêm. Khi lập lịch, chuyển giờ của ngày sang timezone địa điểm trước khi so. |
| Ràng buộc số tiền từng khoản, PK chứng cứ ghé thăm. | Tính tổng chi thật và số dư từ khoản chi. Xác nhận ghé chỉ cho chính mình nếu có quyền xem chuyến, ngày nằm trong chuyến và đã tới ngày địa phương. Quy tắc một lượt đến bao gồm xác nhận cá nhân hoặc hoạt động `DONE` của chính chuyến do User sở hữu và đã hoàn thành. Thành viên chia sẻ chỉ có lượt đến khi tự xác nhận. |

## Vòng đời và riêng tư

- Trip cho phép `DRAFT → PLANNED → IN_PROGRESS → COMPLETED` và hủy từ trạng thái chưa hoàn thành. Chuyến hoàn thành giữ nội dung lịch để làm lịch sử. Chủ chuyến được mở lại qua thao tác có kiểm tra trạng thái và version nếu cần sửa. Lưu trữ và xóa mềm độc lập với trạng thái nghiệp vụ.
- Chốt trạng thái công bố sau khi kiểm tra cha/con và đích đang hoạt động. Khi một địa điểm đã xuất hiện trong mẫu công khai bị ẩn, API công khai chỉ trả trường vị trí nếu địa điểm còn hiển thị. Lịch sử riêng giữ tham chiếu và tên hoạt động đã lưu. Ẩn khu vực kéo theo loại khỏi truy vấn khám phá các nội dung thuộc khu vực đó.
- AI lưu các mã vùng, số ngày, số người, ngân sách, sở thích, phương tiện, phong cách, giờ tham quan và ID điểm muốn ghé. Worker dùng các nguồn đã duyệt để đọc giờ mở cửa và thời gian di chuyển. Snapshot áp dụng allowlist và giới hạn kích thước. Worker nhận job theo giao dịch ngắn, tăng `attempt_count`, dùng lease có hạn và chỉ ghi kết quả nếu còn giữ đúng lần nhận. Apply kiểm tra chủ/quyền, job `SUCCEEDED`, hạn kết quả, `base_version` và thao tác thay thế lịch đã được xác nhận. Ghi lịch mới, tăng version và ghi `applied_at` trong cùng giao dịch. Dọn metadata/job theo lịch đã duyệt, giữ `source='AI'` trên hoạt động.
- Mẫu checklist sao chép độc lập, AI có thể tạo gợi ý theo yêu cầu, chỉ ghi mục đã chọn. Phạm vi dữ liệu dịch vụ, thời hạn và khả năng hiển thị kết quả theo nguồn phải được duyệt. Liên kết hết hạn bị ẩn ngay và dọn bằng tác vụ nền.
- Mật khẩu dùng encoder thích ứng của Spring Security. Token refresh/reset có entropy cao, database giữ digest 32 byte. Xoay refresh bằng cập nhật có điều kiện theo digest hiện tại để mỗi lần chỉ có một lần ghi thành công. Phát hành hoặc đổi mật khẩu làm mất hiệu lực token reset cũ. Xác minh trạng thái tài khoản và phiên khi nhận JWT trên API có đăng nhập. Khóa tài khoản hoặc đổi role qua vận hành thu hồi phiên. Tài khoản đóng được vô hiệu hóa và xử lý theo quy trình xóa/pseudonymize đã duyệt, ưu tiên bảo toàn audit và các FK nghiệp vụ.
- Database role riêng tách quyền hai backend. Service kiểm tra truy cập cấp bản ghi. Không đưa JDBC credential xuống client. [Admin Data Contract](database/admin-data-contract.md)

# Hợp đồng dữ liệu cho TripMind_Admin

**Schema** `tripmind` · **Phiên bản** `0.1.0-draft` · **PostgreSQL** 17

Cả hai repository triển khai cùng phiên bản hợp đồng. [SQL dự thảo](schema-draft.sql) xác định cấu trúc vật lý. [Data Dictionary](data-dictionary.md) xác định khóa, kiểu, mặc định, nullability, FK và index cho từng bảng. [ERD](erd.md) mô tả cardinality. Tên object trên JDBC/JPA dùng schema `tripmind` tường minh. Ánh xạ ví dụ `UUID` → Java `UUID`, `BIGINT` → `Long`, `NUMERIC` → `BigDecimal`, `TIMESTAMPTZ` → `Instant` hoặc `OffsetDateTime`, `DATE` → `LocalDate`, `TIME` → `LocalTime`.

## Bên sở hữu và quyền

| DB role đề xuất | Phạm vi |
| --- | --- |
| `tripmind_user_api` | `USAGE` trên schema, đọc danh mục và nội dung, thao tác tài khoản/profile/phiên/token reset, dữ liệu chuyến và yêu thích theo quyền ứng dụng. Ghi review hoặc báo cáo trong phạm vi tác giả. Khi tự đăng ký, chỉ cấp `INSERT (email, password_hash)` trên `accounts` để database dùng default cho `role` và `status`. Quyền UPDATE theo cột hoặc hàm giới hạn phải loại `role` và `status` khỏi đường ghi thông thường. Tách thao tác đóng tài khoản qua hàm nghiệp vụ. |
| `tripmind_admin_api` | `USAGE` trên schema, chỉ cấp quyền theo ma trận bên dưới. Dùng view cho thông tin User, thao tác trạng thái qua hàm hẹp. Runtime có thể xác minh phiên Admin qua issuer mà không đọc bảng phiên. |
| `tripmind_migrator` | Sở hữu schema và object, DDL, seed và grants. Credential chỉ dùng trong quy trình migration được duyệt. Không cần PostgreSQL superuser cho runtime. |

Mỗi backend có login riêng. Cấp quyền trên object mới theo từng role nghiệp vụ. Runtime không có quyền sở hữu, `CREATE`, `TRUNCATE`, `BYPASSRLS`, quyền grant lại hoặc membership vào role migration. Identity sequence chỉ cấp `USAGE` nếu luồng insert của role cần. Giữ schema ngoài danh sách expose của Supabase Data API, rà soát grants cho `PUBLIC`, `anon`, `authenticated` và role mặc định của platform trước khi phát hành. Ma trận là đặc tả cho migration quyền ở Phase 02.

Quyền insert theo cột chỉ có hiệu lực nếu runtime không đồng thời nhận `INSERT` trên cả bảng từ grant trực tiếp hoặc role khác. Luồng đăng ký phải phát SQL đúng hai cột cho phép, kể cả khi ORM mapping có thêm `role` và `status`. Kiểm thử tối thiểu gồm đăng ký bình thường và xác nhận runtime bị từ chối khi ghi hai cột quản trị. [PostgreSQL 17 GRANT](https://www.postgresql.org/docs/17/sql-grant.html)

| Nhóm đối tượng | User Backend | Admin Backend |
| --- | --- | --- |
| `countries`, `regions`, `travel_interests`, `place_categories`, `packing_categories`, `expense_categories` | Đọc danh mục. Dữ liệu mới chỉ chọn mục hoạt động. | Đọc, thêm, sửa. Cho phép ẩn mục có `is_active`. `countries.code` ổn định, sửa tên theo quy trình duyệt. |
| `places`, `itinerary_templates`, `packing_templates` | Đọc. Public chỉ đọc nội dung đủ điều kiện công bố. | Đọc, thêm, sửa và đổi trạng thái. Dùng `ARCHIVED` khi gỡ khỏi công bố. |
| `place_images`, `place_opening_hours`, `place_seasons`, `place_interests`, `place_external_listings`, `template_days`, `template_activities`, `home_features` | Đọc khi đích/cha đủ điều kiện. | Đọc, thêm, sửa. Xóa vật lý chỉ với mục nối/ảnh/giờ/mùa/listing, feature và thành phần mẫu lịch trình còn DRAFT qua luồng đã kiểm tra. Bảo vệ dữ liệu mẫu đã phát hành bằng chuyển trạng thái và quản lý bản sao. |
| `packing_template_items` | Đọc và sao chép khi mẫu đã xuất bản. | Đọc, thêm, sửa. Xóa mục chỉ trong mẫu DRAFT và bảo toàn bản sao riêng bằng FK. |
| `place_review_stats`, `template_review_stats` | Đọc thống kê công khai. | Chỉ đọc. |
| `admin_user_directory` | Không cần cấp. | Chỉ đọc `id`, `display_name`, `status`, `created_at` của `USER`. Có thể tìm theo UUID hoặc tên hiển thị. Hàm hẹp cho phép đổi `ACTIVE ↔ SUSPENDED` cho `USER`. |
| `reviews` | Đọc và chiếu nội dung được duyệt hoặc đánh giá của chính mình. Viết, sửa, rút qua thao tác tác giả, reset trạng thái/metadata khi gửi lại. | Đọc hàng đợi qua projection tối thiểu. Cập nhật kiểm duyệt `status`, `moderated_by`, `moderated_at`, `moderation_reason`, `updated_at` qua thao tác giới hạn. |
| `review_reports` · OPTIONAL | User gửi và đọc trạng thái báo cáo của chính mình. | Đọc projection hàng đợi, cập nhật trạng thái và trường xử lý qua thao tác giới hạn. Giới hạn ai được đọc `details`. |
| `admin_audit_logs` | Không cần cấp. | Đọc và ghi nối thêm cho chức năng được phép. Không sửa/xóa từ API. Lưu mã hành động, đối tượng, actor, request ID và thời điểm. |
| `accounts`, `user_profiles`, `user_interests`, `auth_sessions`, `password_reset_tokens` | Truy cập theo chức năng xác thực/hồ sơ và quyền sở hữu. | Không cấp trực tiếp. |
| `trips`, `trip_destinations`, `trip_interests`, `trip_members`, `trip_days`, `itinerary_activities`, `trip_saved_places`, `trip_packing_items` | Chủ sở hữu và projection theo quyền thành viên đã chấp nhận. Thành viên được mời chỉ đọc metadata lời mời của chính mình trước khi chấp nhận. Các trường tài chính và ghi chú riêng theo hợp đồng API. | Không cấp trực tiếp hay qua API Admin. |
| `ai_plan_requests`, `ai_plan_results`, `trip_bookings`, `trip_expenses` | Chủ chuyến. Worker AI có đường ghi nội bộ theo lease của job. | Không cấp trực tiếp hay qua API Admin. |
| `favorite_places`, `favorite_templates`, `place_visits` | Chỉ thao tác dữ liệu của tài khoản hiện tại. Khi ghi xác nhận đã ghé, kiểm tra thêm quyền xem chuyến. | Không cấp trực tiếp hay qua API Admin. |

Các thao tác bị giới hạn theo dòng/trạng thái phải kiểm tra trong service, ví dụ xóa mục mẫu chỉ khi cha DRAFT. Trường có nguy cơ bị ghi sai quyền như `accounts.role`, trạng thái review và dữ liệu kiểm duyệt dùng grant theo cột hoặc hàm giới hạn. Chỉ cấp đủ quyền để tra cứu projection và gọi thao tác đã duyệt. Khi dùng `SECURITY DEFINER` cho chuyển trạng thái User, cố định `search_path`, dùng tên đủ schema, thu hồi `EXECUTE` mặc định của `PUBLIC`, kiểm tra actor là account Admin hoạt động, khóa tài khoản đích, giới hạn chuyển trạng thái, thu hồi phiên khi khóa và ghi audit cùng giao dịch. Phase 02 sẽ thêm hàm và grants sau khi review. Ba view đã khai báo ở SQL draft gồm hai view thống kê và `admin_user_directory`.

Service User lấy `account_id` từ JWT đã xác minh và gắn vào mọi truy vấn tài nguyên riêng. Truy vấn con kiểm tra cùng `trip_id` và quyền tại thời điểm ghi. Thành viên chỉ có quyền sau khi ACCEPTED, và không thể cấp quyền mời, xóa chuyến, sửa chủ sở hữu, đọc booking hoặc tài chính của chủ. Truy cập trái quyền dùng 404 để tránh suy ra ID riêng. RLS có thể tăng bảo vệ sau khi nhóm thiết kế ngữ cảnh giao dịch. Kết nối JDBC xác thực với PostgreSQL bằng DB login và không tự chuyển claim JWT Spring thành policy context. Nếu bổ sung RLS, đặt context giao dịch bằng `SET LOCAL`/`set_config(..., true)` từ danh tính đã xác minh, đặt policy fail-closed, kiểm thử rollback và Hikari tái sử dụng kết nối. [PostgreSQL 17 Row Security Policies](https://www.postgresql.org/docs/17/ddl-rowsecurity.html)

## Cột của bảng Admin sử dụng

Đây là cột vật lý để đồng bộ mapping giữa hai repository. Quyền đọc/ghi từng trường theo ma trận phía trên. Tác vụ Admin nên lấy đúng trường qua projection và viết đúng tập cột, tránh map dữ liệu riêng tư vào DTO quản trị.

| Bảng | Cột và kiểu PostgreSQL |
| --- | --- |
| `travel_interests` | `id bigint`, `code varchar(40)`, `name varchar(100)`, `is_active boolean` |
| `countries` | `code varchar(2)`, `name varchar(120)` |
| `regions` | `id bigint`, `country_code varchar(2)`, `parent_region_id bigint`, `kind varchar(20)`, `code varchar(40)`, `name varchar(150)`, `time_zone varchar(64)`, `map_key varchar(100)`, `is_active boolean` |
| `place_categories` | `id bigint`, `kind varchar(14)`, `code varchar(40)`, `name varchar(100)`, `is_active boolean` |
| `places` | `id uuid`, `region_id bigint`, `category_id bigint`, `kind varchar(14)`, `slug varchar(160)`, `name varchar(180)`, `description text`, `address text`, `latitude numeric(9,6)`, `longitude numeric(9,6)`, `time_zone varchar(64)`, `price_from numeric(19,4)`, `price_to numeric(19,4)`, `currency_code varchar(3)`, `price_unit varchar(14)`, `visit_minutes smallint`, `hotel_stars smallint`, `popularity_score integer`, `status varchar(12)`, `created_at timestamptz`, `updated_at timestamptz` |
| `place_images` | `id bigint`, `place_id uuid`, `url text`, `alt_text varchar(180)`, `position smallint` |
| `place_opening_hours` | `place_id uuid`, `weekday smallint`, `opens_at time`, `closes_at time`, `closes_next_day boolean` |
| `place_seasons` | `place_id uuid`, `month smallint`, `note varchar(300)` |
| `place_interests` | `place_id uuid`, `interest_id bigint` |
| `place_external_listings` | `id bigint`, `place_id uuid`, `provider_code varchar(40)`, `external_id varchar(200)`, `booking_url text`, `external_rating numeric(4,2)`, `fetched_at timestamptz`, `expires_at timestamptz`, `is_active boolean` |
| `itinerary_templates` | `id uuid`, `primary_region_id bigint`, `slug varchar(160)`, `title varchar(180)`, `description text`, `cover_url text`, `status varchar(12)`, `created_at timestamptz`, `updated_at timestamptz`, `published_at timestamptz` |
| `template_days` | `id uuid`, `template_id uuid`, `region_id bigint`, `day_number smallint`, `time_zone varchar(64)`, `title varchar(180)` |
| `template_activities` | `id uuid`, `template_day_id uuid`, `place_id uuid`, `title varchar(180)`, `position smallint`, `starts_at time`, `ends_at time`, `travel_minutes smallint`, `transport_mode varchar(16)`, `estimated_cost numeric(19,4)`, `currency_code varchar(3)`, `notes text` |
| `home_features` | `id uuid`, `place_id uuid`, `template_id uuid`, `slot varchar(24)`, `title_override varchar(180)`, `position smallint`, `starts_at timestamptz`, `ends_at timestamptz`, `is_active boolean` |
| `packing_categories` | `id bigint`, `code varchar(40)`, `name varchar(100)`, `is_active boolean` |
| `packing_templates` | `id uuid`, `title varchar(180)`, `description text`, `status varchar(12)`, `created_at timestamptz`, `updated_at timestamptz` |
| `packing_template_items` | `id bigint`, `template_id uuid`, `category_id bigint`, `name varchar(140)`, `quantity smallint`, `notes varchar(500)` |
| `expense_categories` | `id bigint`, `code varchar(40)`, `name varchar(100)`, `is_active boolean` |
| `reviews` | `id uuid`, `account_id uuid`, `place_id uuid`, `template_id uuid`, `rating smallint`, `body varchar(2000)`, `status varchar(12)`, `moderated_by uuid`, `moderated_at timestamptz`, `moderation_reason varchar(300)`, `created_at timestamptz`, `updated_at timestamptz` |
| `review_reports` | `id uuid`, `review_id uuid`, `reported_by uuid`, `reason_code varchar(16)`, `details varchar(500)`, `status varchar(10)`, `resolved_by uuid`, `resolved_at timestamptz`, `created_at timestamptz` |
| `admin_audit_logs` | `id bigint`, `actor_id uuid`, `action varchar(60)`, `target_type varchar(40)`, `target_key varchar(120)`, `request_id uuid`, `created_at timestamptz` |

## Quan hệ quản trị

- `regions.country_code → countries.code`. FK `(parent_region_id, country_code) → regions(id, country_code)` giữ cây trong một quốc gia.
- `places.region_id → regions.id`. FK `(category_id, kind) → place_categories(id, kind)` ràng buộc loại. Ảnh, giờ, tháng, sở thích và listing tham chiếu `places.id`. `place_interests.interest_id → travel_interests.id`.
- `itinerary_templates.primary_region_id` và `template_days.region_id` cùng tham chiếu `regions.id`. Điều hướng lịch từ `template_days.template_id → itinerary_templates.id` và `template_activities.template_day_id → template_days.id`. Hoạt động có địa điểm dùng `template_activities.place_id → places.id`. `home_features` chọn đúng một `places.id` hoặc `itinerary_templates.id`.
- `packing_template_items` tham chiếu `packing_templates.id` và `packing_categories.id`. `expense_categories` được các khoản chi riêng của chuyến tham chiếu.
- `reviews` tham chiếu account của tác giả, Admin kiểm duyệt nếu có và đúng một đích. `review_reports` tham chiếu review, người gửi, người xử lý nếu có. `admin_audit_logs.actor_id → accounts.id`. Khóa đích audit là giá trị ghi nhận tại thời điểm hành động. Admin không join trực tiếp sang account để lấy PII.

## Bàn giao giữa hai repository

Flyway V005.1 đã áp dụng trên TripMind-DEV (`…qroprr`). Schema `tripmind` có 27 bảng nghiệp vụ. Ba bảng mới là `trip_companions`, `trip_saved_places` và `trip_external_places`. Người đồng hành lưu tên tùy chọn và không nhận quyền truy cập. Dữ liệu Geoapify đã xác minh thuộc chuyến đi riêng tư và giữ mã địa điểm cùng thông tin nguồn.

`tripmind_user_api` có quyền đọc và ghi người đồng hành, địa điểm nội bộ đã lưu. Với `trip_external_places`, role có quyền đọc, thêm và cập nhật riêng cột `is_saved`. FK của hoạt động ràng buộc địa điểm ngoài vào cùng chuyến đi. `tripmind_admin_api` không có quyền trên ba bảng này. Migration do TripMind_DACN2 quản lý.

- Review cùng tag/commit hợp đồng. Không chỉnh DDL, tạo migration độc lập hoặc bật `ddl-auto=update` trong Admin. Bên sở hữu Flyway phát hành schema trước khi hai repository đổi mapping. [Migration Strategy](migration-strategy.md)
- Cả nhóm xác nhận role/grants, owner migration, issuer và audience token, module Admin được cấp theo tác vụ, quy tắc công bố nội dung, retention, nguồn dữ liệu và phạm vi phần mở rộng. [Design Decisions](design-decisions.md)
- Khi thêm bảng/cột/trạng thái, cập nhật contract, migration, mapping hai bên và test truy cập âm tính. Luồng health dùng trạng thái tổng hợp từ backend và hạ tầng, không cần quyền đọc dữ liệu chuyến đi.

### Đồng bộ Admin với migration Phase 02

- Kiểm tra target đã được áp dụng trước khi thêm mapping. V004 có 18 bảng nền và view `admin_user_directory`. V010 bổ sung toàn bộ 38 bảng CORE và hai view điểm đánh giá. [Danh sách migration](migration-strategy.md)
- Map tên cột tường minh với schema `tripmind`. Tài khoản Admin đọc người dùng qua projection chỉ đọc của `admin_user_directory` gồm `id UUID`, `display_name VARCHAR(100)`, `status VARCHAR(14)` và `created_at TIMESTAMPTZ`. Dùng Spring Data Repository chỉ có truy vấn đọc hoặc DTO projection cho view. Quyền ghi của Admin sẽ đi qua grants/hàm nghiệp vụ đã duyệt ở PR tiếp theo.
- Kết nối bằng login runtime được cấp group role `tripmind_admin_api`. Dùng `ddl-auto=validate` sau khi các bảng/view đã map xuất hiện và luôn tắt Flyway runtime. Kiểm tra account projection đọc được và bảng tài khoản/phiên/chuyến riêng bị từ chối.

### Ranh giới token Phase 03

Backend User phát hành JWT cho role `USER` với issuer `tripmind-user-api` và audience `tripmind-user`. Backend Admin phụ trách Auth Admin với issuer, audience và signing key độc lập. Truy cập hash hoặc tạo phiên Admin cần đường cấp quyền riêng được hai thành viên duyệt. Mỗi backend cần chặn account `SUSPENDED` hoặc `CLOSED` khi đăng nhập và khi xác thực phiên.

Khi triển khai qua Session Pooler, Backend Admin dùng JDBC URL PostgreSQL có TLS, username theo dạng `<admin-runtime-login>.<project-ref>` và mật khẩu của login đó. Login nhận quyền qua `tripmind_admin_api`. Nhận credential qua kênh riêng của nhóm và lưu ngoài Git. Giữ Flyway tắt trong Backend Admin.

### Danh mục biên tập V005

- User role đọc danh mục. Admin role có quyền thêm và sửa khu vực, danh mục địa điểm, địa điểm, ảnh, mùa, thẻ sở thích, mẫu lịch trình và nội dung nổi bật. API Admin cần giới hạn xóa mục con theo trạng thái mẫu và kiểm tra điều kiện công bố trước khi ghi.
- Homepage đọc dữ liệu mới ở yêu cầu API tiếp theo. Chỉ hiện nội dung `PUBLISHED` của vùng/danh mục đang hoạt động. `home_features` chỉ hiện trong thời gian đã đặt và theo `position`. Ảnh mới dùng URL HTTPS được duyệt, các đường dẫn `/catalog-images/` dành cho ảnh đóng gói có ghi nhận tác giả.

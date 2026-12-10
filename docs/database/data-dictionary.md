# Data Dictionary

Schema `tripmind` phiên bản `0.1.0-draft` cho PostgreSQL 17. Dấu **—** trong cột mặc định nghĩa là không khai báo `DEFAULT`. PK mặc định là `NOT NULL`. PostgreSQL tạo index cho PK và UNIQUE, các index liệt kê riêng là index khai báo tường minh.

- [Tài khoản](#tài-khoản)
- [Địa lý và danh mục](#địa-lý-và-danh-mục)
- [Mẫu và trang chủ](#mẫu-và-trang-chủ)
- [Chuyến đi và lịch trình](#chuyến-đi-và-lịch-trình)
- [Checklist và ngân sách](#checklist-và-ngân-sách)
- [Tương tác, lịch sử và vận hành](#tương-tác-lịch-sử-và-vận-hành)

## Tài khoản

### `accounts` · CORE

Danh tính dùng chung cho User và Admin, chứa thông tin xác thực và trạng thái.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh tài khoản |
| `email` | `varchar(254)` | Có | — | Email đăng nhập đã chuẩn hóa chữ thường |
| `password_hash` | `text` | Có | — | Chuỗi hash mật khẩu do Spring Security tạo |
| `role` | `varchar(12)` | Có | `'USER'` | Vai trò ứng dụng |
| `status` | `varchar(14)` | Có | `'ACTIVE'` | Trạng thái truy cập |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- UNIQUE `(email)`
- CHECK `accounts_email_normalized` với `email = lower(btrim(email)) AND email <> ''`
- CHECK `accounts_role_valid` với `role IN ('USER', 'ADMIN')`
- CHECK `accounts_status_valid` với `status IN ('ACTIVE', 'SUSPENDED', 'CLOSED')`

### `user_profiles` · CORE

Hồ sơ cá nhân của tài khoản User.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | Có | — | Tài khoản sở hữu hồ sơ |
| `display_name` | `varchar(100)` | Có | — | Tên hiển thị |
| `avatar_url` | `text` | Không | — | URL ảnh đại diện |
| `bio` | `varchar(500)` | Không | — | Giới thiệu |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(account_id)`
- FK `(account_id) → accounts(id)`, `ON DELETE CASCADE`

### `auth_sessions` · CORE

Phiên đăng nhập có refresh token xoay vòng.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh phiên |
| `account_id` | `uuid` | Có | — | Tài khoản đăng nhập |
| `refresh_token_hash` | `bytea` | Có | — | Digest của refresh token hiện tại |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Bắt đầu phiên |
| `expires_at` | `timestamptz` | Có | — | Hạn tuyệt đối của phiên |
| `revoked_at` | `timestamptz` | Không | — | Lúc thu hồi phiên |

- PK `(id)`
- FK `(account_id) → accounts(id)`, `ON DELETE CASCADE`
- UNIQUE `(refresh_token_hash)`
- CHECK `auth_sessions_hash_size` với `octet_length(refresh_token_hash) = 32`
- CHECK `auth_sessions_expiry_valid` với `expires_at > created_at AND (revoked_at IS NULL OR revoked_at >= created_at)`
- INDEX `auth_sessions_account_idx (account_id)`
- INDEX `auth_sessions_expiry_idx (expires_at)`

### `password_reset_tokens` · CORE

Digest mã đặt lại mật khẩu một lần.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh yêu cầu |
| `account_id` | `uuid` | Có | — | Tài khoản đặt lại mật khẩu |
| `token_hash` | `bytea` | Có | — | Digest của mã ngẫu nhiên |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lúc phát hành |
| `expires_at` | `timestamptz` | Có | — | Lúc hết hạn |
| `used_at` | `timestamptz` | Không | — | Lúc dùng hoặc vô hiệu hóa |

- PK `(id)`
- FK `(account_id) → accounts(id)`, `ON DELETE CASCADE`
- UNIQUE `(token_hash)`
- CHECK `password_reset_tokens_hash_size` với `octet_length(token_hash) = 32`
- CHECK `password_reset_tokens_expiry_valid` với `expires_at > created_at AND (used_at IS NULL OR used_at >= created_at)`
- INDEX `password_reset_tokens_account_idx (account_id)`
- INDEX `password_reset_tokens_expiry_idx (expires_at)`

### `travel_interests` · CORE

Danh mục sở thích dùng cho hồ sơ, chuyến đi và xếp hạng gợi ý.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh sở thích |
| `code` | `varchar(40)` | Có | — | Mã ổn định |
| `name` | `varchar(100)` | Có | — | Tên hiển thị |
| `is_active` | `boolean` | Có | `true` | Có thể chọn cho dữ liệu mới |

- PK `(id)`
- UNIQUE `(code)`

### `user_interests` · CORE

Gán sở thích cho hồ sơ.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | Có | — | Hồ sơ User |
| `interest_id` | `bigint` | Có | — | Sở thích đã chọn |

- PK `(account_id, interest_id)`
- FK `(account_id) → user_profiles(account_id)`, `ON DELETE CASCADE`
- FK `(interest_id) → travel_interests(id)`, `ON DELETE RESTRICT`
- INDEX `user_interests_interest_idx (interest_id)`

## Địa lý và danh mục

### `countries` · CORE

Quốc gia dùng mã ISO 3166-1 alpha-2.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `code` | `varchar(2)` | Có | — | Mã quốc gia, ví dụ VN |
| `name` | `varchar(120)` | Có | — | Tên quốc gia |

- PK `(code)`
- CHECK `countries_code_valid` với `code ~ '^[A-Z]{2}$'`

### `regions` · CORE

Khu vực hành chính, hỗ trợ cây nhiều cấp trong một quốc gia.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh khu vực |
| `country_code` | `varchar(2)` | Có | — | Quốc gia |
| `parent_region_id` | `bigint` | Không | — | Khu vực cấp cha |
| `kind` | `varchar(20)` | Có | — | Cấp hành chính |
| `code` | `varchar(40)` | Có | — | Mã ổn định duy nhất trong quốc gia |
| `name` | `varchar(150)` | Có | — | Tên khu vực |
| `time_zone` | `varchar(64)` | Có | — | Timezone IANA mặc định |
| `map_key` | `varchar(100)` | Không | — | Khóa nối với dữ liệu bản đồ thuộc phiên bản nhóm chọn |
| `is_active` | `boolean` | Có | `true` | Khu vực còn được dùng trong danh mục |

- PK `(id)`
- FK `(country_code) → countries(code)`, `ON DELETE RESTRICT`
- FK `(parent_region_id, country_code) → regions(id, country_code)`, `ON DELETE RESTRICT`
- UNIQUE `(country_code, code)`
- UNIQUE `(id, country_code)`
- UNIQUE `(country_code, map_key)`
- CHECK `regions_parent_valid` với `parent_region_id IS NULL OR parent_region_id <> id`
- CHECK `regions_kind_valid` với `kind IN ('PROVINCE', 'DISTRICT', 'LOCALITY', 'OTHER')`
- INDEX `regions_parent_idx (parent_region_id, country_code)`

### `place_categories` · CORE

Danh mục địa điểm theo loại và phân nhóm chính.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh danh mục |
| `kind` | `varchar(14)` | Có | — | Loại địa điểm được phép |
| `code` | `varchar(40)` | Có | — | Mã danh mục trong loại |
| `name` | `varchar(100)` | Có | — | Tên hiển thị |
| `is_active` | `boolean` | Có | `true` | Có thể dùng cho địa điểm mới |

- PK `(id)`
- UNIQUE `(kind, code)`
- UNIQUE `(id, kind)`
- CHECK `place_categories_kind_valid` với `kind IN ('ATTRACTION', 'HOTEL', 'RESTAURANT')`

### `places` · CORE

Danh mục chung cho điểm tham quan, khách sạn và nhà hàng.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh địa điểm |
| `region_id` | `bigint` | Có | — | Khu vực trực tiếp |
| `category_id` | `bigint` | Có | — | Danh mục chính và loại dịch vụ |
| `kind` | `varchar(14)` | Có | — | Loại địa điểm |
| `slug` | `varchar(160)` | Có | — | Định danh địa điểm trong URL |
| `name` | `varchar(180)` | Có | — | Tên địa điểm |
| `description` | `text` | Không | — | Mô tả công khai |
| `address` | `text` | Không | — | Địa chỉ hiển thị |
| `latitude` | `numeric(9,6)` | Không | — | Vĩ độ |
| `longitude` | `numeric(9,6)` | Không | — | Kinh độ |
| `time_zone` | `varchar(64)` | Không | — | Timezone IANA riêng nếu khác khu vực |
| `price_from` | `numeric(19,4)` | Không | — | Giá tham khảo thấp nhất |
| `price_to` | `numeric(19,4)` | Không | — | Giá tham khảo cao nhất |
| `currency_code` | `varchar(3)` | Không | — | Tiền tệ của giá tham khảo |
| `price_unit` | `varchar(14)` | Không | — | Đơn vị tính giá |
| `visit_minutes` | `smallint` | Không | — | Thời gian tham quan dự kiến |
| `hotel_stars` | `smallint` | Không | — | Hạng sao của khách sạn |
| `popularity_score` | `integer` | Có | `0` | Điểm xếp hạng do Admin biên tập |
| `status` | `varchar(12)` | Có | `'DRAFT'` | Trạng thái công bố |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- FK `(region_id) → regions(id)`, `ON DELETE RESTRICT`
- FK `(category_id, kind) → place_categories(id, kind)`, `ON DELETE RESTRICT`
- UNIQUE `(slug)`
- CHECK `places_kind_valid` với `kind IN ('ATTRACTION', 'HOTEL', 'RESTAURANT')`
- CHECK `places_coordinates_valid` với `(latitude IS NULL AND longitude IS NULL) OR (latitude IS NOT NULL AND longitude IS NOT NULL AND latitude BETWEEN -90 AND 90 AND longitude BETWEEN -180 AND 180)`
- CHECK `places_price_valid` với `(price_from IS NULL AND price_to IS NULL AND currency_code IS NULL AND price_unit IS NULL) OR (price_from IS NOT NULL AND price_from >= 0 AND (price_to IS NULL OR price_to >= price_from) AND currency_code IS NOT NULL AND currency_code ~ '^[A-Z]{3}$' AND price_unit IS NOT NULL AND price_unit IN ('PER_PERSON', 'PER_NIGHT', 'PER_MEAL', 'PER_ENTRY'))`
- CHECK `places_visit_minutes_valid` với `visit_minutes > 0`
- CHECK `places_hotel_stars_valid` với `hotel_stars IS NULL OR (kind = 'HOTEL' AND hotel_stars BETWEEN 1 AND 5)`
- CHECK `places_popularity_valid` với `popularity_score >= 0`
- CHECK `places_status_valid` với `status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')`
- CHECK `places_finite_amounts` với `price_from <> 'NaN'::numeric AND price_to <> 'NaN'::numeric`
- INDEX `places_region_kind_status_idx (region_id, kind, status)`
- INDEX `places_category_kind_idx (category_id, kind)`
- INDEX `places_public_rank_idx (popularity_score DESC, id) WHERE status = 'PUBLISHED'`

### `place_images` · CORE

Ảnh địa điểm theo thứ tự hiển thị.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh ảnh |
| `place_id` | `uuid` | Có | — | Địa điểm |
| `url` | `text` | Có | — | URL ảnh đã được phép sử dụng |
| `alt_text` | `varchar(180)` | Không | — | Mô tả thay thế |
| `position` | `smallint` | Có | — | Thứ tự hiển thị bắt đầu từ 1 |

- PK `(id)`
- FK `(place_id) → places(id)`, `ON DELETE CASCADE`
- UNIQUE `(place_id, position)`
- CHECK `place_images_position_valid` với `position > 0`

### `place_opening_hours` · CORE

Các khoảng giờ mở cửa thường kỳ trong tuần.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `place_id` | `uuid` | Có | — | Địa điểm |
| `weekday` | `smallint` | Có | — | Thứ ISO từ 1 đến 7 |
| `opens_at` | `time` | Có | — | Giờ mở cửa địa phương |
| `closes_at` | `time` | Có | — | Giờ đóng cửa địa phương |
| `closes_next_day` | `boolean` | Có | `false` | Giờ đóng cửa thuộc ngày kế tiếp |

- PK `(place_id, weekday, opens_at)`
- FK `(place_id) → places(id)`, `ON DELETE CASCADE`
- CHECK `place_opening_hours_weekday_valid` với `weekday BETWEEN 1 AND 7`
- CHECK `place_opening_hours_interval_valid` với `opens_at < TIME '24:00' AND closes_at < TIME '24:00' AND ((NOT closes_next_day AND closes_at > opens_at) OR (closes_next_day AND closes_at <= opens_at))`

### `place_seasons` · CORE

Tháng được đề xuất ghé một địa điểm.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `place_id` | `uuid` | Có | — | Địa điểm giới thiệu theo mùa |
| `month` | `smallint` | Có | — | Tháng từ 1 đến 12 |
| `note` | `varchar(300)` | Không | — | Lý do gợi ý |

- PK `(place_id, month)`
- FK `(place_id) → places(id)`, `ON DELETE CASCADE`
- CHECK `place_seasons_month_valid` với `month BETWEEN 1 AND 12`
- INDEX `place_seasons_month_idx (month, place_id)`

### `place_interests` · CORE

Gắn sở thích cho địa điểm để cá nhân hóa gợi ý.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `place_id` | `uuid` | Có | — | Địa điểm |
| `interest_id` | `bigint` | Có | — | Sở thích phù hợp |

- PK `(place_id, interest_id)`
- FK `(place_id) → places(id)`, `ON DELETE CASCADE`
- FK `(interest_id) → travel_interests(id)`, `ON DELETE RESTRICT`
- INDEX `place_interests_interest_idx (interest_id, place_id)`

### `place_external_listings` · CORE

Liên kết nguồn và đặt dịch vụ bên ngoài theo quyền lưu trữ.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh liên kết |
| `place_id` | `uuid` | Có | — | Địa điểm nội bộ |
| `provider_code` | `varchar(40)` | Có | — | Mã nguồn đã được nhóm phê duyệt |
| `external_id` | `varchar(200)` | Không | — | Định danh tại nhà cung cấp nếu được phép lưu |
| `booking_url` | `text` | Không | — | URL đặt dịch vụ bên ngoài |
| `external_rating` | `numeric(4,2)` | Không | — | Điểm nguồn đã chuẩn hóa về thang 5 |
| `fetched_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lúc ghi nhận dữ liệu |
| `expires_at` | `timestamptz` | Không | — | Hạn lưu theo điều khoản nguồn |
| `is_active` | `boolean` | Có | `true` | Có thể hiển thị liên kết |

- PK `(id)`
- FK `(place_id) → places(id)`, `ON DELETE CASCADE`
- UNIQUE `(place_id, provider_code)`
- UNIQUE `(provider_code, external_id)`
- CHECK `place_external_listings_ref_valid` với `external_id IS NOT NULL OR booking_url IS NOT NULL`
- CHECK `place_external_listings_rating_valid` với `external_rating BETWEEN 0 AND 5`
- CHECK `place_external_listings_expiry_valid` với `expires_at > fetched_at`
- INDEX `place_external_listings_expiry_idx (expires_at) WHERE expires_at IS NOT NULL`

## Mẫu và trang chủ

### `itinerary_templates` · CORE

Lịch trình mẫu công khai do Admin biên tập.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh mẫu |
| `primary_region_id` | `bigint` | Có | — | Khu vực chính dùng để tìm mẫu |
| `slug` | `varchar(160)` | Có | — | Định danh trong URL |
| `title` | `varchar(180)` | Có | — | Tiêu đề công khai |
| `description` | `text` | Không | — | Tóm tắt lịch trình |
| `cover_url` | `text` | Không | — | URL ảnh bìa |
| `status` | `varchar(12)` | Có | `'DRAFT'` | Trạng thái công bố |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |
| `published_at` | `timestamptz` | Không | — | Lần công bố gần nhất |

- PK `(id)`
- FK `(primary_region_id) → regions(id)`, `ON DELETE RESTRICT`
- UNIQUE `(slug)`
- CHECK `itinerary_templates_status_valid` với `status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')`
- CHECK `itinerary_templates_publish_time` với `status <> 'PUBLISHED' OR published_at IS NOT NULL`
- INDEX `itinerary_templates_region_status_idx (primary_region_id, status)`
- INDEX `itinerary_templates_public_date_idx (published_at DESC, id) WHERE status = 'PUBLISHED'`

### `template_days` · CORE

Ngày tương đối của mẫu có khu vực và timezone riêng.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh ngày mẫu |
| `template_id` | `uuid` | Có | — | Mẫu sở hữu |
| `region_id` | `bigint` | Có | — | Khu vực chính của ngày |
| `day_number` | `smallint` | Có | — | Ngày tính từ 1 |
| `time_zone` | `varchar(64)` | Có | — | Timezone IANA áp dụng cho lịch của ngày |
| `title` | `varchar(180)` | Không | — | Tên ngày |

- PK `(id)`
- FK `(template_id) → itinerary_templates(id)`, `ON DELETE CASCADE`
- FK `(region_id) → regions(id)`, `ON DELETE RESTRICT`
- UNIQUE `(template_id, day_number)`
- CHECK `template_days_number_valid` với `day_number BETWEEN 1 AND 90`
- INDEX `template_days_region_idx (region_id)`

### `template_activities` · CORE

Hoạt động được sao chép từ ngày mẫu sang lịch cá nhân.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh hoạt động mẫu |
| `template_day_id` | `uuid` | Có | — | Ngày mẫu chứa hoạt động |
| `place_id` | `uuid` | Không | — | Điểm ghé từ danh mục, rỗng cho hoạt động tự do |
| `title` | `varchar(180)` | Có | — | Tên hoạt động |
| `position` | `smallint` | Có | — | Vị trí bắt đầu từ 1 |
| `starts_at` | `time` | Không | — | Giờ bắt đầu trong timezone của ngày |
| `ends_at` | `time` | Không | — | Giờ kết thúc trong timezone của ngày |
| `travel_minutes` | `smallint` | Không | — | Số phút di chuyển từ hoạt động trước |
| `transport_mode` | `varchar(16)` | Không | — | Phương tiện di chuyển |
| `estimated_cost` | `numeric(19,4)` | Không | — | Tổng chi phí dự kiến cho hoạt động |
| `currency_code` | `varchar(3)` | Không | — | Tiền tệ của chi phí |
| `notes` | `text` | Không | — | Ghi chú công khai |

- PK `(id)`
- FK `(template_day_id) → template_days(id)`, `ON DELETE CASCADE`
- FK `(place_id) → places(id)`, `ON DELETE RESTRICT`
- UNIQUE `(template_day_id, position)` `DEFERRABLE INITIALLY IMMEDIATE`
- CHECK `template_activities_position_valid` với `position > 0`
- CHECK `template_activities_time_valid` với `(starts_at IS NULL AND ends_at IS NULL) OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at AND ends_at < TIME '24:00')`
- CHECK `template_activities_travel_valid` với `travel_minutes >= 0`
- CHECK `template_activities_transport_valid` với `transport_mode IN ('WALK', 'BIKE', 'CAR', 'MOTORBIKE', 'PUBLIC_TRANSIT', 'OTHER')`
- CHECK `template_activities_cost_valid` với `(estimated_cost IS NULL AND currency_code IS NULL) OR (estimated_cost IS NOT NULL AND estimated_cost >= 0 AND currency_code IS NOT NULL AND currency_code ~ '^[A-Z]{3}$')`
- CHECK `template_activities_finite_amounts` với `estimated_cost <> 'NaN'::numeric`
- INDEX `template_activities_place_idx (place_id)`

### `home_features` · CORE

Nội dung nổi bật của trang chủ trỏ đến đúng một địa điểm hoặc mẫu.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh mục nổi bật |
| `place_id` | `uuid` | Không | — | Địa điểm được chọn |
| `template_id` | `uuid` | Không | — | Mẫu được chọn |
| `slot` | `varchar(24)` | Có | — | Vị trí nội dung trên trang chủ |
| `title_override` | `varchar(180)` | Không | — | Tiêu đề biên tập riêng |
| `position` | `smallint` | Có | — | Thứ tự trong vị trí nội dung |
| `starts_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Bắt đầu hiển thị |
| `ends_at` | `timestamptz` | Không | — | Kết thúc hiển thị |
| `is_active` | `boolean` | Có | `true` | Admin cho phép hiển thị |

- PK `(id)`
- FK `(place_id) → places(id)`, `ON DELETE RESTRICT`
- FK `(template_id) → itinerary_templates(id)`, `ON DELETE RESTRICT`
- CHECK `home_features_target_valid` với `num_nonnulls(place_id, template_id) = 1`
- CHECK `home_features_slot_valid` với `slot IN ('HERO', 'FEATURED_PLACE', 'FEATURED_TEMPLATE') AND (slot <> 'FEATURED_PLACE' OR place_id IS NOT NULL) AND (slot <> 'FEATURED_TEMPLATE' OR template_id IS NOT NULL)`
- CHECK `home_features_window_valid` với `position > 0 AND (ends_at IS NULL OR ends_at > starts_at)`
- INDEX `home_features_slot_idx (slot, position, id) WHERE is_active`
- INDEX `home_features_place_idx (place_id)`
- INDEX `home_features_template_idx (template_id)`

## Chuyến đi và lịch trình

### `trips` · CORE

Chuyến đi riêng tư và dữ liệu chung của lịch trình.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh chuyến đi |
| `owner_id` | `uuid` | Có | — | Tài khoản User sở hữu |
| `source_template_id` | `uuid` | Không | — | Mẫu dùng làm nguồn ban đầu |
| `title` | `varchar(180)` | Có | — | Tên chuyến đi |
| `start_date` | `date` | Có | — | Ngày bắt đầu |
| `end_date` | `date` | Có | — | Ngày kết thúc |
| `party_size` | `smallint` | Có | `1` | Số người dự kiến, gồm người không có tài khoản |
| `travel_style` | `varchar(16)` | Không | — | Phong cách lập kế hoạch |
| `transport_mode` | `varchar(16)` | Không | — | Phương tiện ưu tiên |
| `status` | `varchar(12)` | Có | `'DRAFT'` | Trạng thái nghiệp vụ |
| `currency_code` | `varchar(3)` | Có | `'VND'` | Đơn vị của ngân sách và tổng chi phí chuyến |
| `budget_amount` | `numeric(19,4)` | Không | — | Ngân sách tổng dự kiến |
| `version` | `bigint` | Có | `0` | Phiên bản dùng cho sửa đồng thời |
| `completed_at` | `timestamptz` | Không | — | Lúc xác nhận hoàn thành |
| `archived_at` | `timestamptz` | Không | — | Lúc đưa vào lưu trữ |
| `deleted_at` | `timestamptz` | Không | — | Lúc xóa mềm |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần thay đổi gần nhất |

- PK `(id)`
- FK `(owner_id) → accounts(id)`, `ON DELETE RESTRICT`
- FK `(source_template_id) → itinerary_templates(id)`, `ON DELETE SET NULL`
- CHECK `trips_dates_valid` với `CASE WHEN isfinite(start_date) AND isfinite(end_date) THEN end_date - start_date BETWEEN 0 AND 89 ELSE false END`
- CHECK `trips_party_size_valid` với `party_size BETWEEN 1 AND 100`
- CHECK `trips_style_valid` với `travel_style IN ('RELAXED', 'BALANCED', 'PACKED')`
- CHECK `trips_transport_valid` với `transport_mode IN ('WALK', 'BIKE', 'CAR', 'MOTORBIKE', 'PUBLIC_TRANSIT', 'OTHER')`
- CHECK `trips_status_valid` với `status IN ('DRAFT', 'PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')`
- CHECK `trips_completion_valid` với `(status = 'COMPLETED') = (completed_at IS NOT NULL)`
- CHECK `trips_budget_valid` với `budget_amount >= 0`
- CHECK `trips_currency_valid` với `currency_code ~ '^[A-Z]{3}$'`
- CHECK `trips_version_valid` với `version >= 0`
- CHECK `trips_finite_amounts` với `budget_amount <> 'NaN'::numeric`
- INDEX `trips_owner_list_idx (owner_id, updated_at DESC, id)`
- INDEX `trips_source_template_idx (source_template_id)`

### `trip_destinations` · CORE

Danh sách khu vực được chọn theo thứ tự hành trình.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Có | — | Chuyến đi |
| `region_id` | `bigint` | Có | — | Khu vực dự kiến ghé |
| `position` | `smallint` | Có | — | Thứ tự điểm đến bắt đầu từ 1 |

- PK `(trip_id, region_id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(region_id) → regions(id)`, `ON DELETE RESTRICT`
- UNIQUE `(trip_id, position)` `DEFERRABLE INITIALLY IMMEDIATE`
- CHECK `trip_destinations_position_valid` với `position > 0`
- INDEX `trip_destinations_region_idx (region_id)`

### `trip_interests` · CORE

Sở thích của một chuyến đi, độc lập với sở thích hồ sơ.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Có | — | Chuyến đi |
| `interest_id` | `bigint` | Có | — | Sở thích đã chọn |

- PK `(trip_id, interest_id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(interest_id) → travel_interests(id)`, `ON DELETE RESTRICT`
- INDEX `trip_interests_interest_idx (interest_id)`

### `trip_members` · EXTENSION

Mời hoặc chia sẻ chuyến đi với User đã có tài khoản.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Có | — | Chuyến được chia sẻ |
| `account_id` | `uuid` | Có | — | Người được mời |
| `access_role` | `varchar(8)` | Có | `'VIEWER'` | Quyền cộng tác |
| `status` | `varchar(10)` | Có | `'INVITED'` | Trạng thái lời mời |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm gửi lời mời |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần thay đổi gần nhất |

- PK `(trip_id, account_id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(account_id) → accounts(id)`, `ON DELETE RESTRICT`
- CHECK `trip_members_role_valid` với `access_role IN ('VIEWER', 'EDITOR')`
- CHECK `trip_members_status_valid` với `status IN ('INVITED', 'ACCEPTED', 'DECLINED', 'REMOVED')`
- INDEX `trip_members_account_idx (account_id, status, trip_id)`

### `trip_days` · CORE

Ngày trong chuyến đi, neo giờ theo timezone IANA của ngày.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh ngày |
| `trip_id` | `uuid` | Có | — | Chuyến đi sở hữu ngày |
| `region_id` | `bigint` | Có | — | Khu vực chính của ngày |
| `travel_date` | `date` | Có | — | Ngày theo lịch địa phương |
| `time_zone` | `varchar(64)` | Có | — | Timezone của giờ hoạt động trong ngày |
| `title` | `varchar(180)` | Không | — | Tên ngày |

- PK `(id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(trip_id, region_id) → trip_destinations(trip_id, region_id)`, `ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED`
- UNIQUE `(trip_id, travel_date)`
- UNIQUE `(trip_id, id)`
- INDEX `trip_days_destination_idx (trip_id, region_id)`

### `ai_plan_requests` · CORE

Yêu cầu AI bất đồng bộ, có snapshot đầu vào tối thiểu và vòng đời rõ ràng.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh tác vụ |
| `trip_id` | `uuid` | Có | — | Chuyến đi được lập lịch |
| `requested_by` | `uuid` | Có | — | User gửi yêu cầu |
| `client_request_id` | `uuid` | Có | — | Khóa chống gửi lặp |
| `base_version` | `bigint` | Có | — | Phiên bản chuyến đi ở lúc gửi |
| `input_snapshot` | `jsonb` | Có | — | Tham số lập kế hoạch đã lọc theo allowlist |
| `status` | `varchar(12)` | Có | `'QUEUED'` | Trạng thái xử lý |
| `provider_code` | `varchar(40)` | Không | — | Mã tích hợp AI |
| `error_code` | `varchar(60)` | Không | — | Mã lỗi đã làm sạch |
| `attempt_count` | `smallint` | Có | `0` | Số lần nhận tác vụ |
| `lease_until` | `timestamptz` | Không | — | Thời hạn giữ quyền nhận việc |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm gửi |
| `finished_at` | `timestamptz` | Không | — | Thời điểm kết thúc gọi AI hoặc hủy |
| `applied_at` | `timestamptz` | Không | — | Thời điểm áp dụng kết quả |

- PK `(id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(requested_by) → accounts(id)`, `ON DELETE RESTRICT`
- UNIQUE `(trip_id, requested_by, client_request_id)`
- UNIQUE `(trip_id, id)`
- CHECK `ai_plan_requests_status_valid` với `status IN ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED')`
- CHECK `ai_plan_requests_input_object` với `jsonb_typeof(input_snapshot) = 'object'`
- CHECK `ai_plan_requests_version_valid` với `base_version >= 0 AND attempt_count >= 0`
- CHECK `ai_plan_requests_lease_valid` với `(status = 'RUNNING') = (lease_until IS NOT NULL)`
- CHECK `ai_plan_requests_finish_valid` với `(status IN ('SUCCEEDED', 'FAILED', 'CANCELLED')) = (finished_at IS NOT NULL) AND (finished_at IS NULL OR finished_at >= created_at)`
- CHECK `ai_plan_requests_error_valid` với `(status = 'FAILED') = (error_code IS NOT NULL)`
- CHECK `ai_plan_requests_apply_valid` với `applied_at IS NULL OR (status = 'SUCCEEDED' AND applied_at >= finished_at)`
- INDEX `ai_plan_requests_queue_idx (created_at, id) WHERE status = 'QUEUED'`
- INDEX `ai_plan_requests_recovery_idx (lease_until) WHERE status = 'RUNNING'`
- INDEX `ai_plan_requests_requester_idx (requested_by)`
- UNIQUE INDEX `ai_plan_requests_one_active_idx (trip_id) WHERE status IN ('QUEUED', 'RUNNING')`

### `itinerary_activities` · CORE

Hoạt động thủ công, sao chép từ mẫu hoặc do AI tạo trong lịch trình cá nhân.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh hoạt động |
| `trip_id` | `uuid` | Có | — | Chuyến đi dùng để ràng buộc quan hệ cùng chuyến |
| `trip_day_id` | `uuid` | Có | — | Ngày chứa hoạt động |
| `place_id` | `uuid` | Không | — | Điểm ghé từ danh mục, rỗng cho hoạt động tự do |
| `ai_request_id` | `uuid` | Không | — | Yêu cầu AI đã tạo hoạt động |
| `source` | `varchar(10)` | Có | `'MANUAL'` | Nguồn tạo ban đầu, giữ nguyên khi chỉnh sửa |
| `title` | `varchar(180)` | Có | — | Tên hoạt động |
| `position` | `smallint` | Có | — | Thứ tự bắt đầu từ 1 |
| `starts_at` | `time` | Không | — | Giờ bắt đầu theo timezone của ngày |
| `ends_at` | `time` | Không | — | Giờ kết thúc theo timezone của ngày |
| `travel_minutes` | `smallint` | Không | — | Số phút di chuyển từ hoạt động trước |
| `transport_mode` | `varchar(16)` | Không | — | Phương tiện di chuyển |
| `estimated_cost` | `numeric(19,4)` | Không | — | Tổng chi phí dự kiến cho hoạt động |
| `currency_code` | `varchar(3)` | Không | — | Tiền tệ của chi phí |
| `notes` | `text` | Không | — | Ghi chú riêng tư |
| `status` | `varchar(10)` | Có | `'PLANNED'` | Trạng thái hoàn thành |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- FK `(trip_id, trip_day_id) → trip_days(trip_id, id)`, `ON DELETE CASCADE`
- FK `(place_id) → places(id)`, `ON DELETE RESTRICT`
- FK `(trip_id, ai_request_id) → ai_plan_requests(trip_id, id)`, `ON DELETE SET NULL (ai_request_id)`
- UNIQUE `(trip_day_id, position)` `DEFERRABLE INITIALLY IMMEDIATE`
- CHECK `itinerary_activities_source_valid` với `source IN ('MANUAL', 'AI', 'TEMPLATE') AND (ai_request_id IS NULL OR source = 'AI')`
- CHECK `itinerary_activities_position_valid` với `position > 0`
- CHECK `itinerary_activities_time_valid` với `(starts_at IS NULL AND ends_at IS NULL) OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at AND ends_at < TIME '24:00')`
- CHECK `itinerary_activities_travel_valid` với `travel_minutes >= 0`
- CHECK `itinerary_activities_transport_valid` với `transport_mode IN ('WALK', 'BIKE', 'CAR', 'MOTORBIKE', 'PUBLIC_TRANSIT', 'OTHER')`
- CHECK `itinerary_activities_cost_valid` với `(estimated_cost IS NULL AND currency_code IS NULL) OR (estimated_cost IS NOT NULL AND estimated_cost >= 0 AND currency_code IS NOT NULL AND currency_code ~ '^[A-Z]{3}$')`
- CHECK `itinerary_activities_status_valid` với `status IN ('PLANNED', 'DONE', 'SKIPPED')`
- CHECK `itinerary_activities_finite_amounts` với `estimated_cost <> 'NaN'::numeric`
- INDEX `itinerary_activities_day_idx (trip_id, trip_day_id)`
- INDEX `itinerary_activities_place_idx (place_id)`
- INDEX `itinerary_activities_ai_idx (trip_id, ai_request_id) WHERE ai_request_id IS NOT NULL`

### `ai_plan_results` · CORE

Bản đề xuất AI đã chuẩn hóa, dùng tạm trước khi áp dụng.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `request_id` | `uuid` | Có | — | Yêu cầu tạo kết quả |
| `proposal` | `jsonb` | Có | — | Đề xuất có phiên bản cấu trúc và trường đã lọc |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lúc nhận kết quả |
| `expires_at` | `timestamptz` | Có | — | Thời điểm dọn bản đề xuất |

- PK `(request_id)`
- FK `(request_id) → ai_plan_requests(id)`, `ON DELETE CASCADE`
- CHECK `ai_plan_results_proposal_object` với `jsonb_typeof(proposal) = 'object'`
- CHECK `ai_plan_results_expiry_valid` với `expires_at > created_at`
- INDEX `ai_plan_results_expiry_idx (expires_at)`

### `trip_saved_places` · CORE

Khách sạn, nhà hàng hoặc điểm ghé lưu vào một chuyến cụ thể.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Có | — | Chuyến đi |
| `place_id` | `uuid` | Có | — | Địa điểm lưu |
| `notes` | `varchar(500)` | Không | — | Ghi chú riêng tư |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm lưu |

- PK `(trip_id, place_id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(place_id) → places(id)`, `ON DELETE RESTRICT`
- INDEX `trip_saved_places_place_idx (place_id)`

### `trip_bookings` · OPTIONAL

Theo dõi lượt đặt bên ngoài do User nhập hoặc đồng bộ hợp lệ.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh bản ghi đặt |
| `trip_id` | `uuid` | Có | — | Chuyến đi theo dõi lượt đặt |
| `place_id` | `uuid` | Không | — | Địa điểm nội bộ nếu tìm được |
| `service_name` | `varchar(180)` | Có | — | Tên dịch vụ có thể nhập thủ công |
| `source` | `varchar(12)` | Có | `'MANUAL'` | Nguồn bản ghi |
| `provider_code` | `varchar(40)` | Không | — | Mã nhà cung cấp |
| `external_reference` | `varchar(180)` | Không | — | Mã đặt, truy cập theo quyền User |
| `status` | `varchar(12)` | Có | `'PENDING'` | Trạng thái theo dõi |
| `service_start_date` | `date` | Không | — | Ngày bắt đầu dịch vụ |
| `service_end_date` | `date` | Không | — | Ngày kết thúc dịch vụ |
| `notes` | `varchar(500)` | Không | — | Ghi chú riêng tư |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(place_id) → places(id)`, `ON DELETE SET NULL`
- CHECK `trip_bookings_source_valid` với `source IN ('MANUAL', 'PROVIDER') AND (source <> 'PROVIDER' OR (provider_code IS NOT NULL AND external_reference IS NOT NULL))`
- CHECK `trip_bookings_status_valid` với `status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')`
- CHECK `trip_bookings_dates_valid` với `service_end_date IS NULL OR (service_start_date IS NOT NULL AND service_end_date >= service_start_date)`
- INDEX `trip_bookings_trip_idx (trip_id, service_start_date, id)`
- INDEX `trip_bookings_place_idx (place_id)`
- UNIQUE INDEX `trip_bookings_reference_idx (trip_id, provider_code, external_reference) WHERE provider_code IS NOT NULL AND external_reference IS NOT NULL`

## Checklist và ngân sách

### `packing_categories` · CORE

Danh mục đồ dùng dùng chung cho mẫu và chuyến đi.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh danh mục |
| `code` | `varchar(40)` | Có | — | Mã ổn định |
| `name` | `varchar(100)` | Có | — | Tên hiển thị |
| `is_active` | `boolean` | Có | `true` | Có thể chọn cho mục mới |

- PK `(id)`
- UNIQUE `(code)`

### `packing_templates` · CORE

Checklist mẫu do Admin biên tập.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh checklist mẫu |
| `title` | `varchar(180)` | Có | — | Tên mẫu |
| `description` | `text` | Không | — | Mô tả công khai |
| `status` | `varchar(12)` | Có | `'DRAFT'` | Trạng thái công bố |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- CHECK `packing_templates_status_valid` với `status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')`
- INDEX `packing_templates_status_idx (status, id)`

### `packing_template_items` · CORE

Đồ dùng và số lượng gợi ý trong checklist mẫu.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh mục mẫu |
| `template_id` | `uuid` | Có | — | Checklist mẫu |
| `category_id` | `bigint` | Có | — | Danh mục đồ dùng |
| `name` | `varchar(140)` | Có | — | Tên đồ dùng |
| `quantity` | `smallint` | Có | `1` | Số lượng gợi ý |
| `notes` | `varchar(500)` | Không | — | Ghi chú công khai |

- PK `(id)`
- FK `(template_id) → packing_templates(id)`, `ON DELETE CASCADE`
- FK `(category_id) → packing_categories(id)`, `ON DELETE RESTRICT`
- UNIQUE `(template_id, category_id, name)`
- CHECK `packing_template_items_quantity_valid` với `quantity > 0`
- INDEX `packing_template_items_category_idx (category_id)`

### `trip_packing_items` · CORE

Checklist riêng của chuyến đi, cho phép nhập tay, sao chép mẫu hoặc nhận AI gợi ý.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh mục checklist |
| `trip_id` | `uuid` | Có | — | Chuyến đi |
| `category_id` | `bigint` | Có | — | Danh mục đồ dùng |
| `source_template_item_id` | `bigint` | Không | — | Mục mẫu được sao chép |
| `source` | `varchar(10)` | Có | `'MANUAL'` | Nguồn tạo ban đầu |
| `name` | `varchar(140)` | Có | — | Tên đồ dùng |
| `quantity` | `smallint` | Có | `1` | Số lượng cần chuẩn bị |
| `is_packed` | `boolean` | Có | `false` | Đã chuẩn bị |
| `notes` | `varchar(500)` | Không | — | Ghi chú riêng |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(category_id) → packing_categories(id)`, `ON DELETE RESTRICT`
- FK `(source_template_item_id) → packing_template_items(id)`, `ON DELETE SET NULL`
- UNIQUE `(trip_id, category_id, name)`
- CHECK `trip_packing_items_source_valid` với `source IN ('MANUAL', 'TEMPLATE', 'AI') AND (source_template_item_id IS NULL OR source = 'TEMPLATE')`
- CHECK `trip_packing_items_quantity_valid` với `quantity > 0`
- INDEX `trip_packing_items_category_idx (category_id)`
- INDEX `trip_packing_items_template_idx (source_template_item_id)`

### `expense_categories` · CORE

Danh mục chi gồm lưu trú, ăn uống, di chuyển, tham quan, mua sắm và chi khác.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh danh mục |
| `code` | `varchar(40)` | Có | — | Mã ổn định |
| `name` | `varchar(100)` | Có | — | Tên hiển thị |
| `is_active` | `boolean` | Có | `true` | Có thể chọn cho khoản chi mới |

- PK `(id)`
- UNIQUE `(code)`

### `trip_expenses` · CORE

Chi phí thực tế nhập theo tiền tệ thống nhất của chuyến đi.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh khoản chi |
| `trip_id` | `uuid` | Có | — | Chuyến đi sở hữu |
| `category_id` | `bigint` | Có | — | Danh mục chi |
| `description` | `varchar(180)` | Có | — | Nội dung khoản chi |
| `amount` | `numeric(19,4)` | Có | — | Số tiền theo tiền tệ của chuyến đi |
| `spent_on` | `date` | Có | — | Ngày chi theo lịch địa phương, có thể trước ngày đi |
| `notes` | `varchar(500)` | Không | — | Ghi chú riêng |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(category_id) → expense_categories(id)`, `ON DELETE RESTRICT`
- CHECK `trip_expenses_amount_valid` với `amount > 0`
- CHECK `trip_expenses_finite_amounts` với `amount <> 'NaN'::numeric`
- INDEX `trip_expenses_trip_date_idx (trip_id, spent_on DESC, id)`
- INDEX `trip_expenses_category_idx (category_id)`

## Tương tác, lịch sử và vận hành

### `favorite_places` · CORE

Địa điểm yêu thích, gồm điểm tham quan, khách sạn và nhà hàng.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | Có | — | Tài khoản User |
| `place_id` | `uuid` | Có | — | Địa điểm yêu thích |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lúc đánh dấu |

- PK `(account_id, place_id)`
- FK `(account_id) → accounts(id)`, `ON DELETE CASCADE`
- FK `(place_id) → places(id)`, `ON DELETE CASCADE`
- INDEX `favorite_places_account_date_idx (account_id, created_at DESC, place_id)`
- INDEX `favorite_places_place_idx (place_id)`

### `favorite_templates` · CORE

Lịch trình mẫu yêu thích.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | Có | — | Tài khoản User |
| `template_id` | `uuid` | Có | — | Mẫu yêu thích |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lúc đánh dấu |

- PK `(account_id, template_id)`
- FK `(account_id) → accounts(id)`, `ON DELETE CASCADE`
- FK `(template_id) → itinerary_templates(id)`, `ON DELETE CASCADE`
- INDEX `favorite_templates_account_date_idx (account_id, created_at DESC, template_id)`
- INDEX `favorite_templates_template_idx (template_id)`

### `reviews` · CORE

Đánh giá có FK thật đến đúng một địa điểm hoặc một lịch trình mẫu.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh đánh giá |
| `account_id` | `uuid` | Có | — | Tác giả |
| `place_id` | `uuid` | Không | — | Địa điểm được đánh giá |
| `template_id` | `uuid` | Không | — | Lịch trình mẫu được đánh giá |
| `rating` | `smallint` | Có | — | Điểm nguyên từ 1 đến 5 |
| `body` | `varchar(2000)` | Không | — | Bình luận công khai sau duyệt |
| `status` | `varchar(12)` | Có | `'PENDING'` | Trạng thái kiểm duyệt hoặc tác giả rút |
| `moderated_by` | `uuid` | Không | — | Tài khoản Admin ra quyết định gần nhất |
| `moderated_at` | `timestamptz` | Không | — | Lúc ra quyết định gần nhất |
| `moderation_reason` | `varchar(300)` | Không | — | Lý do kiểm duyệt |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |
| `updated_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lần sửa gần nhất |

- PK `(id)`
- FK `(account_id) → accounts(id)`, `ON DELETE RESTRICT`
- FK `(place_id) → places(id)`, `ON DELETE RESTRICT`
- FK `(template_id) → itinerary_templates(id)`, `ON DELETE RESTRICT`
- FK `(moderated_by) → accounts(id)`, `ON DELETE RESTRICT`
- UNIQUE `(account_id, place_id)`
- UNIQUE `(account_id, template_id)`
- CHECK `reviews_target_valid` với `num_nonnulls(place_id, template_id) = 1`
- CHECK `reviews_rating_valid` với `rating BETWEEN 1 AND 5`
- CHECK `reviews_status_valid` với `status IN ('PENDING', 'APPROVED', 'REJECTED', 'WITHDRAWN')`
- CHECK `reviews_moderation_valid` với `((status IN ('APPROVED', 'REJECTED')) = (moderated_by IS NOT NULL)) AND ((moderated_by IS NULL) = (moderated_at IS NULL)) AND (moderation_reason IS NULL OR moderated_by IS NOT NULL)`
- INDEX `reviews_place_idx (place_id, status, created_at DESC, id) WHERE place_id IS NOT NULL`
- INDEX `reviews_template_idx (template_id, status, created_at DESC, id) WHERE template_id IS NOT NULL`
- INDEX `reviews_moderation_queue_idx (created_at, id) WHERE status = 'PENDING'`
- INDEX `reviews_moderator_idx (moderated_by) WHERE moderated_by IS NOT NULL`

### `review_reports` · OPTIONAL

Báo cáo đánh giá công khai và kết quả xử lý.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Có | `gen_random_uuid()` | Định danh báo cáo |
| `review_id` | `uuid` | Có | — | Đánh giá được báo cáo |
| `reported_by` | `uuid` | Có | — | Tài khoản gửi báo cáo |
| `reason_code` | `varchar(16)` | Có | — | Lý do theo danh mục |
| `details` | `varchar(500)` | Không | — | Diễn giải riêng cho bên kiểm duyệt |
| `status` | `varchar(10)` | Có | `'OPEN'` | Trạng thái xử lý |
| `resolved_by` | `uuid` | Không | — | Admin xử lý |
| `resolved_at` | `timestamptz` | Không | — | Lúc xử lý |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm tạo |

- PK `(id)`
- FK `(review_id) → reviews(id)`, `ON DELETE CASCADE`
- FK `(reported_by) → accounts(id)`, `ON DELETE RESTRICT`
- FK `(resolved_by) → accounts(id)`, `ON DELETE RESTRICT`
- UNIQUE `(review_id, reported_by)`
- CHECK `review_reports_reason_valid` với `reason_code IN ('SPAM', 'ABUSE', 'MISINFORMATION', 'OTHER')`
- CHECK `review_reports_status_valid` với `status IN ('OPEN', 'RESOLVED', 'DISMISSED')`
- CHECK `review_reports_resolution_valid` với `((status = 'OPEN') = (resolved_by IS NULL)) AND ((resolved_by IS NULL) = (resolved_at IS NULL))`
- INDEX `review_reports_reporter_idx (reported_by)`
- INDEX `review_reports_resolver_idx (resolved_by) WHERE resolved_by IS NOT NULL`
- INDEX `review_reports_queue_idx (created_at, id) WHERE status = 'OPEN'`

### `place_visits` · CORE

Xác nhận cá nhân đã ghé một địa điểm trong chuyến đi.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | Có | — | User xác nhận cho bản thân |
| `trip_id` | `uuid` | Có | — | Chuyến đi liên quan |
| `place_id` | `uuid` | Có | — | Địa điểm đã ghé |
| `visited_on` | `date` | Có | — | Ngày ghé theo lịch địa phương |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Lúc ghi nhận |

- PK `(account_id, trip_id, place_id, visited_on)`
- FK `(account_id) → accounts(id)`, `ON DELETE RESTRICT`
- FK `(trip_id) → trips(id)`, `ON DELETE CASCADE`
- FK `(place_id) → places(id)`, `ON DELETE RESTRICT`
- INDEX `place_visits_trip_idx (trip_id)`
- INDEX `place_visits_place_idx (place_id)`
- INDEX `place_visits_account_date_idx (account_id, visited_on DESC, trip_id, place_id)`

### `admin_audit_logs` · CORE

Nhật ký nối thêm cho hành động thay đổi dữ liệu của Admin.

| Cột | Kiểu | NOT NULL | Mặc định | Ý nghĩa |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Có | `GENERATED ALWAYS AS IDENTITY` | Định danh sự kiện |
| `actor_id` | `uuid` | Có | — | Tài khoản Admin thực hiện |
| `action` | `varchar(60)` | Có | — | Mã hành động đã duyệt |
| `target_type` | `varchar(40)` | Có | — | Loại đối tượng nghiệp vụ tại lúc thao tác |
| `target_key` | `varchar(120)` | Có | — | Định danh dạng chuỗi, lưu được sau khi đối tượng mất |
| `request_id` | `uuid` | Không | — | ID đối chiếu log của request |
| `created_at` | `timestamptz` | Có | `CURRENT_TIMESTAMP` | Thời điểm thao tác |

- PK `(id)`
- FK `(actor_id) → accounts(id)`, `ON DELETE RESTRICT`
- INDEX `admin_audit_logs_actor_idx (actor_id, created_at DESC, id)`
- INDEX `admin_audit_logs_target_idx (target_type, target_key, created_at DESC, id)`
- INDEX `admin_audit_logs_date_idx (created_at DESC, id)`

## Views

| View | Cột và kiểu | Mục đích |
| --- | --- | --- |
| `place_review_stats` | `place_id uuid`, `rating_average numeric(4,2)`, `review_count bigint` | Điểm trung bình và số đánh giá `APPROVED` của địa điểm đã công bố. |
| `template_review_stats` | `template_id uuid`, `rating_average numeric(4,2)`, `review_count bigint` | Điểm trung bình và số đánh giá `APPROVED` của mẫu đã công bố. |
| `admin_user_directory` | `id uuid`, `display_name varchar(100)`, `status varchar(14)`, `created_at timestamptz` | Danh sách tài khoản User tối thiểu cho Admin. |

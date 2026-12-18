# Từ điển dữ liệu TripMind

Schema `tripmind` trên PostgreSQL 17 ở Flyway `005.2`. Mô tả và ràng buộc lấy từ catalog của database demo đã đối chiếu với Supabase.

- View `admin_user_directory` trình bày thông tin tài khoản dành cho group quản trị.
- Sequence `admin_audit_logs_id_seq`, `place_categories_id_seq`, `place_images_id_seq`, `regions_id_seq`, `travel_interests_id_seq`.
- Các bảng có dữ liệu demo, kể cả lịch sử Flyway được tái tạo, được thống kê trong [biên bản kiểm thử](VERIFICATION.md).

## `accounts`

Danh tính dùng chung cho User và Admin, chứa thông tin xác thực và trạng thái.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `email` | `character varying(254)` | Không | — | Email đăng nhập đã chuẩn hóa. |
| `password_hash` | `text` | Không | — | Hash mật khẩu trong vận hành. Bộ demo dùng giá trị đánh dấu vô hiệu. |
| `role` | `character varying(12)` | Không | `'USER'::character varying` | Quyền ở cấp ứng dụng. |
| `status` | `character varying(14)` | Không | `'ACTIVE'::character varying` | Trạng thái nghiệp vụ của bản ghi. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |
| `updated_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm cập nhật cuối. |

- `accounts_email_key` `UNIQUE (email)`
- `accounts_pkey` `PRIMARY KEY (id)`
- CHECK `accounts_email_normalized`, `accounts_role_valid`, `accounts_status_valid`.
- Index `accounts_email_key`, `accounts_pkey`.

## `admin_audit_logs`

Nhật ký nối thêm cho hành động thay đổi dữ liệu của Admin.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Không | `GENERATED ALWAYS AS IDENTITY` | Định danh của bản ghi. |
| `actor_id` | `uuid` | Không | — | Tài khoản thực hiện hành động. |
| `action` | `character varying(60)` | Không | — | Hành động được ghi audit. |
| `target_type` | `character varying(40)` | Không | — | Loại đối tượng bị tác động. |
| `target_key` | `character varying(120)` | Không | — | Định danh của đối tượng bị tác động. |
| `request_id` | `uuid` | Có | — | Định danh yêu cầu để tra cứu audit. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |

- `admin_audit_logs_actor_id_fkey` `FOREIGN KEY (actor_id) REFERENCES tripmind.accounts(id) ON DELETE RESTRICT`
- `admin_audit_logs_pkey` `PRIMARY KEY (id)`
- Index `admin_audit_logs_actor_idx`, `admin_audit_logs_date_idx`, `admin_audit_logs_pkey`, `admin_audit_logs_target_idx`.

## `auth_sessions`

Phiên đăng nhập có refresh token xoay vòng.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `account_id` | `uuid` | Không | — | Tài khoản liên quan. |
| `refresh_token_hash` | `bytea` | Không | — | Bản băm token làm mới của phiên. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |
| `expires_at` | `timestamp with time zone` | Không | — | Thời điểm hết hạn. |
| `revoked_at` | `timestamp with time zone` | Có | — | Thời điểm thu hồi phiên. |

- `auth_sessions_account_id_fkey` `FOREIGN KEY (account_id) REFERENCES tripmind.accounts(id) ON DELETE CASCADE`
- `auth_sessions_pkey` `PRIMARY KEY (id)`
- `auth_sessions_refresh_token_hash_key` `UNIQUE (refresh_token_hash)`
- CHECK `auth_sessions_expiry_valid`, `auth_sessions_hash_size`.
- Index `auth_sessions_account_idx`, `auth_sessions_expiry_idx`, `auth_sessions_pkey`, `auth_sessions_refresh_token_hash_key`.

## `countries`

Quốc gia dùng mã ISO 3166-1 alpha-2.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `code` | `character varying(2)` | Không | — | Mã nghiệp vụ của bản ghi. |
| `name` | `character varying(120)` | Không | — | Tên hiển thị. |

- `countries_pkey` `PRIMARY KEY (code)`
- CHECK `countries_code_valid`.
- Index `countries_pkey`.

## `flyway_schema_history`

Lịch sử phiên bản, checksum và kết quả thực thi của Flyway.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `installed_rank` | `integer` | Không | — | Thứ tự Flyway ghi nhận migration. |
| `version` | `character varying(50)` | Có | — | Phiên bản migration hoặc phiên bản cập nhật chuyến đi. |
| `description` | `character varying(200)` | Không | — | Mô tả nội dung hoặc migration. |
| `type` | `character varying(20)` | Không | — | Loại migration Flyway. |
| `script` | `character varying(1000)` | Không | — | Tên script đã chạy. |
| `checksum` | `integer` | Có | — | Checksum của script. |
| `installed_by` | `character varying(100)` | Không | — | Login thực thi migration. |
| `installed_on` | `timestamp without time zone` | Không | `now()` | Thời điểm chạy migration. |
| `execution_time` | `integer` | Không | — | Thời gian thực thi tính bằng mili giây. |
| `success` | `boolean` | Không | — | Kết quả thành công của migration. |

- `flyway_schema_history_pk` `PRIMARY KEY (installed_rank)`
- Index `flyway_schema_history_pk`, `flyway_schema_history_s_idx`.

## `home_features`

Nội dung nổi bật của trang chủ trỏ đến đúng một địa điểm hoặc mẫu.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `place_id` | `uuid` | Có | — | Địa điểm trong danh mục TripMind. |
| `template_id` | `uuid` | Có | — | Mẫu lịch trình liên quan. |
| `slot` | `character varying(24)` | Không | — | Vị trí trình bày trên trang chủ. |
| `title_override` | `character varying(180)` | Có | — | Tiêu đề ghi đè cho mục nổi bật. |
| `position` | `smallint` | Không | — | Thứ tự hiển thị trong nhóm. |
| `starts_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Mốc bắt đầu của hoạt động hoặc mục nổi bật. |
| `ends_at` | `timestamp with time zone` | Có | — | Mốc kết thúc của hoạt động hoặc mục nổi bật. |
| `is_active` | `boolean` | Không | `true` | Cờ đang hoạt động. |

- `home_features_pkey` `PRIMARY KEY (id)`
- `home_features_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT`
- `home_features_template_id_fkey` `FOREIGN KEY (template_id) REFERENCES tripmind.itinerary_templates(id) ON DELETE RESTRICT`
- CHECK `home_features_slot_valid`, `home_features_target_valid`, `home_features_window_valid`.
- Index `home_features_pkey`, `home_features_place_idx`, `home_features_slot_idx`, `home_features_template_idx`.

## `itinerary_activities`

Hoạt động thủ công, sao chép từ mẫu hoặc do AI tạo trong lịch trình cá nhân.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `trip_id` | `uuid` | Không | — | Chuyến đi liên quan. |
| `trip_day_id` | `uuid` | Không | — | Ngày thuộc chuyến đi. |
| `place_id` | `uuid` | Có | — | Địa điểm trong danh mục TripMind. |
| `ai_request_id` | `uuid` | Có | — | Tham chiếu dành cho job AI. Ở 005.2 cột buộc phải NULL. |
| `source` | `character varying(10)` | Không | `'MANUAL'::character varying` | Nguồn của hoạt động. |
| `title` | `character varying(180)` | Không | — | Tiêu đề hiển thị. |
| `position` | `smallint` | Không | — | Thứ tự hiển thị trong nhóm. |
| `starts_at` | `time without time zone` | Có | — | Mốc bắt đầu của hoạt động hoặc mục nổi bật. |
| `ends_at` | `time without time zone` | Có | — | Mốc kết thúc của hoạt động hoặc mục nổi bật. |
| `travel_minutes` | `smallint` | Có | — | Số phút di chuyển. |
| `transport_mode` | `character varying(16)` | Có | — | Phương tiện di chuyển. |
| `estimated_cost` | `numeric(19,4)` | Có | — | Chi phí ước tính. |
| `currency_code` | `character varying(3)` | Có | — | Mã tiền tệ ba ký tự. |
| `notes` | `text` | Có | — | Ghi chú nghiệp vụ. |
| `status` | `character varying(10)` | Không | `'PLANNED'::character varying` | Trạng thái nghiệp vụ của bản ghi. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |
| `updated_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm cập nhật cuối. |
| `external_place_id` | `uuid` | Có | — | Địa điểm dịch vụ ngoài trong cùng chuyến đi. |
| `duration_minutes` | `smallint` | Có | — | Thời lượng hoạt động tính bằng phút. |

- `itinerary_activities_external_same_trip` `FOREIGN KEY (trip_id, external_place_id) REFERENCES tripmind.trip_external_places(trip_id, id)`
- `itinerary_activities_pkey` `PRIMARY KEY (id)`
- `itinerary_activities_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT`
- `itinerary_activities_trip_day_id_position_key` `UNIQUE (trip_day_id, "position") DEFERRABLE`
- `itinerary_activities_trip_id_trip_day_id_fkey` `FOREIGN KEY (trip_id, trip_day_id) REFERENCES tripmind.trip_days(trip_id, id) ON DELETE CASCADE`
- CHECK `itinerary_activities_ai_module_pending`, `itinerary_activities_cost_valid`, `itinerary_activities_duration_minutes_check`, `itinerary_activities_finite_amounts`, `itinerary_activities_position_valid`, `itinerary_activities_single_place`, `itinerary_activities_source_valid`, `itinerary_activities_status_valid`, `itinerary_activities_time_valid`, `itinerary_activities_transport_valid`, `itinerary_activities_travel_valid`.
- Index `itinerary_activities_ai_idx`, `itinerary_activities_day_idx`, `itinerary_activities_external_idx`, `itinerary_activities_pkey`, `itinerary_activities_place_idx`, `itinerary_activities_trip_day_id_position_key`.

## `itinerary_templates`

Lịch trình mẫu công khai do Admin biên tập.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `primary_region_id` | `bigint` | Không | — | Vùng chính của mẫu lịch trình. |
| `slug` | `character varying(160)` | Không | — | Định danh thân thiện dùng trong URL. |
| `title` | `character varying(180)` | Không | — | Tiêu đề hiển thị. |
| `description` | `text` | Có | — | Mô tả nội dung hoặc migration. |
| `cover_url` | `text` | Có | — | URL ảnh bìa. |
| `status` | `character varying(12)` | Không | `'DRAFT'::character varying` | Trạng thái nghiệp vụ của bản ghi. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |
| `updated_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm cập nhật cuối. |
| `published_at` | `timestamp with time zone` | Có | — | Thời điểm công bố mẫu. |

- `itinerary_templates_pkey` `PRIMARY KEY (id)`
- `itinerary_templates_primary_region_id_fkey` `FOREIGN KEY (primary_region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT`
- `itinerary_templates_slug_key` `UNIQUE (slug)`
- CHECK `itinerary_templates_publish_time`, `itinerary_templates_status_valid`.
- Index `itinerary_templates_pkey`, `itinerary_templates_public_date_idx`, `itinerary_templates_region_status_idx`, `itinerary_templates_slug_key`.

## `password_reset_tokens`

Digest mã đặt lại mật khẩu một lần.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `account_id` | `uuid` | Không | — | Tài khoản liên quan. |
| `token_hash` | `bytea` | Không | — | Bản băm token đặt lại mật khẩu. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |
| `expires_at` | `timestamp with time zone` | Không | — | Thời điểm hết hạn. |
| `used_at` | `timestamp with time zone` | Có | — | Thời điểm token đã được sử dụng. |

- `password_reset_tokens_account_id_fkey` `FOREIGN KEY (account_id) REFERENCES tripmind.accounts(id) ON DELETE CASCADE`
- `password_reset_tokens_pkey` `PRIMARY KEY (id)`
- `password_reset_tokens_token_hash_key` `UNIQUE (token_hash)`
- CHECK `password_reset_tokens_expiry_valid`, `password_reset_tokens_hash_size`.
- Index `password_reset_tokens_account_idx`, `password_reset_tokens_expiry_idx`, `password_reset_tokens_pkey`, `password_reset_tokens_token_hash_key`.

## `place_categories`

Danh mục địa điểm theo loại và phân nhóm chính.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Không | `GENERATED ALWAYS AS IDENTITY` | Định danh của bản ghi. |
| `kind` | `character varying(14)` | Không | — | Loại phân nhóm nghiệp vụ. |
| `code` | `character varying(40)` | Không | — | Mã nghiệp vụ của bản ghi. |
| `name` | `character varying(100)` | Không | — | Tên hiển thị. |
| `is_active` | `boolean` | Không | `true` | Cờ đang hoạt động. |

- `place_categories_id_kind_key` `UNIQUE (id, kind)`
- `place_categories_kind_code_key` `UNIQUE (kind, code)`
- `place_categories_pkey` `PRIMARY KEY (id)`
- CHECK `place_categories_kind_valid`.
- Index `place_categories_id_kind_key`, `place_categories_kind_code_key`, `place_categories_pkey`.

## `place_images`

Ảnh địa điểm theo thứ tự hiển thị.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Không | `GENERATED ALWAYS AS IDENTITY` | Định danh của bản ghi. |
| `place_id` | `uuid` | Không | — | Địa điểm trong danh mục TripMind. |
| `url` | `text` | Không | — | URL ảnh. |
| `alt_text` | `character varying(180)` | Có | — | Văn bản thay thế cho ảnh. |
| `position` | `smallint` | Không | — | Thứ tự hiển thị trong nhóm. |

- `place_images_pkey` `PRIMARY KEY (id)`
- `place_images_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE`
- `place_images_place_id_position_key` `UNIQUE (place_id, "position")`
- CHECK `place_images_position_valid`.
- Index `place_images_pkey`, `place_images_place_id_position_key`.

## `place_interests`

Gắn sở thích cho địa điểm để cá nhân hóa gợi ý.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `place_id` | `uuid` | Không | — | Địa điểm trong danh mục TripMind. |
| `interest_id` | `bigint` | Không | — | Sở thích trong danh mục. |

- `place_interests_interest_id_fkey` `FOREIGN KEY (interest_id) REFERENCES tripmind.travel_interests(id) ON DELETE RESTRICT`
- `place_interests_pkey` `PRIMARY KEY (place_id, interest_id)`
- `place_interests_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE`
- Index `place_interests_interest_idx`, `place_interests_pkey`.

## `place_opening_hours`

Các khoảng giờ mở cửa thường kỳ trong tuần.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `place_id` | `uuid` | Không | — | Địa điểm trong danh mục TripMind. |
| `weekday` | `smallint` | Không | — | Ngày trong tuần, giá trị từ 1 đến 7. |
| `opens_at` | `time without time zone` | Không | — | Giờ mở cửa địa phương. |
| `closes_at` | `time without time zone` | Không | — | Giờ đóng cửa địa phương. |
| `closes_next_day` | `boolean` | Không | `false` | Giờ đóng cửa rơi vào ngày kế tiếp. |

- `place_opening_hours_pkey` `PRIMARY KEY (place_id, weekday, opens_at)`
- `place_opening_hours_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE`
- CHECK `place_opening_hours_interval_valid`, `place_opening_hours_weekday_valid`.
- Index `place_opening_hours_pkey`.

## `place_seasons`

Tháng được đề xuất ghé một địa điểm.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `place_id` | `uuid` | Không | — | Địa điểm trong danh mục TripMind. |
| `month` | `smallint` | Không | — | Tháng trong năm, giá trị từ 1 đến 12. |
| `note` | `character varying(300)` | Có | — | Ghi chú gợi ý theo tháng. |

- `place_seasons_pkey` `PRIMARY KEY (place_id, month)`
- `place_seasons_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE CASCADE`
- CHECK `place_seasons_month_valid`.
- Index `place_seasons_month_idx`, `place_seasons_pkey`.

## `places`

Danh mục chung cho điểm tham quan, khách sạn và nhà hàng.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `region_id` | `bigint` | Không | — | Vùng hành chính liên quan. |
| `category_id` | `bigint` | Không | — | Danh mục của địa điểm. |
| `kind` | `character varying(14)` | Không | — | Loại phân nhóm nghiệp vụ. |
| `slug` | `character varying(160)` | Không | — | Định danh thân thiện dùng trong URL. |
| `name` | `character varying(180)` | Không | — | Tên hiển thị. |
| `description` | `text` | Có | — | Mô tả nội dung hoặc migration. |
| `address` | `text` | Có | — | Địa chỉ hiển thị. |
| `latitude` | `numeric(9,6)` | Có | — | Vĩ độ theo độ thập phân. |
| `longitude` | `numeric(9,6)` | Có | — | Kinh độ theo độ thập phân. |
| `time_zone` | `character varying(64)` | Có | — | Múi giờ IANA. |
| `price_from` | `numeric(19,4)` | Có | — | Mức giá tối thiểu. |
| `price_to` | `numeric(19,4)` | Có | — | Mức giá tối đa. |
| `currency_code` | `character varying(3)` | Có | — | Mã tiền tệ ba ký tự. |
| `price_unit` | `character varying(14)` | Có | — | Đơn vị áp dụng giá. |
| `visit_minutes` | `smallint` | Có | — | Thời lượng tham quan gợi ý. |
| `hotel_stars` | `smallint` | Có | — | Xếp hạng sao của khách sạn. |
| `popularity_score` | `integer` | Không | `0` | Điểm dùng để xếp độ phổ biến. |
| `status` | `character varying(12)` | Không | `'DRAFT'::character varying` | Trạng thái nghiệp vụ của bản ghi. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |
| `updated_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm cập nhật cuối. |

- `places_category_id_kind_fkey` `FOREIGN KEY (category_id, kind) REFERENCES tripmind.place_categories(id, kind) ON DELETE RESTRICT`
- `places_pkey` `PRIMARY KEY (id)`
- `places_region_id_fkey` `FOREIGN KEY (region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT`
- `places_slug_key` `UNIQUE (slug)`
- CHECK `places_coordinates_valid`, `places_finite_amounts`, `places_hotel_stars_valid`, `places_kind_valid`, `places_popularity_valid`, `places_price_valid`, `places_status_valid`, `places_visit_minutes_valid`.
- Index `places_category_kind_idx`, `places_pkey`, `places_public_rank_idx`, `places_region_kind_status_idx`, `places_slug_key`.

## `regions`

Khu vực hành chính, hỗ trợ cây nhiều cấp trong một quốc gia.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Không | `GENERATED ALWAYS AS IDENTITY` | Định danh của bản ghi. |
| `country_code` | `character varying(2)` | Không | — | Mã quốc gia ISO hai ký tự. |
| `parent_region_id` | `bigint` | Có | — | Vùng cha trong cùng quốc gia. |
| `kind` | `character varying(20)` | Không | — | Loại phân nhóm nghiệp vụ. |
| `code` | `character varying(40)` | Không | — | Mã nghiệp vụ của bản ghi. |
| `name` | `character varying(150)` | Không | — | Tên hiển thị. |
| `time_zone` | `character varying(64)` | Không | — | Múi giờ IANA. |
| `map_key` | `character varying(100)` | Có | — | Mã tra cứu vùng phục vụ bản đồ. |
| `is_active` | `boolean` | Không | `true` | Cờ đang hoạt động. |

- `regions_country_code_code_key` `UNIQUE (country_code, code)`
- `regions_country_code_fkey` `FOREIGN KEY (country_code) REFERENCES tripmind.countries(code) ON DELETE RESTRICT`
- `regions_country_code_map_key_key` `UNIQUE (country_code, map_key)`
- `regions_id_country_code_key` `UNIQUE (id, country_code)`
- `regions_parent_region_id_country_code_fkey` `FOREIGN KEY (parent_region_id, country_code) REFERENCES tripmind.regions(id, country_code) ON DELETE RESTRICT`
- `regions_pkey` `PRIMARY KEY (id)`
- CHECK `regions_kind_valid`, `regions_parent_valid`.
- Index `regions_country_code_code_key`, `regions_country_code_map_key_key`, `regions_id_country_code_key`, `regions_parent_idx`, `regions_pkey`.

## `template_activities`

Hoạt động được sao chép từ ngày mẫu sang lịch cá nhân.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `template_day_id` | `uuid` | Không | — | Ngày trong mẫu lịch trình. |
| `place_id` | `uuid` | Có | — | Địa điểm trong danh mục TripMind. |
| `title` | `character varying(180)` | Không | — | Tiêu đề hiển thị. |
| `position` | `smallint` | Không | — | Thứ tự hiển thị trong nhóm. |
| `starts_at` | `time without time zone` | Có | — | Mốc bắt đầu của hoạt động hoặc mục nổi bật. |
| `ends_at` | `time without time zone` | Có | — | Mốc kết thúc của hoạt động hoặc mục nổi bật. |
| `travel_minutes` | `smallint` | Có | — | Số phút di chuyển. |
| `transport_mode` | `character varying(16)` | Có | — | Phương tiện di chuyển. |
| `estimated_cost` | `numeric(19,4)` | Có | — | Chi phí ước tính. |
| `currency_code` | `character varying(3)` | Có | — | Mã tiền tệ ba ký tự. |
| `notes` | `text` | Có | — | Ghi chú nghiệp vụ. |

- `template_activities_pkey` `PRIMARY KEY (id)`
- `template_activities_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT`
- `template_activities_template_day_id_fkey` `FOREIGN KEY (template_day_id) REFERENCES tripmind.template_days(id) ON DELETE CASCADE`
- `template_activities_template_day_id_position_key` `UNIQUE (template_day_id, "position") DEFERRABLE`
- CHECK `template_activities_cost_valid`, `template_activities_finite_amounts`, `template_activities_position_valid`, `template_activities_time_valid`, `template_activities_transport_valid`, `template_activities_travel_valid`.
- Index `template_activities_pkey`, `template_activities_place_idx`, `template_activities_template_day_id_position_key`.

## `template_days`

Ngày tương đối của mẫu có khu vực và timezone riêng.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `template_id` | `uuid` | Không | — | Mẫu lịch trình liên quan. |
| `region_id` | `bigint` | Không | — | Vùng hành chính liên quan. |
| `day_number` | `smallint` | Không | — | Số thứ tự ngày trong mẫu. |
| `time_zone` | `character varying(64)` | Không | — | Múi giờ IANA. |
| `title` | `character varying(180)` | Có | — | Tiêu đề hiển thị. |

- `template_days_pkey` `PRIMARY KEY (id)`
- `template_days_region_id_fkey` `FOREIGN KEY (region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT`
- `template_days_template_id_day_number_key` `UNIQUE (template_id, day_number)`
- `template_days_template_id_fkey` `FOREIGN KEY (template_id) REFERENCES tripmind.itinerary_templates(id) ON DELETE CASCADE`
- CHECK `template_days_number_valid`.
- Index `template_days_pkey`, `template_days_region_idx`, `template_days_template_id_day_number_key`.

## `travel_interests`

Danh mục sở thích dùng cho hồ sơ, chuyến đi và xếp hạng gợi ý.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `bigint` | Không | `GENERATED ALWAYS AS IDENTITY` | Định danh của bản ghi. |
| `code` | `character varying(40)` | Không | — | Mã nghiệp vụ của bản ghi. |
| `name` | `character varying(100)` | Không | — | Tên hiển thị. |
| `is_active` | `boolean` | Không | `true` | Cờ đang hoạt động. |

- `travel_interests_code_key` `UNIQUE (code)`
- `travel_interests_pkey` `PRIMARY KEY (id)`
- Index `travel_interests_code_key`, `travel_interests_pkey`.

## `trip_companions`

Tên và thứ tự của người đồng hành trong chuyến đi.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Không | — | Chuyến đi liên quan. |
| `position` | `smallint` | Không | — | Thứ tự hiển thị trong nhóm. |
| `name` | `character varying(100)` | Không | — | Tên hiển thị. |

- `trip_companions_pkey` `PRIMARY KEY (trip_id, "position")`
- `trip_companions_trip_id_fkey` `FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE`
- CHECK `trip_companions_name_check`, `trip_companions_position_check`.
- Index `trip_companions_pkey`.

## `trip_days`

Ngày trong chuyến đi, neo giờ theo timezone IANA của ngày.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `trip_id` | `uuid` | Không | — | Chuyến đi liên quan. |
| `region_id` | `bigint` | Không | — | Vùng hành chính liên quan. |
| `travel_date` | `date` | Không | — | Ngày địa phương thực hiện lịch trình. |
| `time_zone` | `character varying(64)` | Không | — | Múi giờ IANA. |
| `title` | `character varying(180)` | Có | — | Tiêu đề hiển thị. |

- `trip_days_pkey` `PRIMARY KEY (id)`
- `trip_days_trip_id_fkey` `FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE`
- `trip_days_trip_id_id_key` `UNIQUE (trip_id, id)`
- `trip_days_trip_id_region_id_fkey` `FOREIGN KEY (trip_id, region_id) REFERENCES tripmind.trip_destinations(trip_id, region_id) DEFERRABLE INITIALLY DEFERRED`
- `trip_days_trip_id_travel_date_key` `UNIQUE (trip_id, travel_date)`
- Index `trip_days_destination_idx`, `trip_days_pkey`, `trip_days_trip_id_id_key`, `trip_days_trip_id_travel_date_key`.

## `trip_destinations`

Danh sách khu vực được chọn theo thứ tự hành trình.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Không | — | Chuyến đi liên quan. |
| `region_id` | `bigint` | Không | — | Vùng hành chính liên quan. |
| `position` | `smallint` | Không | — | Thứ tự hiển thị trong nhóm. |

- `trip_destinations_pkey` `PRIMARY KEY (trip_id, region_id)`
- `trip_destinations_region_id_fkey` `FOREIGN KEY (region_id) REFERENCES tripmind.regions(id) ON DELETE RESTRICT`
- `trip_destinations_trip_id_fkey` `FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE`
- `trip_destinations_trip_id_position_key` `UNIQUE (trip_id, "position") DEFERRABLE`
- CHECK `trip_destinations_position_valid`.
- Index `trip_destinations_pkey`, `trip_destinations_region_idx`, `trip_destinations_trip_id_position_key`.

## `trip_external_places`

Địa điểm từ Geoapify được gắn hoặc lưu vào chuyến đi.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `trip_id` | `uuid` | Không | — | Chuyến đi liên quan. |
| `provider` | `character varying(20)` | Không | — | Nhà cung cấp địa điểm ngoài. |
| `external_id` | `character varying(512)` | Không | — | Định danh của địa điểm tại nhà cung cấp. |
| `name` | `text` | Không | — | Tên hiển thị. |
| `address` | `text` | Có | — | Địa chỉ hiển thị. |
| `region` | `text` | Có | — | Tên vùng từ nhà cung cấp. |
| `latitude` | `double precision` | Có | — | Vĩ độ theo độ thập phân. |
| `longitude` | `double precision` | Có | — | Kinh độ theo độ thập phân. |
| `attribution` | `text` | Có | — | Dòng ghi nguồn. |
| `attribution_url` | `text` | Có | — | Liên kết ghi nguồn. |
| `is_saved` | `boolean` | Không | `false` | Cờ lưu địa điểm vào chuyến đi. |

- `trip_external_places_pkey` `PRIMARY KEY (id)`
- `trip_external_places_trip_id_fkey` `FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE`
- `trip_external_places_trip_id_id_key` `UNIQUE (trip_id, id)`
- `trip_external_places_trip_id_provider_external_id_key` `UNIQUE (trip_id, provider, external_id)`
- CHECK `trip_external_places_check`, `trip_external_places_external_id_check`, `trip_external_places_name_check`, `trip_external_places_provider_check`.
- Index `trip_external_places_pkey`, `trip_external_places_trip_id_id_key`, `trip_external_places_trip_id_provider_external_id_key`.

## `trip_interests`

Sở thích của một chuyến đi, độc lập với sở thích hồ sơ.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Không | — | Chuyến đi liên quan. |
| `interest_id` | `bigint` | Không | — | Sở thích trong danh mục. |

- `trip_interests_interest_id_fkey` `FOREIGN KEY (interest_id) REFERENCES tripmind.travel_interests(id) ON DELETE RESTRICT`
- `trip_interests_pkey` `PRIMARY KEY (trip_id, interest_id)`
- `trip_interests_trip_id_fkey` `FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE`
- Index `trip_interests_interest_idx`, `trip_interests_pkey`.

## `trip_saved_places`

Địa điểm nội bộ được lưu trong chuyến đi.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `trip_id` | `uuid` | Không | — | Chuyến đi liên quan. |
| `place_id` | `uuid` | Không | — | Địa điểm trong danh mục TripMind. |
| `notes` | `character varying(500)` | Có | — | Ghi chú nghiệp vụ. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |

- `trip_saved_places_pkey` `PRIMARY KEY (trip_id, place_id)`
- `trip_saved_places_place_id_fkey` `FOREIGN KEY (place_id) REFERENCES tripmind.places(id) ON DELETE RESTRICT`
- `trip_saved_places_trip_id_fkey` `FOREIGN KEY (trip_id) REFERENCES tripmind.trips(id) ON DELETE CASCADE`
- Index `trip_saved_places_pkey`, `trip_saved_places_place_idx`.

## `trips`

Chuyến đi riêng tư và dữ liệu chung của lịch trình.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `id` | `uuid` | Không | `gen_random_uuid()` | Định danh của bản ghi. |
| `owner_id` | `uuid` | Không | — | Tài khoản sở hữu chuyến đi. |
| `source_template_id` | `uuid` | Có | — | Mẫu nguồn nếu chuyến đi được tạo từ mẫu. |
| `title` | `character varying(180)` | Không | — | Tiêu đề hiển thị. |
| `start_date` | `date` | Không | — | Ngày bắt đầu chuyến đi. |
| `end_date` | `date` | Không | — | Ngày kết thúc chuyến đi. |
| `party_size` | `smallint` | Không | `1` | Số người tham gia. |
| `travel_style` | `character varying(16)` | Có | — | Nhịp độ lịch trình. |
| `transport_mode` | `character varying(16)` | Có | — | Phương tiện di chuyển. |
| `status` | `character varying(12)` | Không | `'DRAFT'::character varying` | Trạng thái nghiệp vụ của bản ghi. |
| `currency_code` | `character varying(3)` | Không | `'VND'::character varying` | Mã tiền tệ ba ký tự. |
| `budget_amount` | `numeric(19,4)` | Có | — | Ngân sách dự kiến của chuyến. |
| `version` | `bigint` | Không | `0` | Phiên bản migration hoặc phiên bản cập nhật chuyến đi. |
| `completed_at` | `timestamp with time zone` | Có | — | Thời điểm đánh dấu hoàn tất. |
| `archived_at` | `timestamp with time zone` | Có | — | Thời điểm lưu trữ chuyến. |
| `deleted_at` | `timestamp with time zone` | Có | — | Thời điểm xóa mềm. |
| `created_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm tạo. |
| `updated_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm cập nhật cuối. |
| `notes` | `character varying(4000)` | Có | — | Ghi chú nghiệp vụ. |
| `party_type` | `character varying(12)` | Có | — | Loại nhóm tham gia. |
| `client_request_id` | `uuid` | Có | — | Khóa chống tạo lặp chuyến đi. |
| `request_hash` | `character varying(64)` | Có | — | Bản băm yêu cầu dùng để đối chiếu lần gửi lại. |

- `trips_create_key_unique` `UNIQUE (owner_id, client_request_id)`
- `trips_owner_id_fkey` `FOREIGN KEY (owner_id) REFERENCES tripmind.accounts(id) ON DELETE RESTRICT`
- `trips_pkey` `PRIMARY KEY (id)`
- `trips_source_template_id_fkey` `FOREIGN KEY (source_template_id) REFERENCES tripmind.itinerary_templates(id) ON DELETE SET NULL`
- CHECK `trips_budget_valid`, `trips_completion_valid`, `trips_create_key_pair`, `trips_currency_valid`, `trips_dates_valid`, `trips_finite_amounts`, `trips_party_size_valid`, `trips_party_type_check`, `trips_status_valid`, `trips_style_valid`, `trips_transport_valid`, `trips_version_valid`.
- Index `trips_create_key_unique`, `trips_owner_list_idx`, `trips_pkey`, `trips_source_template_idx`.

## `user_interests`

Gán sở thích cho hồ sơ.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | Không | — | Tài khoản liên quan. |
| `interest_id` | `bigint` | Không | — | Sở thích trong danh mục. |

- `user_interests_account_id_fkey` `FOREIGN KEY (account_id) REFERENCES tripmind.user_profiles(account_id) ON DELETE CASCADE`
- `user_interests_interest_id_fkey` `FOREIGN KEY (interest_id) REFERENCES tripmind.travel_interests(id) ON DELETE RESTRICT`
- `user_interests_pkey` `PRIMARY KEY (account_id, interest_id)`
- Index `user_interests_interest_idx`, `user_interests_pkey`.

## `user_profiles`

Hồ sơ cá nhân của tài khoản User.

| Cột | Kiểu PostgreSQL | NULL | Mặc định / identity | Mô tả |
| --- | --- | --- | --- | --- |
| `account_id` | `uuid` | Không | — | Tài khoản liên quan. |
| `display_name` | `character varying(100)` | Không | — | Tên hiển thị của tài khoản. |
| `avatar_url` | `text` | Có | — | URL ảnh đại diện. |
| `bio` | `character varying(500)` | Có | — | Tiểu sử ngắn của hồ sơ. |
| `updated_at` | `timestamp with time zone` | Không | `CURRENT_TIMESTAMP` | Thời điểm cập nhật cuối. |

- `user_profiles_account_id_fkey` `FOREIGN KEY (account_id) REFERENCES tripmind.accounts(id) ON DELETE CASCADE`
- `user_profiles_pkey` `PRIMARY KEY (account_id)`
- Index `user_profiles_pkey`.

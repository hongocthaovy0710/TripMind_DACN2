# ERD cơ sở dữ liệu TripMind

Phiên bản `0.1.0-draft`. Cột trên sơ đồ giới hạn ở PK và FK. [Data Dictionary](data-dictionary.md) mô tả kiểu đầy đủ, thứ tự cột của khóa ghép, nullability và hành vi xóa. Một khối theo module có thể hiện bảng cha từ module khác để đọc được quan hệ. Các view chỉ chiếu dữ liệu và nằm trong Data Dictionary.

Hai FK tùy chọn trong `reviews` và `home_features` đi kèm CHECK buộc chọn đúng một đích. `trip_days` tham chiếu cặp chuyến đi và khu vực trong `trip_destinations`. Quan hệ N–N giữa chuyến đi và khu vực, người dùng và sở thích, chuyến đi và thành viên, người dùng và mục yêu thích đi qua các bảng nối thể hiện bên dưới.

## Tổng thể

```mermaid
erDiagram
    accounts {
        uuid id PK
    }
    user_profiles {
        uuid account_id PK, FK
    }
    auth_sessions {
        uuid id PK
        uuid account_id FK
    }
    password_reset_tokens {
        uuid id PK
        uuid account_id FK
    }
    travel_interests {
        bigint id PK
    }
    user_interests {
        uuid account_id PK, FK
        bigint interest_id PK, FK
    }
    countries {
        varchar code PK
    }
    regions {
        bigint id PK
        varchar country_code FK
        bigint parent_region_id FK
    }
    place_categories {
        bigint id PK
    }
    places {
        uuid id PK
        bigint region_id FK
        bigint category_id FK
        varchar kind FK
    }
    place_images {
        bigint id PK
        uuid place_id FK
    }
    place_opening_hours {
        uuid place_id PK, FK
        smallint weekday PK
        time opens_at PK
    }
    place_seasons {
        uuid place_id PK, FK
        smallint month PK
    }
    place_interests {
        uuid place_id PK, FK
        bigint interest_id PK, FK
    }
    place_external_listings {
        bigint id PK
        uuid place_id FK
    }
    itinerary_templates {
        uuid id PK
        bigint primary_region_id FK
    }
    template_days {
        uuid id PK
        uuid template_id FK
        bigint region_id FK
    }
    template_activities {
        uuid id PK
        uuid template_day_id FK
        uuid place_id FK
    }
    home_features {
        uuid id PK
        uuid place_id FK
        uuid template_id FK
    }
    trips {
        uuid id PK
        uuid owner_id FK
        uuid source_template_id FK
    }
    trip_destinations {
        uuid trip_id PK, FK
        bigint region_id PK, FK
    }
    trip_interests {
        uuid trip_id PK, FK
        bigint interest_id PK, FK
    }
    trip_members {
        uuid trip_id PK, FK
        uuid account_id PK, FK
    }
    trip_days {
        uuid id PK
        uuid trip_id FK
        bigint region_id FK
    }
    ai_plan_requests {
        uuid id PK
        uuid trip_id FK
        uuid requested_by FK
    }
    itinerary_activities {
        uuid id PK
        uuid trip_id FK
        uuid trip_day_id FK
        uuid place_id FK
        uuid ai_request_id FK
    }
    ai_plan_results {
        uuid request_id PK, FK
    }
    trip_saved_places {
        uuid trip_id PK, FK
        uuid place_id PK, FK
    }
    trip_bookings {
        uuid id PK
        uuid trip_id FK
        uuid place_id FK
    }
    packing_categories {
        bigint id PK
    }
    packing_templates {
        uuid id PK
    }
    packing_template_items {
        bigint id PK
        uuid template_id FK
        bigint category_id FK
    }
    trip_packing_items {
        uuid id PK
        uuid trip_id FK
        bigint category_id FK
        bigint source_template_item_id FK
    }
    expense_categories {
        bigint id PK
    }
    trip_expenses {
        uuid id PK
        uuid trip_id FK
        bigint category_id FK
    }
    favorite_places {
        uuid account_id PK, FK
        uuid place_id PK, FK
    }
    favorite_templates {
        uuid account_id PK, FK
        uuid template_id PK, FK
    }
    reviews {
        uuid id PK
        uuid account_id FK
        uuid place_id FK
        uuid template_id FK
        uuid moderated_by FK
    }
    review_reports {
        uuid id PK
        uuid review_id FK
        uuid reported_by FK
        uuid resolved_by FK
    }
    place_visits {
        uuid account_id PK, FK
        uuid trip_id PK, FK
        uuid place_id PK, FK
        date visited_on PK
    }
    admin_audit_logs {
        bigint id PK
        uuid actor_id FK
    }
    accounts ||--o| user_profiles : "có hồ sơ"
    accounts ||..o{ auth_sessions : "có phiên"
    accounts ||..o{ password_reset_tokens : "có mã đặt lại"
    user_profiles ||--o{ user_interests : "chọn sở thích"
    travel_interests ||--o{ user_interests : "được chọn"
    countries ||..o{ regions : "gồm khu vực"
    regions |o..o{ regions : "có khu vực con"
    regions ||..o{ places : "gồm địa điểm"
    place_categories ||..o{ places : "phân loại địa điểm"
    places ||..o{ place_images : "có ảnh"
    places ||--o{ place_opening_hours : "có giờ mở cửa"
    places ||--o{ place_seasons : "được gợi ý theo tháng"
    places ||--o{ place_interests : "phù hợp sở thích"
    travel_interests ||--o{ place_interests : "gắn với địa điểm"
    places ||..o{ place_external_listings : "có nguồn ngoài"
    regions ||..o{ itinerary_templates : "có mẫu nổi bật"
    itinerary_templates ||..o{ template_days : "gồm ngày mẫu"
    regions ||..o{ template_days : "là khu vực của ngày mẫu"
    template_days ||..o{ template_activities : "gồm hoạt động mẫu"
    places |o..o{ template_activities : "được ghé trong mẫu"
    places |o..o{ home_features : "có mục nổi bật"
    itinerary_templates |o..o{ home_features : "có mục nổi bật"
    accounts ||..o{ trips : "sở hữu chuyến đi"
    itinerary_templates |o..o{ trips : "làm nguồn cho chuyến đi"
    trips ||--o{ trip_destinations : "gồm khu vực"
    regions ||--o{ trip_destinations : "được chọn làm điểm đến"
    trips ||--o{ trip_interests : "chọn sở thích"
    travel_interests ||--o{ trip_interests : "định hướng chuyến đi"
    trips ||--o{ trip_members : "có thành viên"
    accounts ||--o{ trip_members : "tham gia chuyến đi"
    trips ||..o{ trip_days : "gồm ngày"
    trip_destinations ||..o{ trip_days : "lên lịch thành ngày"
    trips ||..o{ ai_plan_requests : "có yêu cầu AI"
    accounts ||..o{ ai_plan_requests : "gửi yêu cầu AI"
    trip_days ||..o{ itinerary_activities : "gồm hoạt động"
    places |o..o{ itinerary_activities : "được lên lịch ghé"
    ai_plan_requests |o..o{ itinerary_activities : "sinh hoạt động"
    ai_plan_requests ||--o| ai_plan_results : "có bản đề xuất"
    trips ||--o{ trip_saved_places : "lưu địa điểm"
    places ||--o{ trip_saved_places : "được lưu vào chuyến"
    trips ||..o{ trip_bookings : "theo dõi lượt đặt"
    places |o..o{ trip_bookings : "được gắn với lượt đặt"
    packing_templates ||..o{ packing_template_items : "gồm mục mẫu"
    packing_categories ||..o{ packing_template_items : "phân loại mục mẫu"
    trips ||..o{ trip_packing_items : "có đồ dùng"
    packing_categories ||..o{ trip_packing_items : "phân loại đồ dùng"
    packing_template_items |o..o{ trip_packing_items : "làm nguồn cho đồ dùng"
    trips ||..o{ trip_expenses : "có khoản chi"
    expense_categories ||..o{ trip_expenses : "phân loại khoản chi"
    accounts ||--o{ favorite_places : "yêu thích địa điểm"
    places ||--o{ favorite_places : "được đánh dấu yêu thích"
    accounts ||--o{ favorite_templates : "yêu thích mẫu"
    itinerary_templates ||--o{ favorite_templates : "được đánh dấu yêu thích"
    accounts ||..o{ reviews : "viết đánh giá"
    places |o..o{ reviews : "nhận đánh giá"
    itinerary_templates |o..o{ reviews : "nhận đánh giá"
    accounts |o..o{ reviews : "kiểm duyệt đánh giá"
    reviews ||..o{ review_reports : "nhận báo cáo"
    accounts ||..o{ review_reports : "gửi báo cáo"
    accounts |o..o{ review_reports : "xử lý báo cáo"
    accounts ||--o{ place_visits : "xác nhận điểm đã ghé"
    trips ||--o{ place_visits : "có xác nhận đã ghé"
    places ||--o{ place_visits : "được xác nhận đã ghé"
    accounts ||..o{ admin_audit_logs : "thực hiện thao tác"
```

## Tài khoản

```mermaid
erDiagram
    accounts {
        uuid id PK
    }
    user_profiles {
        uuid account_id PK, FK
    }
    auth_sessions {
        uuid id PK
        uuid account_id FK
    }
    password_reset_tokens {
        uuid id PK
        uuid account_id FK
    }
    travel_interests {
        bigint id PK
    }
    user_interests {
        uuid account_id PK, FK
        bigint interest_id PK, FK
    }
    accounts ||--o| user_profiles : "có hồ sơ"
    accounts ||..o{ auth_sessions : "có phiên"
    accounts ||..o{ password_reset_tokens : "có mã đặt lại"
    user_profiles ||--o{ user_interests : "chọn sở thích"
    travel_interests ||--o{ user_interests : "được chọn"
```

## Địa lý và danh mục

```mermaid
erDiagram
    travel_interests {
        bigint id PK
    }
    countries {
        varchar code PK
    }
    regions {
        bigint id PK
        varchar country_code FK
        bigint parent_region_id FK
    }
    place_categories {
        bigint id PK
    }
    places {
        uuid id PK
        bigint region_id FK
        bigint category_id FK
        varchar kind FK
    }
    place_images {
        bigint id PK
        uuid place_id FK
    }
    place_opening_hours {
        uuid place_id PK, FK
        smallint weekday PK
        time opens_at PK
    }
    place_seasons {
        uuid place_id PK, FK
        smallint month PK
    }
    place_interests {
        uuid place_id PK, FK
        bigint interest_id PK, FK
    }
    place_external_listings {
        bigint id PK
        uuid place_id FK
    }
    countries ||..o{ regions : "gồm khu vực"
    regions |o..o{ regions : "có khu vực con"
    regions ||..o{ places : "gồm địa điểm"
    place_categories ||..o{ places : "phân loại địa điểm"
    places ||..o{ place_images : "có ảnh"
    places ||--o{ place_opening_hours : "có giờ mở cửa"
    places ||--o{ place_seasons : "được gợi ý theo tháng"
    places ||--o{ place_interests : "phù hợp sở thích"
    travel_interests ||--o{ place_interests : "gắn với địa điểm"
    places ||..o{ place_external_listings : "có nguồn ngoài"
```

## Mẫu và trang chủ

```mermaid
erDiagram
    regions {
        bigint id PK
        varchar country_code FK
        bigint parent_region_id FK
    }
    places {
        uuid id PK
        bigint region_id FK
        bigint category_id FK
        varchar kind FK
    }
    itinerary_templates {
        uuid id PK
        bigint primary_region_id FK
    }
    template_days {
        uuid id PK
        uuid template_id FK
        bigint region_id FK
    }
    template_activities {
        uuid id PK
        uuid template_day_id FK
        uuid place_id FK
    }
    home_features {
        uuid id PK
        uuid place_id FK
        uuid template_id FK
    }
    regions ||..o{ itinerary_templates : "có mẫu nổi bật"
    itinerary_templates ||..o{ template_days : "gồm ngày mẫu"
    regions ||..o{ template_days : "là khu vực của ngày mẫu"
    template_days ||..o{ template_activities : "gồm hoạt động mẫu"
    places |o..o{ template_activities : "được ghé trong mẫu"
    places |o..o{ home_features : "có mục nổi bật"
    itinerary_templates |o..o{ home_features : "có mục nổi bật"
```

## Chuyến đi và lịch trình

```mermaid
erDiagram
    accounts {
        uuid id PK
    }
    travel_interests {
        bigint id PK
    }
    regions {
        bigint id PK
        varchar country_code FK
        bigint parent_region_id FK
    }
    places {
        uuid id PK
        bigint region_id FK
        bigint category_id FK
        varchar kind FK
    }
    itinerary_templates {
        uuid id PK
        bigint primary_region_id FK
    }
    trips {
        uuid id PK
        uuid owner_id FK
        uuid source_template_id FK
    }
    trip_destinations {
        uuid trip_id PK, FK
        bigint region_id PK, FK
    }
    trip_interests {
        uuid trip_id PK, FK
        bigint interest_id PK, FK
    }
    trip_members {
        uuid trip_id PK, FK
        uuid account_id PK, FK
    }
    trip_days {
        uuid id PK
        uuid trip_id FK
        bigint region_id FK
    }
    ai_plan_requests {
        uuid id PK
        uuid trip_id FK
        uuid requested_by FK
    }
    itinerary_activities {
        uuid id PK
        uuid trip_id FK
        uuid trip_day_id FK
        uuid place_id FK
        uuid ai_request_id FK
    }
    ai_plan_results {
        uuid request_id PK, FK
    }
    trip_saved_places {
        uuid trip_id PK, FK
        uuid place_id PK, FK
    }
    trip_bookings {
        uuid id PK
        uuid trip_id FK
        uuid place_id FK
    }
    accounts ||..o{ trips : "sở hữu chuyến đi"
    itinerary_templates |o..o{ trips : "làm nguồn cho chuyến đi"
    trips ||--o{ trip_destinations : "gồm khu vực"
    regions ||--o{ trip_destinations : "được chọn làm điểm đến"
    trips ||--o{ trip_interests : "chọn sở thích"
    travel_interests ||--o{ trip_interests : "định hướng chuyến đi"
    trips ||--o{ trip_members : "có thành viên"
    accounts ||--o{ trip_members : "tham gia chuyến đi"
    trips ||..o{ trip_days : "gồm ngày"
    trip_destinations ||..o{ trip_days : "lên lịch thành ngày"
    trips ||..o{ ai_plan_requests : "có yêu cầu AI"
    accounts ||..o{ ai_plan_requests : "gửi yêu cầu AI"
    trip_days ||..o{ itinerary_activities : "gồm hoạt động"
    places |o..o{ itinerary_activities : "được lên lịch ghé"
    ai_plan_requests |o..o{ itinerary_activities : "sinh hoạt động"
    ai_plan_requests ||--o| ai_plan_results : "có bản đề xuất"
    trips ||--o{ trip_saved_places : "lưu địa điểm"
    places ||--o{ trip_saved_places : "được lưu vào chuyến"
    trips ||..o{ trip_bookings : "theo dõi lượt đặt"
    places |o..o{ trip_bookings : "được gắn với lượt đặt"
```

## Checklist và ngân sách

```mermaid
erDiagram
    trips {
        uuid id PK
        uuid owner_id FK
        uuid source_template_id FK
    }
    packing_categories {
        bigint id PK
    }
    packing_templates {
        uuid id PK
    }
    packing_template_items {
        bigint id PK
        uuid template_id FK
        bigint category_id FK
    }
    trip_packing_items {
        uuid id PK
        uuid trip_id FK
        bigint category_id FK
        bigint source_template_item_id FK
    }
    expense_categories {
        bigint id PK
    }
    trip_expenses {
        uuid id PK
        uuid trip_id FK
        bigint category_id FK
    }
    packing_templates ||..o{ packing_template_items : "gồm mục mẫu"
    packing_categories ||..o{ packing_template_items : "phân loại mục mẫu"
    trips ||..o{ trip_packing_items : "có đồ dùng"
    packing_categories ||..o{ trip_packing_items : "phân loại đồ dùng"
    packing_template_items |o..o{ trip_packing_items : "làm nguồn cho đồ dùng"
    trips ||..o{ trip_expenses : "có khoản chi"
    expense_categories ||..o{ trip_expenses : "phân loại khoản chi"
```

## Tương tác, lịch sử và vận hành

```mermaid
erDiagram
    accounts {
        uuid id PK
    }
    places {
        uuid id PK
        bigint region_id FK
        bigint category_id FK
        varchar kind FK
    }
    itinerary_templates {
        uuid id PK
        bigint primary_region_id FK
    }
    trips {
        uuid id PK
        uuid owner_id FK
        uuid source_template_id FK
    }
    favorite_places {
        uuid account_id PK, FK
        uuid place_id PK, FK
    }
    favorite_templates {
        uuid account_id PK, FK
        uuid template_id PK, FK
    }
    reviews {
        uuid id PK
        uuid account_id FK
        uuid place_id FK
        uuid template_id FK
        uuid moderated_by FK
    }
    review_reports {
        uuid id PK
        uuid review_id FK
        uuid reported_by FK
        uuid resolved_by FK
    }
    place_visits {
        uuid account_id PK, FK
        uuid trip_id PK, FK
        uuid place_id PK, FK
        date visited_on PK
    }
    admin_audit_logs {
        bigint id PK
        uuid actor_id FK
    }
    accounts ||--o{ favorite_places : "yêu thích địa điểm"
    places ||--o{ favorite_places : "được đánh dấu yêu thích"
    accounts ||--o{ favorite_templates : "yêu thích mẫu"
    itinerary_templates ||--o{ favorite_templates : "được đánh dấu yêu thích"
    accounts ||..o{ reviews : "viết đánh giá"
    places |o..o{ reviews : "nhận đánh giá"
    itinerary_templates |o..o{ reviews : "nhận đánh giá"
    accounts |o..o{ reviews : "kiểm duyệt đánh giá"
    reviews ||..o{ review_reports : "nhận báo cáo"
    accounts ||..o{ review_reports : "gửi báo cáo"
    accounts |o..o{ review_reports : "xử lý báo cáo"
    accounts ||--o{ place_visits : "xác nhận điểm đã ghé"
    trips ||--o{ place_visits : "có xác nhận đã ghé"
    places ||--o{ place_visits : "được xác nhận đã ghé"
    accounts ||..o{ admin_audit_logs : "thực hiện thao tác"
```

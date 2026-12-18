# Sơ đồ quan hệ TripMind

Các cạnh biểu diễn khóa ngoại có hiệu lực ở Flyway `005.2`. Với khóa ngoại ghép, nhãn cho biết nhóm cột của bảng con. `home_features` phải trỏ đến đúng một địa điểm hoặc một mẫu. Xem chi tiết kiểu và các ràng buộc trong [từ điển dữ liệu](database_dictionary.md).

```mermaid
erDiagram
    ACCOUNTS {
        uuid id PK
        varchar email UK
        text password_hash
        varchar role
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    ADMIN_AUDIT_LOGS {
        bigint id PK
        uuid actor_id FK
        varchar action
        varchar target_type
        varchar target_key
        uuid request_id
        timestamptz created_at
    }
    AUTH_SESSIONS {
        uuid id PK
        uuid account_id FK
        bytea refresh_token_hash UK
        timestamptz created_at
        timestamptz expires_at
        timestamptz revoked_at
    }
    COUNTRIES {
        varchar code PK
        varchar name
    }
    FLYWAY_SCHEMA_HISTORY {
        integer installed_rank PK
        varchar version
        varchar description
        varchar type
        varchar script
        integer checksum
        varchar installed_by
        timestamp installed_on
        integer execution_time
        boolean success
    }
    HOME_FEATURES {
        uuid id PK
        uuid place_id FK
        uuid template_id FK
        varchar slot
        varchar title_override
        smallint position
        timestamptz starts_at
        timestamptz ends_at
        boolean is_active
    }
    ITINERARY_ACTIVITIES {
        uuid id PK
        uuid trip_id FK
        uuid trip_day_id FK
        uuid place_id FK
        uuid ai_request_id
        varchar source
        varchar title
        smallint position
        time starts_at
        time ends_at
        smallint travel_minutes
        varchar transport_mode
        numeric estimated_cost
        varchar currency_code
        text notes
        varchar status
        timestamptz created_at
        timestamptz updated_at
        uuid external_place_id FK
        smallint duration_minutes
    }
    ITINERARY_TEMPLATES {
        uuid id PK
        bigint primary_region_id FK
        varchar slug UK
        varchar title
        text description
        text cover_url
        varchar status
        timestamptz created_at
        timestamptz updated_at
        timestamptz published_at
    }
    PASSWORD_RESET_TOKENS {
        uuid id PK
        uuid account_id FK
        bytea token_hash UK
        timestamptz created_at
        timestamptz expires_at
        timestamptz used_at
    }
    PLACE_CATEGORIES {
        bigint id PK
        varchar kind
        varchar code
        varchar name
        boolean is_active
    }
    PLACE_IMAGES {
        bigint id PK
        uuid place_id FK
        text url
        varchar alt_text
        smallint position
    }
    PLACE_INTERESTS {
        uuid place_id PK, FK
        bigint interest_id PK, FK
    }
    PLACE_OPENING_HOURS {
        uuid place_id PK, FK
        smallint weekday PK
        time opens_at PK
        time closes_at
        boolean closes_next_day
    }
    PLACE_SEASONS {
        uuid place_id PK, FK
        smallint month PK
        varchar note
    }
    PLACES {
        uuid id PK
        bigint region_id FK
        bigint category_id FK
        varchar kind FK
        varchar slug UK
        varchar name
        text description
        text address
        numeric latitude
        numeric longitude
        varchar time_zone
        numeric price_from
        numeric price_to
        varchar currency_code
        varchar price_unit
        smallint visit_minutes
        smallint hotel_stars
        integer popularity_score
        varchar status
        timestamptz created_at
        timestamptz updated_at
    }
    REGIONS {
        bigint id PK
        varchar country_code FK
        bigint parent_region_id FK
        varchar kind
        varchar code
        varchar name
        varchar time_zone
        varchar map_key
        boolean is_active
    }
    TEMPLATE_ACTIVITIES {
        uuid id PK
        uuid template_day_id FK
        uuid place_id FK
        varchar title
        smallint position
        time starts_at
        time ends_at
        smallint travel_minutes
        varchar transport_mode
        numeric estimated_cost
        varchar currency_code
        text notes
    }
    TEMPLATE_DAYS {
        uuid id PK
        uuid template_id FK
        bigint region_id FK
        smallint day_number
        varchar time_zone
        varchar title
    }
    TRAVEL_INTERESTS {
        bigint id PK
        varchar code UK
        varchar name
        boolean is_active
    }
    TRIP_COMPANIONS {
        uuid trip_id PK, FK
        smallint position PK
        varchar name
    }
    TRIP_DAYS {
        uuid id PK
        uuid trip_id FK
        bigint region_id FK
        date travel_date
        varchar time_zone
        varchar title
    }
    TRIP_DESTINATIONS {
        uuid trip_id PK, FK
        bigint region_id PK, FK
        smallint position
    }
    TRIP_EXTERNAL_PLACES {
        uuid id PK
        uuid trip_id FK
        varchar provider
        varchar external_id
        text name
        text address
        text region
        float8 latitude
        float8 longitude
        text attribution
        text attribution_url
        boolean is_saved
    }
    TRIP_INTERESTS {
        uuid trip_id PK, FK
        bigint interest_id PK, FK
    }
    TRIP_SAVED_PLACES {
        uuid trip_id PK, FK
        uuid place_id PK, FK
        varchar notes
        timestamptz created_at
    }
    TRIPS {
        uuid id PK
        uuid owner_id FK
        uuid source_template_id FK
        varchar title
        date start_date
        date end_date
        smallint party_size
        varchar travel_style
        varchar transport_mode
        varchar status
        varchar currency_code
        numeric budget_amount
        bigint version
        timestamptz completed_at
        timestamptz archived_at
        timestamptz deleted_at
        timestamptz created_at
        timestamptz updated_at
        varchar notes
        varchar party_type
        uuid client_request_id
        varchar request_hash
    }
    USER_INTERESTS {
        uuid account_id PK, FK
        bigint interest_id PK, FK
    }
    USER_PROFILES {
        uuid account_id PK, FK
        varchar display_name
        text avatar_url
        varchar bio
        timestamptz updated_at
    }
    ACCOUNTS ||..o{ ADMIN_AUDIT_LOGS : "actor_id"
    ACCOUNTS ||..o{ AUTH_SESSIONS : "account_id"
    PLACES |o..o{ HOME_FEATURES : "place_id"
    ITINERARY_TEMPLATES |o..o{ HOME_FEATURES : "template_id"
    TRIP_EXTERNAL_PLACES |o..o{ ITINERARY_ACTIVITIES : "trip_id + external_place_id"
    PLACES |o..o{ ITINERARY_ACTIVITIES : "place_id"
    TRIP_DAYS ||..o{ ITINERARY_ACTIVITIES : "trip_id + trip_day_id"
    REGIONS ||..o{ ITINERARY_TEMPLATES : "primary_region_id"
    ACCOUNTS ||..o{ PASSWORD_RESET_TOKENS : "account_id"
    PLACES ||..o{ PLACE_IMAGES : "place_id"
    TRAVEL_INTERESTS ||--o{ PLACE_INTERESTS : "interest_id"
    PLACES ||--o{ PLACE_INTERESTS : "place_id"
    PLACES ||--o{ PLACE_OPENING_HOURS : "place_id"
    PLACES ||--o{ PLACE_SEASONS : "place_id"
    PLACE_CATEGORIES ||..o{ PLACES : "category_id + kind"
    REGIONS ||..o{ PLACES : "region_id"
    COUNTRIES ||..o{ REGIONS : "country_code"
    REGIONS |o..o{ REGIONS : "parent_region_id + country_code"
    PLACES |o..o{ TEMPLATE_ACTIVITIES : "place_id"
    TEMPLATE_DAYS ||..o{ TEMPLATE_ACTIVITIES : "template_day_id"
    REGIONS ||..o{ TEMPLATE_DAYS : "region_id"
    ITINERARY_TEMPLATES ||..o{ TEMPLATE_DAYS : "template_id"
    TRIPS ||--o{ TRIP_COMPANIONS : "trip_id"
    TRIPS ||..o{ TRIP_DAYS : "trip_id"
    TRIP_DESTINATIONS ||..o{ TRIP_DAYS : "trip_id + region_id"
    REGIONS ||--o{ TRIP_DESTINATIONS : "region_id"
    TRIPS ||--o{ TRIP_DESTINATIONS : "trip_id"
    TRIPS ||..o{ TRIP_EXTERNAL_PLACES : "trip_id"
    TRAVEL_INTERESTS ||--o{ TRIP_INTERESTS : "interest_id"
    TRIPS ||--o{ TRIP_INTERESTS : "trip_id"
    PLACES ||--o{ TRIP_SAVED_PLACES : "place_id"
    TRIPS ||--o{ TRIP_SAVED_PLACES : "trip_id"
    ACCOUNTS ||..o{ TRIPS : "owner_id"
    ITINERARY_TEMPLATES |o..o{ TRIPS : "source_template_id"
    USER_PROFILES ||--o{ USER_INTERESTS : "account_id"
    TRAVEL_INTERESTS ||--o{ USER_INTERESTS : "interest_id"
    ACCOUNTS ||--o| USER_PROFILES : "account_id"
```

SET LOCAL search_path TO tripmind, pg_catalog;

ALTER TABLE user_profiles
    ADD COLUMN phone_number varchar(17) CHECK (phone_number ~ '^\+?[0-9]{7,15}$'),
    ADD COLUMN residence varchar(120),
    ADD COLUMN preferred_language varchar(2) CHECK (preferred_language IN ('vi', 'en'));

GRANT SELECT (phone_number, residence, preferred_language),
      UPDATE (phone_number, residence, preferred_language) ON user_profiles TO tripmind_user_api;

INSERT INTO expense_categories (code, name) VALUES ('ENTERTAINMENT', 'Giải trí')
ON CONFLICT (code) DO NOTHING;

INSERT INTO travel_interests (code, name) VALUES
    ('BEACH', 'Biển đảo'), ('MOUNTAINS', 'Núi rừng'), ('HISTORY', 'Lịch sử'),
    ('SHOPPING', 'Mua sắm'), ('PHOTOGRAPHY', 'Nhiếp ảnh'), ('FAMILY', 'Du lịch gia đình'),
    ('BUDGET_TRAVEL', 'Du lịch tiết kiệm'), ('LUXURY', 'Du lịch sang trọng'),
    ('CITY_EXPLORATION', 'Khám phá thành phố'), ('AMUSEMENT_PARKS', 'Công viên giải trí')
ON CONFLICT (code) DO NOTHING;

ALTER TABLE trip_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE trip_packing_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY own_trip_expenses ON trip_expenses TO tripmind_user_api
    USING (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_expenses.trip_id
        AND t.deleted_at IS NULL AND t.owner_id::text = current_setting('tripmind.account_id', true)));
CREATE POLICY own_trip_packing ON trip_packing_items TO tripmind_user_api
    USING (EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_packing_items.trip_id
        AND t.deleted_at IS NULL AND t.owner_id::text = current_setting('tripmind.account_id', true)));

GRANT SELECT, DELETE ON trip_expenses, trip_packing_items TO tripmind_user_api;
GRANT INSERT (id, trip_id, category_id, description, amount, spent_on, notes),
      UPDATE (category_id, description, amount, spent_on, notes, updated_at) ON trip_expenses TO tripmind_user_api;
GRANT INSERT (id, trip_id, category_id, name, quantity, is_packed),
      UPDATE (category_id, name, quantity, is_packed, updated_at) ON trip_packing_items TO tripmind_user_api;

CREATE VIEW admin_customer_journey_summary AS
SELECT a.id AS account_id, COALESCE(t.created_trips, 0) AS created_trips,
       COALESCE(t.completed_trips, 0) AS completed_trips
FROM accounts a
LEFT JOIN (
    SELECT owner_id, count(*) AS created_trips,
           count(*) FILTER (WHERE status = 'COMPLETED') AS completed_trips
    FROM trips WHERE deleted_at IS NULL GROUP BY owner_id
) t ON t.owner_id = a.id
WHERE a.role = 'USER';

REVOKE ALL ON admin_customer_journey_summary FROM PUBLIC;
GRANT SELECT ON admin_customer_journey_summary TO tripmind_admin_api;

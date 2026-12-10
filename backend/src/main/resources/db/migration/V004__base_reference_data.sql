SET LOCAL search_path TO tripmind, pg_catalog;

INSERT INTO countries (code, name)
VALUES ('VN', 'Việt Nam');

INSERT INTO travel_interests (code, name)
VALUES ('CULTURE', 'Văn hóa'), ('NATURE', 'Thiên nhiên'), ('FOOD', 'Ẩm thực'),
       ('ADVENTURE', 'Phiêu lưu'), ('RELAXATION', 'Nghỉ dưỡng');

INSERT INTO place_categories (kind, code, name)
VALUES ('ATTRACTION', 'CULTURE', 'Văn hóa và di sản'),
       ('ATTRACTION', 'NATURE', 'Thiên nhiên'),
       ('ATTRACTION', 'ENTERTAINMENT', 'Giải trí'),
       ('ATTRACTION', 'OTHER', 'Điểm tham quan khác'),
       ('HOTEL', 'HOTEL', 'Khách sạn'),
       ('HOTEL', 'RESORT', 'Khu nghỉ dưỡng'),
       ('HOTEL', 'OTHER', 'Lưu trú khác'),
       ('RESTAURANT', 'RESTAURANT', 'Nhà hàng'),
       ('RESTAURANT', 'CAFE', 'Quán cà phê'),
       ('RESTAURANT', 'OTHER', 'Ăn uống khác');

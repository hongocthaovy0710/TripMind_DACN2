-- Nội dung biên soạn cho TripMind. Nạp thủ công sau V005 trên môi trường đã được xác nhận.
-- Địa danh: https://vietnam.travel/vi/place-to-go/ và https://vietnam.travel/
-- Mùa tham khảo: https://vietnam.travel/things-to-do/vietnam-monthly-guide/
-- Khí hậu theo vùng: https://vietnam.travel/things-to-do/weather-and-climate-vietnam/
-- Củ Chi: https://vietnam.travel/place-to-go/southeastern-vietnam/ho-chi-minh-city/
-- Vòng cung Hà Giang: https://vietnam.travel/vi/things-to-do/ha-giang-loop-four-day-road-trip/
-- Credits ảnh: /photo-credits trong ứng dụng. Dữ liệu không gồm tọa độ, giờ, giá hay chỉ số tương tác.
BEGIN;
SET LOCAL search_path TO tripmind, pg_catalog;

CREATE TEMP TABLE editorial_seed (
    slug text PRIMARY KEY, place_name text NOT NULL, region_code text NOT NULL, region_name text NOT NULL,
    category text NOT NULL, description text NOT NULL, interest_codes text[] NOT NULL,
    months smallint[] NOT NULL, season_note text NOT NULL, image_path text, image_alt text, feature_position smallint
) ON COMMIT DROP;

INSERT INTO editorial_seed VALUES
('cao-nguyen-da-dong-van','Cao nguyên đá Đồng Văn','TM-DONG-VAN','Đồng Văn, Hà Giang','NATURE',
 'Những dãy núi đá vôi nối tiếp, các bản làng vùng cao và đường đèo tạo nên cảnh quan đặc trưng của cao nguyên.',
 ARRAY['NATURE','ADVENTURE','CULTURE'], ARRAY[11]::smallint[],
 'Tháng 11 là thời gian tham khảo để lên kế hoạch ghé vùng cao Hà Giang và tìm hiểu mùa hoa.','/catalog-images/ha-giang.jpg','Cảnh đèo Mã Pì Lèng trên cao nguyên đá Đồng Văn',NULL),
('bien-my-khe','Biển Mỹ Khê','TM-DA-NANG','Đà Nẵng','NATURE',
 'Một bãi biển nằm gần trung tâm Đà Nẵng, phù hợp để tản bộ dọc bờ và kết hợp khám phá thành phố.',
 ARRAY['NATURE','RELAXATION'], ARRAY[2,3,4,5,6,7,8]::smallint[],
 'Các tháng khô hơn ở Đà Nẵng thuận tiện cho hoạt động ven biển.','/catalog-images/da-nang.jpg','Biển Mỹ Khê, Đà Nẵng',6),
('pho-co-hoi-an','Phố cổ Hội An','TM-HOI-AN','Hội An','CULTURE',
 'Dạo qua các dãy nhà cổ, hội quán và những con phố nhỏ ở thương cảng lịch sử bên sông Hoài.',
 ARRAY['CULTURE','FOOD'], ARRAY[2,3,4,5]::smallint[],
 'Đầu mùa khô là một dịp phù hợp để khám phá khu phố cổ bằng cách đi bộ.',
 '/catalog-images/hoi-an.jpg','Chùa Cầu ở Hội An',2),
('dai-noi-hue','Đại Nội Huế','TM-HUE','Huế','CULTURE',
 'Quần thể cung điện và cổng thành giúp hình dung đời sống hoàng cung dưới triều Nguyễn.',
 ARRAY['CULTURE'], ARRAY[3,4,5]::smallint[],
 'Các tháng đầu mùa khô thuận tiện khi dành nhiều thời gian tham quan ngoài trời.',
 '/catalog-images/hue.jpg','Kiến trúc Đại Nội Huế',4),
('ho-xuan-huong','Hồ Xuân Hương','TM-DA-LAT','Đà Lạt','NATURE',
 'Mặt hồ ở trung tâm Đà Lạt là điểm dừng để đi dạo và bắt đầu hành trình khám phá thành phố cao nguyên.',
 ARRAY['NATURE','RELAXATION'], ARRAY[12,1,2,3]::smallint[],
 'Mùa khô ở Đà Lạt phù hợp hơn cho các buổi đi dạo quanh hồ.','/catalog-images/da-lat.jpg','Hồ Xuân Hương, Đà Lạt',NULL),
('trang-an','Tràng An','TM-NINH-BINH','Ninh Bình','NATURE',
 'Cảnh quan núi đá vôi, hang xuyên thủy và các tuyến thuyền trên vùng đất ngập nước.',
 ARRAY['NATURE','RELAXATION','CULTURE'], ARRAY[2,3,4]::smallint[],
 'Cuối đông và đầu xuân là thời điểm tham khảo cho chuyến đi ngắm cảnh Ninh Bình.',
 '/catalog-images/trang-an.jpg','Thuyền và núi đá vôi tại Tràng An',1),
('vinh-ha-long','Vịnh Hạ Long','TM-HA-LONG','Hạ Long','NATURE',
 'Mặt vịnh và các đảo đá vôi tạo thành cảnh quan đặc trưng của vùng biển Quảng Ninh.',
 ARRAY['NATURE','RELAXATION'], ARRAY[4,5,9,10,11]::smallint[],
 'Thời điểm này thường thuận lợi hơn để lên kế hoạch ngắm cảnh trên vịnh.',
 '/catalog-images/ha-long.jpg','Các đảo đá vôi trên Vịnh Hạ Long',3),
('thung-lung-muong-hoa','Thung lũng Mường Hoa','TM-SA-PA','Sa Pa','NATURE',
 'Thung lũng với ruộng bậc thang và các bản làng, phù hợp cho chuyến đi bộ ngắm cảnh vùng cao.',
 ARRAY['NATURE','ADVENTURE','CULTURE'], ARRAY[9]::smallint[],
 'Tháng 9 có thể trùng với mùa lúa chín. Thời điểm thu hoạch thay đổi theo từng bản và từng năm.',
 '/catalog-images/sa-pa.jpg','Ruộng bậc thang tại Sa Pa',5),
('bien-nha-trang','Bãi biển Nha Trang','TM-NHA-TRANG','Nha Trang','NATURE',
 'Dải bờ biển dọc thành phố Nha Trang, nơi có thể kết hợp đi dạo ven biển và khám phá ẩm thực.',
 ARRAY['NATURE','FOOD','RELAXATION'], ARRAY[2,3,4,5,6,7,8]::smallint[],
 'Mùa khô là thời gian tham khảo cho các hoạt động ven biển tại Nha Trang.','/catalog-images/nha-trang.jpg','Bãi biển Nha Trang',NULL),
('bai-sao','Bãi Sao','TM-PHU-QUOC','Phú Quốc','NATURE',
 'Một bãi biển phía nam Phú Quốc với bờ cát sáng màu, thích hợp cho một điểm dừng nghỉ ngơi.',
 ARRAY['NATURE','RELAXATION'], ARRAY[11,12,1,2,3]::smallint[],
 'Mùa khô tại Phú Quốc thường thuận tiện hơn cho kế hoạch nghỉ dưỡng ven biển.','/catalog-images/phu-quoc.jpg','Bãi Sao, Phú Quốc',NULL),
('ho-hoan-kiem','Hồ Hoàn Kiếm','TM-HA-NOI','Hà Nội','CULTURE',
 'Hồ nằm cạnh khu phố cổ, nối các không gian đi bộ và những địa danh gắn với lịch sử Hà Nội.',
 ARRAY['CULTURE','FOOD'], ARRAY[9,10,11]::smallint[],
 'Mùa thu Hà Nội thường dịu hơn và phù hợp cho một buổi đi bộ quanh hồ.','/catalog-images/ha-noi.jpg','Hồ Hoàn Kiếm, Hà Nội',NULL),
('dia-dao-cu-chi','Địa đạo Củ Chi','TM-CU-CHI','Củ Chi, Thành phố Hồ Chí Minh','CULTURE',
 'Khu di tích lưu giữ một hệ thống đường hầm và không gian trưng bày về lịch sử Củ Chi trong thời chiến.',
 ARRAY['CULTURE'], ARRAY[12,1,2,3,4]::smallint[],
 'Các tháng mùa khô thường thuận tiện hơn cho hành trình đến khu di tích và tham quan ngoài trời.','/catalog-images/cu-chi.jpg','Khu di tích địa đạo Củ Chi',NULL);

INSERT INTO regions (country_code,kind,code,name,time_zone)
SELECT 'VN','LOCALITY',region_code,region_name,'Asia/Ho_Chi_Minh' FROM editorial_seed
ON CONFLICT (country_code,code) DO NOTHING;

-- Chỉ thêm ảnh, mùa, thẻ và vị trí nổi bật cho các mục do chính lần nạp này tạo.
CREATE TEMP TABLE editorial_new_places (id uuid PRIMARY KEY, slug text NOT NULL UNIQUE) ON COMMIT DROP;
WITH new_places AS (
    INSERT INTO places (region_id,category_id,kind,slug,name,description,status)
    SELECT r.id,c.id,'ATTRACTION',s.slug,s.place_name,s.description,'PUBLISHED'
    FROM editorial_seed s
    JOIN regions r ON r.country_code='VN' AND r.code=s.region_code
    JOIN place_categories c ON c.kind='ATTRACTION' AND c.code=s.category
    ON CONFLICT (slug) DO NOTHING
    RETURNING id,slug
)
INSERT INTO editorial_new_places SELECT id,slug FROM new_places;

INSERT INTO place_images (place_id,url,alt_text,position)
SELECT p.id,s.image_path,s.image_alt,1 FROM editorial_seed s JOIN editorial_new_places p USING (slug)
WHERE s.image_path IS NOT NULL ON CONFLICT (place_id,position) DO NOTHING;

INSERT INTO place_seasons (place_id,month,note)
SELECT p.id,m,s.season_note FROM editorial_seed s JOIN editorial_new_places p USING (slug) CROSS JOIN LATERAL unnest(s.months) m
ON CONFLICT (place_id,month) DO NOTHING;

INSERT INTO place_interests (place_id,interest_id)
SELECT p.id,i.id FROM editorial_seed s JOIN editorial_new_places p USING (slug)
JOIN travel_interests i ON i.code=ANY(s.interest_codes)
ON CONFLICT (place_id,interest_id) DO NOTHING;

INSERT INTO home_features (place_id,slot,position)
SELECT p.id,'FEATURED_PLACE',s.feature_position FROM editorial_seed s JOIN editorial_new_places p USING (slug)
WHERE s.feature_position IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM home_features f WHERE f.place_id=p.id AND f.slot='FEATURED_PLACE');

CREATE TEMP TABLE editorial_template_seed (
    slug text PRIMARY KEY, anchor_slug text NOT NULL, title text NOT NULL, description text NOT NULL, feature_position smallint NOT NULL
) ON COMMIT DROP;
INSERT INTO editorial_template_seed VALUES
('ninh-binh-hai-ngay','trang-an','Ninh Bình trong hai ngày','Nhịp đi chậm để dành thời gian cho cảnh quan Tràng An và di sản Hoa Lư.',1),
('hoi-an-mot-ngay','pho-co-hoi-an','Hội An trong một ngày','Một ngày đi bộ qua khu phố di sản, ghé Chùa Cầu và dọc theo sông Hoài.',2),
('hue-hai-ngay','dai-noi-hue','Hai ngày khám phá Huế','Khám phá di sản cung đình rồi dành một ngày cho cảnh quan dọc sông Hương.',3),
('da-nang-ba-ngay','bien-my-khe','Đà Nẵng trong ba ngày','Dành thời gian cho bờ biển, không gian thành phố và danh thắng Ngũ Hành Sơn.',4),
('ha-noi-cuoi-tuan','ho-hoan-kiem','Hà Nội cuối tuần','Hai ngày dành cho khu phố quanh hồ Hoàn Kiếm và các điểm văn hóa trong thành phố.',5),
('da-lat-cuoi-tuan','ho-xuan-huong','Đà Lạt cuối tuần','Dành một ngày ở trung tâm và một ngày khám phá cảnh quan quanh hồ Tuyền Lâm.',6),
('ha-giang-bon-ngay','cao-nguyen-da-dong-van','Hà Giang trong bốn ngày','Một cung đường tham khảo từ Quản Bạ qua Đồng Văn, Mã Pì Lèng và Du Già.',7),
('phu-quoc-ba-ngay','bai-sao','Phú Quốc trong ba ngày','Kết hợp bãi biển phía nam, không gian ven biển Dương Đông và sinh hoạt làng chài.',8);

CREATE TEMP TABLE editorial_new_templates (id uuid PRIMARY KEY, slug text NOT NULL UNIQUE, primary_region_id bigint NOT NULL)
ON COMMIT DROP;
WITH new_templates AS (
    INSERT INTO itinerary_templates (primary_region_id,slug,title,description,cover_url,status,published_at)
    SELECT p.region_id,t.slug,t.title,t.description,s.image_path,'PUBLISHED',CURRENT_TIMESTAMP
    FROM editorial_template_seed t JOIN places p ON p.slug=t.anchor_slug JOIN editorial_seed s ON s.slug=t.anchor_slug
    WHERE p.status='PUBLISHED'
    ON CONFLICT (slug) DO NOTHING
    RETURNING id,slug,primary_region_id
)
INSERT INTO editorial_new_templates SELECT id,slug,primary_region_id FROM new_templates;

CREATE TEMP TABLE editorial_day_seed (slug text, day_number smallint, title text, activity text, second_activity text, anchor boolean)
ON COMMIT DROP;
INSERT INTO editorial_day_seed VALUES
('ninh-binh-hai-ngay',1,'Cảnh quan núi nước','Tham quan Tràng An bằng thuyền theo tuyến đang mở','Dành thời gian ngắm cảnh ven sông',true),
('ninh-binh-hai-ngay',2,'Di sản Hoa Lư','Tham quan khu di tích Cố đô Hoa Lư','Tìm hiểu lịch sử qua các đền thờ trong khu di tích',false),
('hoi-an-mot-ngay',1,'Một ngày bên sông Hoài','Tản bộ trong phố cổ và ghé Chùa Cầu','Dạo dọc sông Hoài và tìm hiểu các nghề thủ công địa phương',true),
('hue-hai-ngay',1,'Huế cung đình','Tham quan Đại Nội','Dạo ngoài Kinh thành và quan sát kiến trúc cổng thành',true),
('hue-hai-ngay',2,'Dọc sông Hương','Ghé chùa Thiên Mụ','Đến khu vực ven sông Hương để ngắm cảnh',false),
('da-nang-ba-ngay',1,'Nhịp sống ven biển','Tản bộ tại biển Mỹ Khê','Tìm hiểu ẩm thực ven biển Đà Nẵng',true),
('da-nang-ba-ngay',2,'Ngũ Hành Sơn','Tham quan danh thắng Ngũ Hành Sơn','Dừng chân ở khu vực làng đá Non Nước',false),
('da-nang-ba-ngay',3,'Dọc sông Hàn','Đi dạo dọc bờ sông Hàn','Khám phá khu vực trung tâm thành phố',false),
('ha-noi-cuoi-tuan',1,'Hồ và phố cổ','Đi bộ quanh hồ Hoàn Kiếm','Khám phá các phố nghề trong khu phố cổ',true),
('ha-noi-cuoi-tuan',2,'Một ngày văn hóa','Tham quan Văn Miếu – Quốc Tử Giám','Dành thời gian tìm hiểu một bảo tàng theo lịch mở cửa',false),
('da-lat-cuoi-tuan',1,'Trung tâm Đà Lạt','Đi bộ quanh hồ Xuân Hương','Ghé chợ Đà Lạt để tìm hiểu đặc sản địa phương',true),
('da-lat-cuoi-tuan',2,'Hồ Tuyền Lâm','Ngắm cảnh tại khu vực hồ Tuyền Lâm','Tham quan Thiền viện Trúc Lâm',false),
('ha-giang-bon-ngay',1,'Qua Quản Bạ','Đi qua Cổng trời Quản Bạ','Dừng ở khu vực ngắm Núi Đôi Quản Bạ',false),
('ha-giang-bon-ngay',2,'Cao nguyên Đồng Văn','Khám phá cảnh quan cao nguyên đá Đồng Văn','Tản bộ ở phố cổ Đồng Văn',true),
('ha-giang-bon-ngay',3,'Mã Pì Lèng và Mèo Vạc','Ngắm hẻm vực sông Nho Quế từ điểm dừng hợp lệ trên đèo Mã Pì Lèng','Tiếp tục qua thị trấn Mèo Vạc',false),
('ha-giang-bon-ngay',4,'Du Già và đường về','Đi bộ quanh khu dân cư Du Già','Trở lại khu vực trung tâm Hà Giang',false),
('phu-quoc-ba-ngay',1,'Bờ biển phía nam','Dạo chơi ở Bãi Sao','Ghé khu vực An Thới',true),
('phu-quoc-ba-ngay',2,'Không gian Dương Đông','Ghé Dinh Cậu','Dạo chợ đêm Phú Quốc theo lịch hoạt động',false),
('phu-quoc-ba-ngay',3,'Nhịp sống làng chài','Tham quan khu vực Hàm Ninh','Dành thời gian tìm hiểu ẩm thực biển địa phương',false);

INSERT INTO template_days (template_id,region_id,day_number,time_zone,title)
SELECT t.id,t.primary_region_id,d.day_number,'Asia/Ho_Chi_Minh',d.title
FROM editorial_day_seed d JOIN editorial_new_templates t USING (slug)
ON CONFLICT (template_id,day_number) DO NOTHING;

-- UNIQUE (day,position) là DEFERRABLE. NOT EXISTS phù hợp với thao tác nạp tuần tự của Migration Owner.
INSERT INTO template_activities (template_day_id,place_id,title,position)
SELECT d.id,CASE WHEN source.anchor AND activity.position=1 THEN p.id END,activity.title,activity.position
FROM editorial_day_seed source JOIN editorial_new_templates t USING (slug)
JOIN editorial_template_seed s USING (slug) JOIN places p ON p.slug=s.anchor_slug
JOIN template_days d ON d.template_id=t.id AND d.day_number=source.day_number
CROSS JOIN LATERAL (VALUES (1,source.activity),(2,source.second_activity)) activity(position,title)
WHERE NOT EXISTS (SELECT 1 FROM template_activities a WHERE a.template_day_id=d.id AND a.position=activity.position);

INSERT INTO home_features (template_id,slot,position)
SELECT t.id,'FEATURED_TEMPLATE',s.feature_position FROM editorial_template_seed s JOIN editorial_new_templates t USING (slug)
WHERE NOT EXISTS (SELECT 1 FROM home_features f WHERE f.template_id=t.id AND f.slot='FEATURED_TEMPLATE');

COMMIT;

--
-- PostgreSQL database dump
--

\restrict BmsFnjuzTSTWTRk92fzRIaSx5HhzDz2HOdMXBONGbGPhBAIik1cGMPb71dgJpYh

-- Dumped from database version 17.12
-- Dumped by pg_dump version 17.12

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Data for Name: accounts; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.accounts (id, email, password_hash, role, status, created_at, updated_at) FROM stdin;
10000000-0000-4000-8000-000000000001	khach.demo@example.invalid	DEMO_LOGIN_DISABLED	USER	CLOSED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00
\.


--
-- Data for Name: admin_audit_logs; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.admin_audit_logs (id, actor_id, action, target_type, target_key, request_id, created_at) FROM stdin;
\.


--
-- Data for Name: auth_sessions; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.auth_sessions (id, account_id, refresh_token_hash, created_at, expires_at, revoked_at) FROM stdin;
\.


--
-- Data for Name: countries; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.countries (code, name) FROM stdin;
VN	Việt Nam
\.


--
-- Data for Name: flyway_schema_history; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.flyway_schema_history (installed_rank, version, description, type, script, checksum, installed_by, installed_on, execution_time, success) FROM stdin;
0	\N	<< Flyway Schema Creation >>	SCHEMA	"tripmind"	\N	submission_owner	2026-12-15 09:35:34.317743	0	t
1	001	accounts and profiles	SQL	V001__accounts_and_profiles.sql	1119815127	submission_owner	2026-12-15 09:35:34.391199	123	t
2	002	place catalog	SQL	V002__place_catalog.sql	1659831443	submission_owner	2026-12-15 09:35:34.574806	80	t
3	003	trips and manual itinerary	SQL	V003__trips_and_manual_itinerary.sql	1646453874	submission_owner	2026-12-15 09:35:34.693229	72	t
4	004	base reference data	SQL	V004__base_reference_data.sql	864561132	submission_owner	2026-12-15 09:35:34.797171	16	t
5	005	templates and discovery	SQL	V005__templates_and_discovery.sql	1740119727	submission_owner	2026-12-15 09:35:34.824873	90	t
6	005.1	personal trip management	SQL	V005.1__personal_trip_management.sql	1161156755	submission_owner	2026-12-15 09:35:34.936128	49	t
7	005.2	global planner destinations	SQL	V005.2__global_planner_destinations.sql	-692092333	submission_owner	2026-12-15 09:35:34.9961	6	t
\.


--
-- Data for Name: regions; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.regions (id, country_code, parent_region_id, kind, code, name, time_zone, map_key, is_active) FROM stdin;
1	VN	\N	PROVINCE	VN-DEMO	Vùng Demo TripMind	Asia/Ho_Chi_Minh	tripmind-demo	t
2	VN	1	LOCALITY	VN-DEMO-CENTER	Trung tâm Demo	Asia/Ho_Chi_Minh	\N	t
\.


--
-- Data for Name: itinerary_templates; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.itinerary_templates (id, primary_region_id, slug, title, description, cover_url, status, created_at, updated_at, published_at) FROM stdin;
30000000-0000-4000-8000-000000000001	1	mot-ngay-demo	Một ngày khám phá Demo	Mẫu lịch trình hư cấu một ngày.	\N	PUBLISHED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	2026-12-01 01:00:00+00
\.


--
-- Data for Name: place_categories; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_categories (id, kind, code, name, is_active) FROM stdin;
1	ATTRACTION	CULTURE	Văn hóa và di sản	t
2	ATTRACTION	NATURE	Thiên nhiên	t
3	ATTRACTION	ENTERTAINMENT	Giải trí	t
4	ATTRACTION	OTHER	Điểm tham quan khác	t
5	HOTEL	HOTEL	Khách sạn	t
6	HOTEL	RESORT	Khu nghỉ dưỡng	t
7	HOTEL	OTHER	Lưu trú khác	t
8	RESTAURANT	RESTAURANT	Nhà hàng	t
9	RESTAURANT	CAFE	Quán cà phê	t
10	RESTAURANT	OTHER	Ăn uống khác	t
\.


--
-- Data for Name: places; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.places (id, region_id, category_id, kind, slug, name, description, address, latitude, longitude, time_zone, price_from, price_to, currency_code, price_unit, visit_minutes, hotel_stars, popularity_score, status, created_at, updated_at) FROM stdin;
20000000-0000-4000-8000-000000000001	1	2	ATTRACTION	vuon-may-demo	Vườn Mây Demo	Điểm tham quan hư cấu dùng để minh họa dữ liệu.	\N	21.040000	105.840000	\N	\N	\N	\N	\N	\N	\N	12	PUBLISHED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00
20000000-0000-4000-8000-000000000002	1	9	RESTAURANT	quan-gio-demo	Quán Gió Demo	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	\N	0	PUBLISHED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00
\.


--
-- Data for Name: home_features; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.home_features (id, place_id, template_id, slot, title_override, "position", starts_at, ends_at, is_active) FROM stdin;
b955479b-c53b-44fe-973b-2e35aa20ff06	20000000-0000-4000-8000-000000000001	\N	FEATURED_PLACE	\N	1	2026-11-30 17:00:00+00	\N	t
0d46486f-a00f-4c96-af76-13bc6d24111c	\N	30000000-0000-4000-8000-000000000001	FEATURED_TEMPLATE	\N	1	2026-11-30 17:00:00+00	\N	t
\.


--
-- Data for Name: trips; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trips (id, owner_id, source_template_id, title, start_date, end_date, party_size, travel_style, transport_mode, status, currency_code, budget_amount, version, completed_at, archived_at, deleted_at, created_at, updated_at, notes, party_type, client_request_id, request_hash) FROM stdin;
40000000-0000-4000-8000-000000000001	10000000-0000-4000-8000-000000000001	30000000-0000-4000-8000-000000000001	Chuyến đi cuối tuần Demo	2027-01-16	2027-01-16	2	BALANCED	WALK	PLANNED	VND	500000.0000	0	\N	\N	\N	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	Ghi chú hư cấu.	FRIENDS	\N	\N
\.


--
-- Data for Name: trip_destinations; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_destinations (trip_id, region_id, "position") FROM stdin;
40000000-0000-4000-8000-000000000001	1	1
\.


--
-- Data for Name: trip_days; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_days (id, trip_id, region_id, travel_date, time_zone, title) FROM stdin;
41000000-0000-4000-8000-000000000001	40000000-0000-4000-8000-000000000001	1	2027-01-16	Asia/Ho_Chi_Minh	Khám phá và nghỉ ngơi
\.


--
-- Data for Name: trip_external_places; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_external_places (id, trip_id, provider, external_id, name, address, region, latitude, longitude, attribution, attribution_url, is_saved) FROM stdin;
42000000-0000-4000-8000-000000000001	40000000-0000-4000-8000-000000000001	geoapify	0123456789abcdef	Điểm ngoài hư cấu Demo	\N	\N	\N	\N	\N	\N	t
\.


--
-- Data for Name: itinerary_activities; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.itinerary_activities (id, trip_id, trip_day_id, place_id, ai_request_id, source, title, "position", starts_at, ends_at, travel_minutes, transport_mode, estimated_cost, currency_code, notes, status, created_at, updated_at, external_place_id, duration_minutes) FROM stdin;
aee42908-2555-4595-b6d2-f8ab26091ab2	40000000-0000-4000-8000-000000000001	41000000-0000-4000-8000-000000000001	20000000-0000-4000-8000-000000000001	\N	MANUAL	Dạo Vườn Mây	1	09:00:00	11:00:00	\N	\N	\N	\N	\N	PLANNED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	\N	120
114d5599-f2ef-47c2-bddf-dfa1139ae131	40000000-0000-4000-8000-000000000001	41000000-0000-4000-8000-000000000001	\N	\N	MANUAL	Nghỉ tại điểm Demo	2	13:00:00	14:00:00	\N	\N	\N	\N	\N	PLANNED	2026-12-15 02:35:35.34105+00	2026-12-15 02:35:35.34105+00	42000000-0000-4000-8000-000000000001	60
\.


--
-- Data for Name: password_reset_tokens; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.password_reset_tokens (id, account_id, token_hash, created_at, expires_at, used_at) FROM stdin;
\.


--
-- Data for Name: place_images; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_images (id, place_id, url, alt_text, "position") FROM stdin;
1	20000000-0000-4000-8000-000000000001	https://example.invalid/tripmind/demo-garden.jpg	Ảnh minh họa demo	1
\.


--
-- Data for Name: travel_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.travel_interests (id, code, name, is_active) FROM stdin;
1	CULTURE	Văn hóa	t
2	NATURE	Thiên nhiên	t
3	FOOD	Ẩm thực	t
4	ADVENTURE	Phiêu lưu	t
5	RELAXATION	Nghỉ dưỡng	t
\.


--
-- Data for Name: place_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_interests (place_id, interest_id) FROM stdin;
20000000-0000-4000-8000-000000000001	2
\.


--
-- Data for Name: place_opening_hours; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_opening_hours (place_id, weekday, opens_at, closes_at, closes_next_day) FROM stdin;
20000000-0000-4000-8000-000000000001	6	08:00:00	17:00:00	f
\.


--
-- Data for Name: place_seasons; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.place_seasons (place_id, month, note) FROM stdin;
20000000-0000-4000-8000-000000000001	12	Gợi ý tham quan trong bộ dữ liệu demo.
\.


--
-- Data for Name: template_days; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.template_days (id, template_id, region_id, day_number, time_zone, title) FROM stdin;
31000000-0000-4000-8000-000000000001	30000000-0000-4000-8000-000000000001	1	1	Asia/Ho_Chi_Minh	Ngày khám phá Vườn Mây
\.


--
-- Data for Name: template_activities; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.template_activities (id, template_day_id, place_id, title, "position", starts_at, ends_at, travel_minutes, transport_mode, estimated_cost, currency_code, notes) FROM stdin;
22156810-946a-4830-b8f2-a835547a847a	31000000-0000-4000-8000-000000000001	20000000-0000-4000-8000-000000000001	Tham quan vườn	1	09:00:00	11:00:00	\N	\N	\N	\N	\N
\.


--
-- Data for Name: trip_companions; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_companions (trip_id, "position", name) FROM stdin;
40000000-0000-4000-8000-000000000001	1	Bạn đồng hành Demo
\.


--
-- Data for Name: trip_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_interests (trip_id, interest_id) FROM stdin;
40000000-0000-4000-8000-000000000001	2
\.


--
-- Data for Name: trip_saved_places; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.trip_saved_places (trip_id, place_id, notes, created_at) FROM stdin;
40000000-0000-4000-8000-000000000001	20000000-0000-4000-8000-000000000002	Điểm dừng minh họa.	2026-12-15 02:35:35.34105+00
\.


--
-- Data for Name: user_profiles; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.user_profiles (account_id, display_name, avatar_url, bio, updated_at) FROM stdin;
10000000-0000-4000-8000-000000000001	Khách Demo	\N	Hồ sơ hư cấu để minh họa lịch trình.	2026-12-15 02:35:35.34105+00
\.


--
-- Data for Name: user_interests; Type: TABLE DATA; Schema: tripmind; Owner: -
--

COPY tripmind.user_interests (account_id, interest_id) FROM stdin;
10000000-0000-4000-8000-000000000001	2
\.


--
-- Name: admin_audit_logs_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.admin_audit_logs_id_seq', 1, false);


--
-- Name: place_categories_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.place_categories_id_seq', 10, true);


--
-- Name: place_images_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.place_images_id_seq', 1, true);


--
-- Name: regions_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.regions_id_seq', 2, true);


--
-- Name: travel_interests_id_seq; Type: SEQUENCE SET; Schema: tripmind; Owner: -
--

SELECT pg_catalog.setval('tripmind.travel_interests_id_seq', 5, true);


--
-- PostgreSQL database dump complete
--

\unrestrict BmsFnjuzTSTWTRk92fzRIaSx5HhzDz2HOdMXBONGbGPhBAIik1cGMPb71dgJpYh


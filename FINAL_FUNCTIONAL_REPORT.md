# TripMind — báo cáo hoàn thiện chức năng

Ngày cập nhật: 14/12/2026. Đây là báo cáo phạm vi sprint hiện tại; không chạy migration, ghi dữ liệu Supabase, tạo tài khoản/chuyến đi, hoặc gửi email.

## Kết quả kiểm tra

| Hạng mục | Trạng thái | Bằng chứng và giới hạn |
|---|---|---|
| Frontend | PASS | `npm run typecheck`, 7 weather unit tests, và Expo Web export đều qua sau thay đổi. |
| Backend | PASS có giới hạn | Maven: 50 bài, 23 pass, 27 bài DB integration skip, 0 failure/error. Các test skip chưa chứng minh hành vi với Supabase. |
| Giao diện desktop | PASS một phần | Trang chủ đang chạy được mở trên Brave; hero, navigation, hai slide, attribution, ô tìm kiếm và điều khiển hiển thị. Trang chi tiết chuyến đi mở được. Chưa audit toàn bộ route/mobile. |
| Typography | PASS một phần | Gỡ Playfair Display khỏi bundle, dùng Be Vietnam Pro; ảnh chụp desktop xác nhận headline trang chủ đổi sang sans. Chưa rà mọi màn hình. |
| Điểm đến trang chủ | PASS một phần | Carousel nổi bật đọc dữ liệu danh mục; mũi tên coverflow đã chuyển điểm ở giữa. Ba gợi ý tháng 12 được trải theo chiều rộng. Danh mục quan sát được có 12 điểm nổi bật và 3 gợi ý tháng 12. |
| Tìm kiếm / Geoapify | IN_PROGRESS | Tích hợp hiện có vẫn được dùng. Trong trang chi tiết, Geoapify trả thông báo đạt giới hạn cho gợi ý khách sạn/nhà hàng; chưa có kết quả live đáng tin cậy để xác nhận. |
| Ngân sách AI Planner | PASS về code | Ô nhập tổng ngân sách toàn chuyến bằng VND là tùy chọn, nhập số tùy ý theo giới hạn an toàn; không ép preset. Chưa xác minh payload qua Gemini. |
| AI Planner | BLOCKED cho E2E | Đã sửa lỗi candidate 500 do gọi `pollFirstEntry()` trên `LinkedHashMap`; test backend qua. Chưa gọi Gemini trực tiếp hoặc tạo/lưu chuyến đi với tài khoản test. |
| Ảnh chuyến đi | IMPLEMENTED | Đọc ảnh từ catalog `place_images` nếu có; không gán ảnh ngẫu nhiên cho điểm đến không khớp. Join ảnh và hiển thị live chưa được DB integration-test. |
| Thời tiết | PASS phần unit/UI | Open-Meteo là nguồn thời tiết không cần API key; 7 unit tests qua. Chưa gọi live API trong lượt này. |
| Email | BLOCKED chờ migration | Không gửi email mới. Thông báo email vẫn tắt; V005.3 chưa áp dụng. |
| Database | BLOCKED cho ghi | Không migrate, seed, hay tạo test trip. Quyền runtime và save/reload chưa kiểm thử bằng ghi thực tế. |

GET read-only vừa kiểm tra trên Backend đang chạy: `/api/health`, `/actuator/health`, `/api/v1/destinations/featured`, `/api/v1/destinations/suggested` và `/api/v1/destinations/seasonal?month=12` đều trả HTTP 200; số lượng lần lượt 6 featured, 6 suggested và 3 seasonal. Không gọi thêm Geoapify khi UI đã báo rate limit.

## Thay đổi chính

- Home gallery điều chỉnh kích thước theo số kết quả và chiều rộng; ba gợi ý mùa hiện có không còn dồn một góc màn hình.
- Loại Playfair Display và kiểu nghiêng khỏi font bundle; dùng Be Vietnam Pro nhất quán hơn.
- AI Planner nhận ngân sách tổng chuyến tùy chọn và bỏ giới hạn 12 sở thích ở UI; backend DTO cho tối đa 100 interest IDs.
- Bổ sung đường đọc ảnh hoạt động từ bảng ảnh danh mục hiện có; ảnh không có nguồn được phép thì để fallback.
- Giữ thông báo lỗi nhà cung cấp rõ ràng khi Geoapify giới hạn truy cập.

## Rủi ro và việc còn lại

1. Để demo luồng Gemini và lưu chuyến đi, cần chạy bằng session người dùng thử và database đã có schema/grants tương ứng. Chưa tạo dữ liệu test trong lượt này.
2. Tìm khách sạn/nhà hàng đang bị Geoapify rate limit trong trình duyệt. Có thể demo phần form/error state; không nên trình bày dữ liệu gợi ý như đang hoạt động ổn định.
3. Trang mùa chỉ có 3 mục tháng 12 trong catalog. Không nhân bản dữ liệu để làm đầy giao diện.
4. V005.3 vẫn pending; không bật email tự động cho tới khi migration và quyền được xác minh theo quy trình.
5. Chưa kiểm tra mobile, toàn bộ navigation, map route thực, hay live Open-Meteo/Gemini trong lượt này.

## Database và API ngoài

- Không chạy Flyway, reset, sửa history hoặc ghi Supabase.
- Không đọc hay in giá trị `.env`, API key, mật khẩu, hoặc URL kết nối.
- Các kiểm tra live trước đây xác nhận một số catalog/autocomplete endpoint hoạt động; báo cáo này không xem chúng là xác nhận live cho mọi chức năng hiện tại.
- Geoapify rate-limit được quan sát trong UI. Gemini và Open-Meteo chưa được gọi trực tiếp trong kiểm tra này.
- Email thử nghiệm trước đó đã được máy chủ SMTP chấp nhận theo một lần cho phép riêng; lượt này không gửi thêm.

## Kết luận

**Chưa đủ căn cứ để tuyên bố toàn bộ chức năng cốt lõi đã sẵn sàng end-to-end.** Frontend export và backend unit/security suite đạt; Home đã được nhìn trực tiếp trên desktop. Các blocker chính cho demo đầy đủ là Geoapify quota, chưa kiểm tra live Gemini/save/reload, test DB bị skip và email V005.3 pending. Checklist chi tiết ở `docs/TRIPMIND_UPGRADE_TODO.md` và `DEMO_READINESS_CHECKLIST.md`.

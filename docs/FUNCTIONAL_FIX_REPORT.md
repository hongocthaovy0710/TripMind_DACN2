# Báo cáo sửa chức năng TripMind

## Kết quả trên Supabase sau V011 ngày 17/12/2026

Backend chạy profile `supabase-runtime` bằng `tripmind_user_runtime`. Supabase PostgreSQL 17.12 có 14 migration thành công, mới nhất V011. SMTP và Flyway lúc khởi động đều tắt. Web chạy tại `http://localhost:8081` và API tại cổng `8080`. IP LAN kiểm tra được từ máy phát triển là `192.168.1.12`.

| Chức năng | Kết quả trên dữ liệu thật |
| --- | --- |
| Yêu thích | **PASS.** Thêm ở Khám phá, bỏ ở trang chi tiết, thêm/bỏ bằng sao trong bản xem trước Gemini và lịch trình đã lưu. Trang Yêu thích hiện tên và ảnh, bản ghi tồn tại sau tải lại. Hai lần lưu cùng địa điểm chỉ tạo một dòng. Phiên native API cùng tài khoản đọc được dữ liệu Web. Tài khoản khác không xem hoặc bỏ lưu hộ được. |
| Đã đi và tiến độ | **PASS.** Bật và bỏ dấu trên từng hoạt động, thanh tiến độ `0 → 100 → 0` trong chuyến thử có một hoạt động gắn địa điểm. Hoạt động còn lại giữ trạng thái dự kiến. Thay đổi từ phiên API hiện lại khi cửa sổ Web nhận focus. |
| Chuyến đi và lịch sử | **PASS.** Đường dẫn cũ chuyển tới bộ lọc Đã hoàn thành. Menu đã gộp. Tất cả, Sắp tới, Đang diễn ra, Đã hoàn thành, Lưu trữ hiện trên Web. Đã thử tạo, sửa hoạt động, ngân sách dự kiến, ảnh bìa, bản đồ qua API, lưu trữ và khôi phục. Đã xóa mềm đúng hai chuyến QA do lượt này tạo. |
| Email chuyến đi | **PASS.** Ba công tắc lưu qua runtime và đọc lại qua phiên khác. Tắt SMTP vẫn lưu. Hai yêu cầu đổi hai công tắc khác nhau giữ được cả hai giá trị. Đăng xuất rồi đăng nhập lại trên Web 390 px vẫn thấy lựa chọn đã lưu. QA tạo 0 hàng đợi thư, gửi 0 email. |
| Auth, dữ liệu và bên ngoài | **PASS.** Đăng ký, login Web, login/refresh kiểu native, chỉnh hồ sơ, logout/login, Geoapify tìm địa danh, một lượt Gemini tạo và lưu lịch trình, dự báo thực Open-Meteo. 505 dòng cũ trong 27 bảng so với backup không thiếu và khớp các cột ban đầu. |
| Mobile thực | **Chưa kiểm thử.** Web 390 px và hợp đồng phiên native API đạt. Android và iOS export thành công. Chưa có kết quả thao tác trên điện thoại thật. |
| Chi tiêu thực tế, hành lý, đánh giá | **Thiếu triển khai User.** Các bảng nền có trong V011, nhưng chưa có màn hình và API ghi, và runtime hiện thiếu quyền ghi các bảng tương ứng. Ngân sách dự kiến đã hoạt động. |

- Thêm API `PATCH /api/v1/me/notification-preferences` để ghi đúng trường gửi lên trong một câu lệnh. `PUT` toàn bộ lựa chọn vẫn hoạt động với client cũ.
- Chuyến đi, tiến độ và cài đặt tải lại khi quay lại màn hình hoặc ứng dụng trở về foreground. Yêu thích tiếp tục dùng dữ liệu theo tài khoản và đọc lại khi quay về ứng dụng.
- Catalog Supabase hiện thiếu một số tọa độ. Trang chi tiết ưu tiên tọa độ Supabase và dùng mốc đã đối chiếu trước cho sáu địa điểm có nguồn, gồm bến thuyền Tràng An. Các điểm khác thiếu tọa độ hiển thị trạng thái thiếu dữ liệu. [Hồ sơ đối chiếu tọa độ](database/phase08.1-coordinate-audit.md)
- Căn chỉnh Expo, Expo Router và Worklets với SDK 58. Không cần migration mới cho các thay đổi trong lượt này.

Kết quả cụ thể, phạm vi kiểm thử và bằng chứng quản trị ở [báo cáo test](TEST_REPORT.md) và [database audit](DATABASE_AUDIT.md). Phần dưới lưu lịch sử lần kiểm tra trước khi triển khai.

## Ghi nhận trước triển khai

Ngày kiểm tra 15/12/2026. Phạm vi gồm ứng dụng User Expo Web/React Native, Spring Boot và schema `tripmind`.

## Hiện trạng Supabase và nguyên nhân

Kiểm tra catalog và `tripmind.flyway_schema_history` trong giao dịch chỉ đọc. Supabase dùng PostgreSQL 17.12. Mốc thực tế mới nhất là **005.2**. Các migration từ **005.3 đến 010** chưa được áp dụng. Runtime User dùng group `tripmind_user_api`. Truy vấn gộp ghi nhận 9 tài khoản, 9 chuyến chưa xóa, 0 chuyến xác nhận hoàn thành và 4 hoạt động liên kết địa điểm đã có trạng thái `DONE`. Dữ liệu kiểm thử được tạo riêng trên PostgreSQL local.

| Luồng | Nguyên nhân | Cách sửa |
| --- | --- | --- |
| Yêu thích | Trang và nút là placeholder. Bản xem trước AI chỉ công khai ID ứng viên tạm. Bảng `favorite_places` trong V010 chưa có trên Supabase. | Dùng ID địa điểm TripMind hoặc Geoapify, thêm API theo JWT, tái sử dụng bảng V010 và bổ sung khóa mục tiêu/RLS trong V011. |
| Đã ghé thăm | UI lưu lại toàn bộ DTO hoạt động để đổi trạng thái. Lịch trình AI chưa lưu chỉ có nút thông báo. | Thêm API riêng đặt trạng thái ghé theo activity ID. Tận dụng `DONE` có sẵn và lưu thời điểm trong V011. |
| Lịch sử du lịch | Đường dẫn riêng mở placeholder. | Chuyển hướng sang `/trips?filter=COMPLETED`. Danh sách có thống kê theo tài khoản và tiến độ theo chuyến. |
| Email | Endpoint đang đúng, tài khoản lấy từ JWT, CORS cho phép PUT. GET trước đây trả giá trị mặc định khi tắt worker. PUT trả 503 khi cùng cờ bị tắt. Bảng `notification_preferences` còn pending. | Tách lưu tùy chọn khỏi cờ gửi và khả năng kết nối SMTP. Khi thiếu schema, UI hiển thị lỗi cập nhật cơ sở dữ liệu. PUT chỉ báo thành công sau khi ghi được. |

## Tệp và hợp đồng

- **Frontend**. `Favorites.tsx`, `FavoritesPage.tsx` và các điểm gắn nút trong Home, Explore, chi tiết địa điểm, mẫu, gợi ý, TripDetail và PlannerPage. `VisitProgress.tsx` dùng chung, `MyTrips.tsx` hiển thị bộ lọc và thống kê, `ModulePages.tsx` xử lý lưu và hoàn nguyên công tắc email.
- **Backend**. `FavoriteController`, `FavoriteService`, `TripController`, `TripService`, `TripDataRepository`, `AiPlannerController`, `AiPlannerService`, `PlannerCandidateCollector`, các DTO và `EmailOutboxService`.
- `GET /api/v1/me/favorites` và `PUT /api/v1/me/favorites/{tripmind|geoapify}/{id}` với `{"favorite":true|false}`. Mục tiêu lấy từ bảng công khai hoặc PlaceProvider đã xác minh. Thêm lặp dùng khoá duy nhất. RLS lấy phạm vi tài khoản từ giá trị do backend đặt trong giao dịch.
- `PUT /api/v1/trips/{id}/days/{dayId}/activities/{activityId}/visit` với `{"visited":true|false}`. Chỉ chủ chuyến đi được ghi. Hoạt động liên kết địa điểm đang lên lịch hoặc đã ghé được tính vào tiến độ. Các lượt `DONE` cũ giữ nguyên trạng thái với thời điểm để trống khi chưa có dữ liệu.
- `POST /api/v1/ai-planner/proposals/{id}/save` nhận `visitedCandidateIds` tùy chọn, được đối chiếu với bản xem trước của tài khoản. Yêu thích hoạt động độc lập với chuyến đi. Dấu tích bản xem trước chỉ nằm trong bộ nhớ cho đến khi giao dịch lưu thành công.
- `GET /api/v1/trips/statistics` và trường `visited`, `visitable`, `countries` trong danh sách. Chuyến quá ngày chỉ hoàn thành khi được xác nhận. Số quốc gia dựa trên điểm đã ghé có mã quốc gia xác định. Chuyến hoàn thành có thể xem lại lịch trình, ghi chú và tạo chuyến mới từ mẫu gốc khi có mẫu. Tổng chi tiêu thực tế chưa có luồng nhập trong phần User này.
- `GET/PUT /api/v1/me/notification-preferences` tiếp tục dùng hợp đồng hiện có. Bản ghi mới mặc định tắt các email chăm sóc. Worker dùng bảng outbox/delivery attempts, kiểm tra lại opt-in lúc giao và giữ khóa chống gửi lại. Nhắc 24 giờ tính từ 09:00 ngày đi theo múi giờ ngày đầu. Lời cảm ơn và lời mời đánh giá tính từ thời điểm xác nhận hoàn thành.

## Migration cần duyệt

| Mốc | SQL nguồn và ảnh hưởng |
| --- | --- |
| `005.3` | [V005.3__email_notifications.sql](../backend/src/main/resources/db/migration/V005.3__email_notifications.sql) thêm tùy chọn, outbox và dữ liệu xác minh. Cờ xác minh trên tài khoản hiện hữu mặc định false. Có thể xem xét triển khai riêng mốc này để lưu tùy chọn với `EMAIL_NOTIFICATIONS_ENABLED=false`. |
| `006–009` | [V006](../backend/src/main/resources/db/migration/V006__ai_plan_storage.sql) lưu AI, [V007](../backend/src/main/resources/db/migration/V007__external_listings_and_saved_places.sql) địa điểm ngoài, [V008](../backend/src/main/resources/db/migration/V008__packing_checklists.sql) checklist và [V009](../backend/src/main/resources/db/migration/V009__trip_budget_and_expenses.sql) ngân sách. Đây là các mốc pending trong chuỗi Flyway trước V010. |
| `010` | [V010__reviews_favorites_and_visits.sql](../backend/src/main/resources/db/migration/V010__reviews_favorites_and_visits.sql) tạo bảng yêu thích và lịch sử địa điểm cùng các bảng/view đánh giá. |
| `011` | [V011__account_favorite_targets_and_activity_visits.sql](../backend/src/main/resources/db/migration/V011__account_favorite_targets_and_activity_visits.sql) giữ cặp tài khoản/địa điểm cũ và mở rộng khóa mục tiêu để hỗ trợ Geoapify. Thêm RLS, quyền runtime cần thiết, mã quốc gia cho địa điểm ngoài và thời điểm ghé. PostgreSQL thay ràng buộc khóa chính hiện có bằng khóa mới, vì vậy cần cửa sổ bảo trì nếu bảng đã có nhiều dòng. |

Trước triển khai, tạo điểm khôi phục Supabase và xác nhận có thể khôi phục sang project riêng. Đối chiếu Flyway `info`, owner và database đích bằng mode chỉ đọc. Sau khi chủ sở hữu phê duyệt, dùng login sở hữu migration và target rõ ràng `005.3` hoặc `011` theo từng đợt. Giữ cơ chế phát email tắt trong đợt xác minh thao tác lưu, quyền và dữ liệu. Sau đó chạy smoke test bằng tài khoản thử và mới xem xét bật worker với SMTP đã xác nhận. [Quy trình migration của dự án](database/migration-strategy.md)

Nếu triển khai thất bại trước commit, ghi lại lỗi Flyway và kiểm tra giao dịch đã rollback. Nếu bản phát hành đã commit, ưu tiên quay lại bản ứng dụng trước và dùng migration tiến để sửa dữ liệu/cấu trúc. Khi phải dùng bản backup, diễn tập khôi phục sang project riêng rồi mới quyết định chuyển đích. Bản ZIP nộp đồ án chỉ chứa dữ liệu demo nên không dùng làm backup Production.

## Thiết lập và kiểm thử

Expo Web dùng API base URL được phép trong CORS. Điện thoại thật dùng IP LAN của backend. Các tính năng yêu thích nội bộ, tiến độ, thống kê và lưu tùy chọn không cần thêm key. AI và địa điểm ngoài dùng cấu hình Gemini/Geoapify của môi trường. Tính năng phát thư cần SMTP và `EMAIL_NOTIFICATIONS_ENABLED=true` sau khi chính sách và cấu hình thư được duyệt.

| Lớp | Kết quả |
| --- | --- |
| PostgreSQL local | Đã chạy Flyway từ cơ sở dữ liệu trống, qua mốc cũ rồi đến V011, qua kiểm tra checksum và quyền runtime. Lượt ghé cũ vẫn có trạng thái ban đầu. |
| Backend | 41 kiểm thử Maven đạt, gồm 12 kiểm thử tích hợp chuyến đi trên PostgreSQL local. Luồng AI giả lập xác nhận yêu thích trước trip ID, lưu dấu tích, mở lại/đảo dấu, thống kê và quyền tài khoản. |
| HTTP Web và native | Qua test trên backend local đang chạy. Phiên Web đăng nhập và refresh bằng cookie, kiểm tra CORS. Phiên native dùng bearer và thay token làm mới. Hai phiên đọc lại yêu thích, tiến độ và tùy chọn email của cùng tài khoản. Logout/login và bộ lọc đã hoàn thành đã kiểm tra qua API. |
| Bản dựng | `npm.cmd run typecheck` và `expo export --platform all` đạt với mã nguồn cuối, tạo bundle Web, Android và iOS. |
| Thao tác UI | Dịch vụ điều khiển trình duyệt không mở được tab kiểm thử riêng. Auto-review từ chối dùng cửa sổ có nội dung riêng ngoài TripMind. Thao tác bằng chuột/chạm, đường dẫn cũ trong trình duyệt và Expo Go trên máy thật cần kiểm tra bổ sung. |
| Email outbox | SMTP giả lập xác nhận lịch gửi, hủy khi tắt nhận, không thêm job trùng, retry sau lỗi SMTP và đánh dấu sent sau thành công. Cần môi trường đã duyệt để gửi thư thực tế. |

Kết quả cụ thể và các bước cần xác nhận được theo dõi trong [FUNCTIONAL_FIX_TODO.md](FUNCTIONAL_FIX_TODO.md).

## Kiểm thử trên máy phát triển ngày 17/12/2026

Supabase `TripMind-DEV` vẫn ở V005.2. Truy vấn chỉ đọc xác nhận chưa có bảng `tripmind.favorite_places`. Tài khoản `postgres` hiện được cấu hình không thể `SET ROLE tripmind_migrator`. Chuỗi migration đến V011 đã được kiểm tra với tài khoản runtime trên PostgreSQL 17.12 riêng. Chức năng Yêu thích trên Supabase còn phụ thuộc vào việc áp dụng chuỗi migration bằng tài khoản sở hữu schema.

Kết quả cuối gồm 18 nhóm thao tác trên Chrome, thêm các trang công khai và lượt thử dịch vụ thật, 58 kiểm thử backend đạt, 7 kiểm thử thời tiết đạt, TypeScript và bản dựng Web đạt. Sau khi tắt backend thử, backend dùng profile `supabase-runtime` trả health `UP`, API danh mục và trang Web local đều trả HTTP 200.

| Khu vực | Thao tác đã kiểm tra |
| --- | --- |
| Trang chủ và Khám phá | Đổi ảnh, tạm dừng tự động, điều hướng, lọc danh mục, đổi thứ tự, tìm kiếm, mở chi tiết. |
| Tài khoản và hồ sơ | Kiểm tra giá trị trống và mật khẩu xác nhận sai, đăng ký, đăng nhập sai và đúng, ẩn/hiện mật khẩu, lưu tên và giới thiệu, xem phiên, đăng xuất rồi đăng nhập lại, yêu cầu đặt lại mật khẩu với SMTP tắt. |
| Yêu thích | Khách được đưa đến đăng nhập kèm đường dẫn quay lại. Tài khoản thử có thể lưu, mở danh sách, tải lại, tìm và bỏ lưu. Lỗi tải danh sách có thể thử lại trước khi ghi. |
| Chuyến đi | Kiểm tra trường điểm đến bắt buộc, tạo chuyến, thêm hoạt động, đánh dấu và bỏ đánh dấu đã ghé, chỉnh thông tin ngày, mở lịch sử và chuyển đến bộ lọc đã hoàn thành. |
| Cài đặt email | Bật tùy chọn nhắc chuyến, tải lại để kiểm tra giá trị đã lưu rồi tắt tùy chọn. |
| Trang công khai và thời tiết | Mở lịch trình mẫu và đi tới form dùng mẫu, xem khách sạn và nhà hàng trả kết quả từ Geoapify, mở trang AI và các trang thông tin, tải và làm mới dự báo thật từ Open-Meteo. |
| Geoapify và Gemini qua API | Tái hiện địa điểm ngoài mở được chi tiết nhưng lưu Yêu thích trả `404` do ID trả về khác ID yêu cầu. Sau bản sửa, lưu hai lần chỉ tạo một mục, đọc lại và bỏ lưu thành công. Tìm ứng viên, tạo và lưu một lịch trình thử qua Gemini thành công. |

Máy phát triển có IP LAN mới. Expo Web được cấu hình gọi API qua `localhost`, có thể đặt URL riêng cho Web bằng `EXPO_PUBLIC_WEB_API_URL`. Giao diện lịch trình đóng mẫu chỉnh sửa khi đổi ngày bằng nút trước, sau hoặc chọn ngày trực tiếp. Các thao tác ghi thử dùng tài khoản và database riêng. Cần kiểm tra thêm giao thư SMTP thật và Expo Go trên thiết bị thực.

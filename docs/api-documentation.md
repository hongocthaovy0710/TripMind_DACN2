# Tài liệu API

Tài liệu này mô tả các endpoint, request/response, xác thực và quy ước lỗi của backend.

## Kiểm tra trạng thái

Base URL phát triển là `http://localhost:8080`.

| Endpoint | Kết quả |
| --- | --- |
| `GET /actuator/health` | Health tổng hợp Spring Boot và PostgreSQL. HTTP `200` với `{"status":"UP"}` khi hệ thống sẵn sàng. HTTP `503` với `{"status":"DOWN"}` nếu health check thất bại khi ứng dụng đang chạy. |
| `GET /api/health` | Liveness của ứng dụng giữ từ bộ khung ban đầu. HTTP `200` với `{"status":"UP"}` xác nhận HTTP API đang phản hồi. |

Hai endpoint công khai. Actuator chỉ công bố trạng thái tổng hợp. Expo Web được phép gọi từ những origin đã cấu hình trong `CORS_ALLOWED_ORIGINS`. Khi dùng điện thoại hoặc Android Emulator, đặt địa chỉ API trong `frontend-user/.env.local` theo [README](../README.md).

## Trạng thái hợp đồng

Backend User đã triển khai Authentication và hồ sơ. Các module nghiệp vụ còn lại là bản dự thảo. Tiền tố User là `/api/v1` trên cổng 8080. Admin Backend phụ trách `/api/v1/admin` trên cổng 8082. [Thiết kế dữ liệu](database-design.md) · [Admin Data Contract](database/admin-data-contract.md)

## Quy ước chung

- REST dùng JSON với field camelCase, UUID dạng chuỗi, ID BIGINT cũng serialize dạng chuỗi để an toàn trên JavaScript. Ngày `YYYY-MM-DD`, giờ địa phương `HH:mm:ss`, thời điểm UTC ISO 8601, timezone IANA. Số tiền truyền dạng chuỗi thập phân, kèm mã currency khi cần xác định đơn vị. Độ dài và enum lấy theo [Data Dictionary](database/data-dictionary.md).
- Danh sách có `page` từ 0, `size` mặc định 20 và tối đa 100, `sort=field,asc|desc` có thể lặp cho trường trong allowlist. Sắp xếp thêm khóa duy nhất để ổn định. Phản hồi `PageDto<T> { items, page, size, totalElements, totalPages }`. Bộ lọc không hợp lệ trả 400. Danh mục dùng `q`, `countryCode`, `regionId`, `categoryId`, `kind` theo tài nguyên. Địa điểm mặc định xếp hạng phổ biến, mẫu mặc định mới nhất, review công khai theo mới nhất. Các sort mở thêm `name`, `rating`, `popularity` theo danh mục tương ứng. Giá trị lọc không áp dụng cho tài nguyên trả 400.
- Đọc và sửa trả 200 kèm DTO khi có dữ liệu. Tạo tài nguyên trả 201 và `Location`. Đưa tác vụ AI vào hàng đợi trả 202 và `Location`. Xóa, rút hay hủy thành công có thể trả 204 theo bảng bên dưới. POST tài nguyên ghi đè theo mã khóa idempotency chỉ dùng khi endpoint nêu rõ. PATCH nhận field được phép, bỏ qua field vắng, `null` xóa giá trị nếu field nullable.
- Các thao tác sửa đầu chuyến, đổi trạng thái, lưu trữ, xóa mềm, đổi điểm đến, ngày, hoạt động, sắp xếp và áp dụng AI dùng `If-Match: "12"` dựa trên `ETag` của chuyến. Header thiếu trả 428, lệch version trả 412. Service cập nhật `version` trong giao dịch và trả ETag mới khi tài nguyên còn khả dụng. Khi tạo job, Service chụp phiên bản và snapshot của chuyến trong cùng giao dịch. Áp dụng AI trả 409 nếu phiên bản tại lúc tạo job đã lỗi thời, kể cả khi If-Match hiện khớp.
- Public cho phép truy cập ẩn danh, chỉ hiện dữ liệu công bố và liên kết còn hạn. Tuyến nghiệp vụ User cần `Authorization: Bearer <JWT>`, audience `tripmind-user` và role `USER`. Admin dùng JWT với audience `tripmind-admin`, role `ADMIN` và quyền endpoint. API bảo vệ tài nguyên lồng nhau bằng cả parent ID, resource ID và quyền hiện tại. API không trả digest, password hash, thông tin riêng tư của tác giả hoặc dữ liệu chi tiết của nhà cung cấp AI.
- Lỗi trả `application/problem+json`. Phần mở rộng gồm `code`, `requestId`, `fieldErrors[] { field, code, message }`. Ví dụ dưới đây bỏ `fieldErrors` khi lỗi áp dụng cho toàn lịch.

```json
{
  "type": "urn:tripmind:problem:schedule-overlap",
  "title": "Hoạt động trùng giờ",
  "status": 409,
  "detail": "Khung giờ trùng với một hoạt động cùng ngày.",
  "code": "SCHEDULE_OVERLAP",
  "requestId": "38178f75-ceba-4069-841c-afd216796164"
}
```

| HTTP | Trường hợp |
| --- | --- |
| 400 | JSON, filter, enum hoặc định dạng sai |
| 401 | Thiếu token hoặc phiên không còn hiệu lực |
| 403 | Role hoặc quyền chức năng không phù hợp |
| 404 | Tài nguyên không tồn tại, chưa công bố, đã xóa mềm hoặc ngoài phạm vi sở hữu |
| 409 | Trạng thái nghiệp vụ xung đột, đã có tác vụ AI, thời gian bị trùng hoặc khóa đã tái dùng với payload khác |
| 410 | Kết quả AI đã hết hạn hoặc đã dọn, nếu job còn tồn tại và caller có quyền |
| 412 / 428 | Version sai hoặc thiếu điều kiện ghi |
| 422 | Dữ liệu đúng kiểu nhưng không hợp lệ, ví dụ ngày ngoài chuyến hay điểm ghé không thuộc khu vực đã chọn |
| 429 | Gửi quá giới hạn, có `Retry-After` khi phù hợp |
| 503 | Nguồn tích hợp hoặc backend tạm thời chưa sẵn sàng |

## Public API · User Backend

**Phạm vi đã triển khai đến Phase 06.** Endpoint dùng tiền tố `/api/v1`.

| Endpoint | Phản hồi |
| --- | --- |
| `GET /home?regionId=&month=` | `editorialCatalogAvailable, month, features, featuredPlaces, seasonalPlaces, suggestedPlaces, curatedTemplates, popularTemplates, topRatedTemplates`. Tháng mặc định theo vùng đang hoạt động hoặc giờ Việt Nam. Các danh sách xếp hạng rỗng ở V005. |
| `GET /places`, `GET /places/{idOrSlug}` | Trang kết quả hoặc `{id, slug, name, description, regionId, region, category, imageUrl, imageAlt, seasonalNote}`. Danh sách hỗ trợ `q, regionId, categoryId, kind, month, page, size, sort`. Từ khóa tối đa 120 ký tự, có dấu hoặc không dấu. `sort` nhận `name` (mặc định), `relevance` hoặc `featured`. |
| `GET /places/filters?kind=ATTRACTION` | `{categories[], regions[]}` với `{id, code, name}` có điểm đến công khai. |
| `GET /places/{idOrSlug}/guide` | `{place, location, images, openingHours, seasons, relatedPlaces, templates}` từ danh mục công khai. |
| `GET /places/external/search?q=&area=&category=` | Tối đa 12 địa điểm Geoapify ở Việt Nam. Với riêng từ khóa dùng geocoding. Khi chọn khu vực hoặc danh mục, dùng Places quanh khu vực tương ứng. |
| `GET /places/autocomplete?q=` | Tối đa 5 gợi ý Geoapify ở Việt Nam. |
| `GET /places/external/details?provider=geoapify&externalId=` | Chi tiết theo mã nhà cung cấp, gồm vị trí, địa chỉ và giờ mở cửa, website, điện thoại khi có. |
| `GET /destinations/seasonal?month=` | Tối đa 6 điểm tham quan công khai kèm `seasonalNote`. Tháng ngoài 1–12 trả 400. Có thể lọc thêm `regionId`. |
| `GET /destinations/featured`, `GET /destinations/suggested` | Tối đa 6 điểm tham quan công khai cho từng mục. Cả hai hỗ trợ `regionId`; danh sách nổi bật dùng lịch hiển thị do Admin quản lý. |
| `GET /itinerary-templates`, `GET /itinerary-templates/{idOrSlug}` | Trang danh sách lọc `q, regionId` hoặc chi tiết `{template, days[]}`. Tóm tắt có `dayCount, region, coverUrl, publishedAt`, chi tiết có hoạt động theo thứ tự. |
| `GET /itinerary-templates/curated` | Tối đa 8 lịch trình công khai, theo vị trí biên tập hoặc ngày công bố khi chưa có mục biên tập. Có thể lọc `regionId`. |
| `GET /travel-interests` | Trang sở thích đang hoạt động với `id` dạng chuỗi, `code` và `name`. |
| `GET /recommendations/personalized` | JWT User bắt buộc. Trả `{personalized, places[]}` theo sở thích của JWT subject hoặc gợi ý chung. Phản hồi cá nhân dùng `Cache-Control: no-store`. |

Phân trang trả `{items, page, size, totalElements, totalPages}`, trang bắt đầu từ 0 và tối đa 30 mục mỗi trang. Trên V004, `/home` vẫn trả danh mục nền và báo `editorialCatalogAvailable=false`; các API phụ thuộc V005 trả 503 với mã `CATALOG_PENDING`. Các bảng dưới mô tả phạm vi đầy đủ của hợp đồng.

Geoapify dùng cấu hình backend trong `backend/.env.example`. Phản hồi dữ liệu ngoài có `provider` và `externalId`; dữ liệu hiển thị kèm ghi nguồn Geoapify và OpenStreetMap. Backend áp dụng tối đa 2 yêu cầu/giây, 2 yêu cầu đồng thời và 300 yêu cầu/ngày UTC trên mỗi tiến trình. Bộ đếm trong bộ nhớ khởi tạo lại khi khởi động lại tiến trình. Lỗi hạn mức trả 429, timeout trả 504 và lỗi nhà cung cấp trả 503. Tìm kiếm TripMind tiếp tục dùng dữ liệu nội bộ khi Geoapify gặp lỗi.

| Method và đường dẫn | Request hoặc bộ lọc | Response |
| --- | --- | --- |
| `GET /home` | `regionId?`, `month?` mặc định theo múi giờ khu vực, mặc định `Asia/Ho_Chi_Minh` khi chưa chọn vùng | `HomeDto { features, seasonalPlaces, popularTemplates, topRatedTemplates }` |
| `GET /countries`, `GET /regions` | `countryCode?`, `parentRegionId?`, `kind?` cho vùng | Page `CountryDto { code, name }` hoặc `RegionDto { id, countryCode, parentRegionId, kind, code, name, timeZone, mapKey }` |
| `GET /travel-interests`, `GET /place-categories`, `GET /packing-categories`, `GET /expense-categories` | `kind?` cho place categories | Page `CategoryDto { id, code, name, kind? }` |
| `GET /places`, `GET /places/{placeId}` | Danh sách lọc `q, regionId, categoryId, kind, month`. `kind=HOTEL` hoặc `RESTAURANT` cho danh sách dịch vụ | Page `PlaceSummaryDto` hoặc `PlaceDetailDto` |
| `GET /itinerary-templates`, `GET /itinerary-templates/{templateId}` | `regionId?, q?` cho danh sách | Page `TemplateSummaryDto` hoặc `TemplateDetailDto` |
| `GET /packing-templates`, `GET /packing-templates/{templateId}` | Phân trang danh sách | Page `PackingTemplateSummaryDto` hoặc `PackingTemplateDto { id, title, description, items[] }` |
| `GET /places/{placeId}/reviews`, `GET /itinerary-templates/{templateId}/reviews` | Phân trang | Page `PublicReviewDto { id, rating, body, createdAt, updatedAt }` |
| `GET /weather/forecast` | Đúng một trong `placeId`, `regionId` và `fromDate, toDate` bắt buộc. Với vùng, backend tra tâm địa lý theo nguồn bản đồ được duyệt. | `WeatherForecastDto { timeZone, source, fetchedAt, days[] { date, tempMinC, tempMaxC, condition, precipitationProbability } }`. Ngày ngoài khoảng nguồn hỗ trợ trả 422. |

`PlaceSummaryDto { id, slug, name, kind, regionId, categoryId, coverUrl, popularityScore, ratingAverage, reviewCount }`. Detail thêm `description, address, latitude, longitude, timeZone, visitMinutes?, images[], openingHours[], recommendedMonths[], interestIds[], priceInfo?, hotelStars?, bookingLinks[]`. `priceInfo { from, to?, currencyCode, unit }`. `bookingLinks[] { providerCode, bookingUrl, externalRating? }` chỉ hiện các URL hợp lệ và thuộc nguồn đã duyệt.

`TemplateSummaryDto { id, slug, title, description, primaryRegionId, coverUrl, publishedAt, ratingAverage, reviewCount }`. Detail thêm `days[] { id, dayNumber, regionId, timeZone, title, activities[] }`. Hoạt động mẫu dùng các field lịch trình chung và không có trạng thái hoàn thành. `features[] { id, slot, position, title, targetType, targetId }`.

## Authentication · User Backend

| Method và đường dẫn | Quyền | Request → Response |
| --- | --- | --- |
| `POST /auth/register` | Public, giới hạn tốc độ | `{ email, password, displayName }` → 201 `ProfileDto`, role mặc định USER. |
| `POST /auth/login` | Public, giới hạn tốc độ | `{ email, password }` → `TokenPairDto { accessToken, refreshToken?, tokenType, accessExpiresIn }` cho tài khoản USER/ACTIVE. |
| `POST /auth/refresh` | Refresh token hợp lệ | Mobile gửi `{ refreshToken }`, Web dùng cookie. Cấp access token mới và xoay vòng refresh token trong cùng phiên. Dùng lại refresh token đã xoay vòng có chữ ký hợp lệ sẽ thu hồi phiên. |
| `POST /auth/logout` | Refresh token hoặc access token còn hiệu lực | Thu hồi phiên và trả 204. Khi gửi cả hai, token phải cùng phiên. |
| `POST /auth/forgot-password` | Public, giới hạn tốc độ | `{ email }` → 202 trung tính. Khi SMTP được cấu hình, email chứa liên kết có mã một lần trong fragment URL. |
| `POST /auth/reset-password` | Reset token một lần | `{ token, newPassword }` → 204, thu hồi các phiên cũ. |
| `POST /auth/change-password` | User | `{ currentPassword, newPassword }` → 204, thu hồi các phiên cũ. |
| `GET /me`, `PATCH /me` | User | `{ displayName?, avatarUrl?, bio? }` → `ProfileDto { id, email, displayName, avatarUrl, bio, role, status, interestIds }`. |
| `PUT /me/interests` | User | `{ interestIds[] }` → `ProfileDto` với danh sách sở thích đã cập nhật. |
| `GET /me/sessions`, `DELETE /me/sessions/{sessionId}` | Chủ phiên | Danh sách `{ id, createdAt, expiresAt, current }` hoặc 204 sau thu hồi. |

Web gửi `X-TripMind-Client: web` và `withCredentials` cho luồng cookie. Cookie refresh là HttpOnly với đường dẫn `/api/v1/auth`. Backend chỉ sử dụng cookie khi header và `Origin` khớp CORS allowlist. Mobile nhận refresh token trong JSON và lưu bằng Expo SecureStore. Access token giữ trong bộ nhớ. Mỗi request bảo vệ xác minh trạng thái tài khoản và phiên, vì vậy thu hồi có hiệu lực ở lần xác thực tiếp theo.

JWT User dùng HS256, issuer `tripmind-user-api`, audience `tripmind-user`, role `USER` và `sid`. Backend Admin có issuer, audience và signing key riêng.

## Authenticated User API

Quyền mặc định là chủ chuyến. Khi EXTENSION được bật, VIEWER đã chấp nhận chỉ xem tóm tắt chuyến, điểm đến, ngày, hoạt động, điểm đã lưu và checklist. Projection chia sẻ bỏ ngân sách và các trường `notes` riêng của chuyến. EDITOR có thể sửa lịch, checklist và điểm đã lưu trong tập trường dùng chung. Quản lý thành viên, tài chính, booking, ghi chú riêng, xóa chuyến, đổi trạng thái và áp dụng AI chỉ dành cho chủ. Dữ liệu lịch sử cá nhân và yêu thích luôn theo tài khoản hiện tại.

### Chuyến đi, lịch và AI

| Method và đường dẫn | Request → Response |
| --- | --- |
| `GET /trips`, `GET /trips/{tripId}` | Lọc `status?, archived?, membership` nhận `owned` hoặc `shared`, mặc định `owned` và chưa lưu trữ → Page `TripSummaryDto` hoặc `TripDetailDto`. |
| `POST /trips` | `CreateTripRequest { title, startDate, endDate, partySize, regionIds[], interestIds?, travelStyle?, transportMode?, budgetAmount?, currencyCode?, sourceTemplateId? }` → 201 `TripDetailDto`. Khi sao chép mẫu, ngày đầu lấy từ `startDate`, đồng bộ khu vực của mẫu và kiểm tra số ngày trước khi lưu. |
| `PATCH /trips/{tripId}` | `UpdateTripRequest` cho tên, ngày, số người, sở thích, style, transport, budget/currency → `TripDetailDto`. Trả 409 nếu ngày bị loại còn hoạt động. |
| `PATCH /trips/{tripId}/status`, `PUT /trips/{tripId}/archive`, `DELETE /trips/{tripId}` | `{ status }`, `{ archived }` hoặc xóa mềm → `TripDetailDto` hoặc 204. |
| `PUT /trips/{tripId}/destinations` | `{ regionIds[] }` theo thứ tự → `TripDetailDto`. Đổi ngày tham chiếu trước khi xóa điểm đến còn dùng. |
| `GET, POST /trips/{tripId}/days`, `PATCH, DELETE /trips/{tripId}/days/{dayId}` | `TripDayRequest { regionId, travelDate, timeZone?, title? }` → danh sách, `TripDayDto` hoặc 204. Xóa ngày xóa hoạt động trong ngày. |
| `GET, POST /trips/{tripId}/days/{dayId}/activities`, `PATCH, DELETE /trips/{tripId}/days/{dayId}/activities/{activityId}` | `ActivityRequest { title, placeId?, startsAt?, endsAt?, travelMinutes?, transportMode?, estimatedCost?, currencyCode?, notes?, status? }` → danh sách, DTO có `id, source, position` và cảnh báo lịch, hoặc 204. |
| `PUT /trips/{tripId}/days/{dayId}/activity-order` | `{ activityIds[] }` là hoán vị đầy đủ → danh sách hoạt động đã sắp xếp. |
| `PUT /trips/{tripId}/days/{dayId}/activities/{activityId}/day` | `{ dayId }` chuyển hoạt động sang ngày khác trong cùng chuyến, giữ nguyên giờ và ghi chú. |
| `POST /trips/{tripId}/ai-plan-requests` | `AiPlanRequest { clientRequestId, desiredPlaceIds?, travelStyle?, transportMode?, constraints? { dailyStartTime?, dailyEndTime?, maxVisitMinutes? } }` → 202 `AiPlanJobDto`. Dùng thông tin của chuyến làm đầu vào chính. Lặp cùng khóa và payload trả job cũ. |
| `GET /trips/{tripId}/ai-plan-requests/{jobId}` | `AiPlanJobDto { id, status, baseVersion, createdAt, finishedAt, appliedAt, errorCode?, resultExpiresAt?, proposal? }`. Proposal đã lọc gồm `schemaVersion, days[], warnings[]` và có thể kèm `suggestedPlaceIds[]` từ danh mục đã công bố. |
| `DELETE /trips/{tripId}/ai-plan-requests/{jobId}` | Hủy job `QUEUED`/`RUNNING`, 204. Worker bỏ kết quả nếu mất lease hoặc job đã hủy. |
| `POST /trips/{tripId}/ai-plan-requests/{jobId}/apply` | `{ mode: "REPLACE", confirmReplace: true }` → `TripDetailDto`. Retry với job đã áp dụng trả 409 và thông tin trạng thái job cho chủ. |
| `GET, POST /trips/{tripId}/members`, `PATCH, DELETE /trips/{tripId}/members/{accountId}` · EXTENSION | `{ accountId, accessRole }` khi mời, `{ accessRole }` khi sửa quyền → `TripMemberDto { accountId, accessRole, status }` hoặc 204. Mời bằng ID được User chia sẻ. |

Phase 07 dùng các API `/trips` với JWT của chủ chuyến. Danh sách nhận `q, filter, sort, page, size`. Tạo chuyến nhận thêm `clientRequestId` để thử lại an toàn, cùng `partyType, companions[], notes, places[]` tùy chọn. Khi sửa dùng `version` vừa đọc từ chi tiết. Xóa chuyến là xóa mềm. Đổi ngày giữ hoạt động theo thứ tự ngày. Nếu lịch mới loại một ngày hoặc khu vực còn hoạt động, API trả 409 để chủ chuyến chuyển hoạt động hoặc đổi khu vực trước. Giờ trùng trả cờ `overlaps` trên hoạt động.

`GET/POST /trips/{id}/companions` và `DELETE /trips/{id}/companions/{position}` chỉ quản lý tên người đồng hành. `POST /trips/{id}/saved-places` nhận `{ place: { placeId | externalId }, dayId? }`. Bỏ `dayId` để lưu địa điểm dự kiến một lần, hoặc chọn một ngày để tạo hoạt động. Có thể bỏ lưu qua `DELETE /trips/{id}/saved-places/{placeId}`. Chi tiết và các thao tác ghi liên quan trả dữ liệu chuyến cập nhật.

### Bản đồ và định tuyến

| API dưới `/api/v1` | Kết quả |
| --- | --- |
| `GET /trips/{tripId}/map` | Phiên bản chuyến, các khu vực, hoạt động theo thứ tự từng ngày và địa điểm đã lưu. Hoạt động và địa điểm có tọa độ nullable. |
| `GET /trips/{tripId}/days/{dayId}/map` | `{version, day}`, chỉ chứa ngày thuộc chuyến đã chọn. |
| `POST /trips/{tripId}/days/{dayId}/route` | Nhận `{version, mode}` với `CAR`, `MOTORBIKE`, `WALK`, `BIKE`. Trả tuyến GeoJSON `MultiLineString` theo thứ tự `[lon, lat]`, tổng mét và giây, các chặng, các khoảng gián đoạn và nguồn. |

Các API bản đồ chuyến đi yêu cầu JWT của chủ chuyến. Yêu cầu định tuyến lệch phiên bản trả 409 `TRIP_ROUTE_STALE`. Backend bỏ các hoạt động đã đánh dấu bỏ qua, giữ nguyên thứ tự các hoạt động còn lại, tách chặng ở điểm thiếu tọa độ và giới hạn 20 điểm có tọa độ mỗi ngày. Chỉ tọa độ và tham số định tuyến được gửi tới Geoapify. Kết quả `PARTIAL` chỉ cộng các chặng tính được. Danh sách điểm đến công khai cũng có `latitude` và `longitude` nullable để hiển thị kết quả Khám phá trên bản đồ.

### Wizard lập lịch trình AI

| API dưới `/api/v1/ai-planner` | Yêu cầu và kết quả |
| --- | --- |
| `POST /candidates` | Nhận `title, regionId, startDate, endDate, partySize, travelStyle, transportMode, interestIds?, budgetAmount?`. Trả `id, expiresAt, candidates, notices`. Một khu vực, 1–7 ngày; collector nhắm 12–70 lựa chọn theo thời lượng và nhịp độ, nhưng chỉ trả được số địa điểm thực tế tìm thấy. |
| `POST /proposals` | Nhận `batchId, candidateIds`. Trả `id, expiresAt, days, budgetAmount, notices` sau khi kiểm tra thứ tự và thời gian với ma trận Geoapify. |
| `POST /proposals/{id}/save` | Tạo chuyến đi và các hoạt động trong một transaction, trả chi tiết chuyến đi. Gửi lại cùng ID đề xuất trả về chuyến đã lưu. |

Các endpoint yêu cầu JWT của User. Bản nháp gắn với tài khoản, lưu 30 phút trong bộ nhớ tiến trình. V006 mô tả job gắn với chuyến đi đã có. Wizard tạo chuyến đi khi chủ tài khoản bấm lưu và chạy được với schema V005.1.

Giới hạn mỗi phút trên một tài khoản là 6 lần tìm điểm, 3 lần tạo đề xuất và 8 lần lưu. Người dùng chọn tối đa 3/5/7 điểm mỗi ngày theo nhịp độ thư giãn/cân bằng/nhiều hoạt động, tối đa 49 điểm trong 7 ngày. Route Matrix dùng chung ngân sách Geoapify 300 đơn vị mỗi ngày UTC trên mỗi tiến trình. Mỗi ô ma trận tính một đơn vị trong ngân sách cục bộ; ở nhịp độ tối đa 7 ngày, mỗi ngày cần tối đa 36 ô. Chỉ dữ liệu ứng viên công khai, sở thích đã chọn và thông số kế hoạch cần thiết được gửi cho AI. Ngân sách là mục tiêu do người dùng nhập. Thời lượng di chuyển lấy từ Geoapify và làm tròn lên phút, thời lượng tham quan là ước tính. Giá vé và tổng chi phí chưa được xác minh.

`AI_PLANNER_ENABLED` mặc định `false`. Chỉ bật sau khi xác nhận dự án Gemini dùng Free Tier. Cấu hình backend đọc `GEMINI_API_KEY` và model mặc định `gemini-3.1-flash-lite`. Khi Gemini thiếu cấu hình hoặc không khả dụng, yêu cầu tạo trả lỗi có mã và giao diện giữ thông tin đã nhập. [Gemini Structured Output](https://aistudio.google.com/docs/structured-output) · [Geoapify Route Matrix](https://apidocs.geoapify.com/docs/route-matrix/)
| `GET /me/trip-invitations`, `PATCH /me/trip-invitations/{tripId}` · EXTENSION | Chỉ người được mời, `{ status }` nhận `ACCEPTED` hoặc `DECLINED` → danh sách hoặc trạng thái lời mời. Lời mời chỉ hiện metadata cần thiết của chuyến. |

`TripSummaryDto { id, title, startDate, endDate, status, archivedAt, partySize, version }`. Detail thêm `regionIds, interestIds, travelStyle, transportMode, currencyCode, budgetAmount, sourceTemplateId, completedAt` theo projection. `TripDayDto { id, regionId, travelDate, timeZone, title, activities[] }`. Cảnh báo hoạt động có `code, activityId?, message` cho giờ mở cửa, dữ liệu thiếu, buffer di chuyển hoặc địa điểm bị ẩn.

### Checklist, chi phí, dịch vụ

| Method và đường dẫn | Request → Response |
| --- | --- |
| `GET /trips/{tripId}/saved-places`, `PUT, DELETE /trips/{tripId}/saved-places/{placeId}` | `{ notes? }` → Page `SavedPlaceDto { placeId, kind, notes, createdAt }`, bản ghi cập nhật hoặc 204. |
| `GET, POST /trips/{tripId}/packing-items`, `PATCH, DELETE /trips/{tripId}/packing-items/{itemId}` | `PackingItemRequest { categoryId, name, quantity, isPacked?, notes? }` → danh sách, item có `id, source`, hoặc 204. |
| `POST /trips/{tripId}/packing-items/import` | `{ templateId }` → danh sách thay đổi. Trùng tên/danh mục chuẩn hóa thì giữ mục có sẵn. |
| `POST /trips/{tripId}/packing-suggestions` | Backend dựa vào thời tiết, điểm đến và sở thích → `PackingSuggestionsDto { suggestionToken, items[] { key, categoryId, name, quantity, notes? } }`. Khi User chọn, gửi các mục qua `POST /trips/{tripId}/packing-items/from-suggestions` với `{ suggestionToken, selectedKeys[] }`. Token ngắn hạn ràng buộc với tài khoản/chuyến, server kiểm tra và lưu mục nguồn `AI`. |
| `GET /trips/{tripId}/budget` | `BudgetSummaryDto { currencyCode, budgetAmount, totalSpent, remaining, byCategory[] }`. `remaining=null` nếu chưa đặt ngân sách. |
| `GET, POST /trips/{tripId}/expenses`, `PATCH, DELETE /trips/{tripId}/expenses/{expenseId}` | `ExpenseRequest { categoryId, description, amount, spentOn, notes? }` → danh sách, DTO có `id, currencyCode` hoặc 204. |
| `GET, POST /trips/{tripId}/bookings`, `PATCH, DELETE /trips/{tripId}/bookings/{bookingId}` · OPTIONAL | `BookingRequest { placeId?, serviceName, providerCode?, externalReference?, status?, serviceStartDate?, serviceEndDate?, notes? }` → danh sách, DTO có `id, source`, hoặc 204. Luồng nhập User có source MANUAL. |

### Yêu thích, review và bản đồ

| Method và đường dẫn | Request → Response |
| --- | --- |
| `GET /me/favorite-places`, `PUT, DELETE /me/favorite-places/{placeId}` | Thêm/xóa idempotent → Page `PlaceSummaryDto` hoặc 204. |
| `GET /me/favorite-templates`, `PUT, DELETE /me/favorite-templates/{templateId}` | Thêm/xóa idempotent → Page `TemplateSummaryDto` hoặc 204. |
| `GET /me/reviews`, `POST /places/{placeId}/reviews`, `POST /itinerary-templates/{templateId}/reviews` | `NewReviewRequest { rating, body? }` → Page hoặc 201 `MyReviewDto { id, placeId?, templateId?, rating, body, status, createdAt, updatedAt }`. |
| `PATCH, DELETE /me/reviews/{reviewId}` | `{ rating?, body? }` → gửi lại duyệt nếu sửa, hoặc rút và trả 204. Có thể gửi lại review đã rút qua PATCH. |
| `POST /reviews/{reviewId}/reports`, `GET /me/review-reports` · OPTIONAL | `ReportRequest { reasonCode, details? }` → 201 hoặc Page `MyReportDto { id, reviewId, reasonCode, status, createdAt }`. |
| `PUT, DELETE /trips/{tripId}/visits/{placeId}/{visitedOn}` | Xác nhận/hủy xác nhận cho chính mình → 204. `visitedOn` là ngày địa phương. |
| `GET /me/travel-history` | Page `TripSummaryDto` của các chuyến đã hoàn thành do mình sở hữu, gồm cả chuyến lưu trữ. |
| `GET /me/travel-map` | `TravelMapDto { completedTripCount, visitedPlaceCount, visitedRegionCount, visitedRegions[] { regionId, countryCode, mapKey, visitedPlaceCount, lastVisitedOn } }`. Có thể lọc `countryCode?`. |

## Admin API · Admin Backend

Tất cả tuyến sau cần JWT Admin và quyền tương ứng. DTO ghi chấp nhận đúng field quản trị. Mọi tác vụ thay đổi được ghi audit qua giao dịch hoặc luồng quản trị đã duyệt.

| Method và đường dẫn | Quyền và dữ liệu |
| --- | --- |
| `GET /users`, `GET /users/{accountId}` | `users:read`. Lọc theo UUID/tên, trạng thái. `AdminUserDto { id, displayName, status, createdAt }`. |
| `PATCH /users/{accountId}/status` | `users:status`. `ChangeUserStatusRequest { status }` chỉ nhận ACTIVE hoặc SUSPENDED → `AdminUserDto`. |
| `GET, POST /countries` và `/regions` và `GET, PATCH` theo ID/mã | `catalog:read/write`. `CountryWriteRequest { code, name }` và `RegionWriteRequest { countryCode, parentRegionId?, kind, code, name, timeZone, mapKey?, isActive }`. |
| `GET, POST /place-categories`, `/travel-interests`, `/expense-categories`, `/packing-categories` và `GET, PATCH` theo ID | `catalog:read/write`. `CategoryWriteRequest { code, name, isActive, kind? }` và status/danh mục đúng loại. |
| `GET, POST /places` và `GET, PATCH /places/{placeId}` | `catalog:read/write`. `PlaceWriteRequest { regionId, categoryId, kind, slug, name, description?, address?, latitude?, longitude?, timeZone?, priceInfo?, visitMinutes?, hotelStars?, popularityScore, status }`. Ẩn bằng ARCHIVED. |
| `PUT /places/{placeId}/images`, `/opening-hours`, `/seasons`, `/interests`, `/external-listings` dưới cùng place | `catalog:write`. Replace từng tập với `{ items[] }` trong một giao dịch. Item lần lượt gồm ảnh có vị trí, khoảng mở cửa có ngày đóng, tháng kèm note, interest ID, listing có providerCode/externalId/bookingUrl/externalRating/expiresAt/isActive. |
| `GET, POST /itinerary-templates` và `GET, PATCH /itinerary-templates/{templateId}` và `PUT /itinerary-templates/{templateId}/days` | `templates:read/write`. Header nhận `{ primaryRegionId, slug, title, description?, coverUrl?, status }`. Thay toàn bộ ngày kèm hoạt động khi DRAFT theo DTO mẫu. |
| `GET, POST /packing-templates` và `GET, PATCH /packing-templates/{templateId}` và `PUT /packing-templates/{templateId}/items` | `templates:read/write`. Header `{ title, description?, status }`. Thay toàn bộ mục của DRAFT, item có `categoryId, name, quantity, notes?`. |
| `GET, POST /home-features` và `PATCH, DELETE /home-features/{id}` | `home:read/write`. `HomeFeatureWriteRequest { placeId?, templateId?, slot, titleOverride?, position, startsAt, endsAt?, isActive }`. |
| `GET /reviews`, `PATCH /reviews/{reviewId}/moderation` | `reviews:read/moderate`. Lọc đích/trạng thái, danh sách chờ mặc định. `ModerateReviewRequest { status, reason? }` với APPROVED hoặc REJECTED. Actor lấy từ session Admin. |
| `GET /review-reports`, `PATCH /review-reports/{id}` · OPTIONAL | `reports:read/resolve`. `ResolveReportRequest { status }` với RESOLVED hoặc DISMISSED. |
| `GET /audit-logs`, `GET /system/status` | `audit:read` hoặc `system:read`. `AuditDto { id, actorId, action, targetType, targetKey, requestId, createdAt }` và `SystemStatusDto { status, checkedAt, components[] { name, status } }`. |

Tính năng cộng tác, báo cáo review và Booking Tracker chỉ mở route sau khi migration tương ứng được phát hành. Phân quyền theo chức năng và dữ liệu nào Admin được xem do nhóm xác nhận trước khi map entity. [Quyết định thiết kế](database/design-decisions.md)

# Hợp đồng API tích hợp User và Admin

Mốc User `main@d461ee5` cộng thay đổi working tree. ID liên kết là `tripmind.accounts.id` kiểu UUID. Backend User mặc định `8080`. Các route dưới đây trả JSON và `Cache-Control: no-store`. Các JSON rút gọn là ví dụ theo hợp đồng.

## Xác thực và scope

| Route | Quyền |
| --- | --- |
| `/api/v1/me/**` và `/api/v1/trips/**` | JWT của `USER ACTIVE` có phiên còn hiệu lực. Chủ dữ liệu lấy từ claim `sub`. Web dùng luồng cookie ứng dụng, Mobile dùng bearer và refresh riêng. |
| `/internal/v1/crm/email/**` | `X-TripMind-CRM-Key` với khóa `CRM_EMAIL_SERVICE_KEY` phía User. Check/enqueue thêm `X-TripMind-CRM-Actor`. |
| `GET /internal/v1/crm/customers/{id}/contact` | Khóa khác `CRM_CONTACT_SERVICE_KEY` cùng header actor. Admin chỉ gọi sau khi kiểm tra quyền liên hệ. |
| Các GET CRM còn lại | Khóa khác `CRM_READ_SERVICE_KEY`. |

Ba khóa ngẫu nhiên riêng, mỗi khóa từ 32 đến 512 ký tự, chỉ dùng giữa hai backend. Browser chỉ gọi API Admin qua HTTP Basic và `ROLE_ADMIN`. Actor nguồn là username Admin đã xác thực, gồm chữ, số, `_`, `.`, `@`, `-` và dài 1–120 ký tự. URL-encode giá trị nếu cần. Admin đọc danh bạ qua PostgreSQL riêng bằng `tripmind_admin_api`. CRM mở rộng qua User làm trung gian.

## Hồ sơ và tùy chọn User

| Method và đường dẫn | Dữ liệu và phản hồi |
| --- | --- |
| `GET /api/v1/me` | Profile hiện tại, kèm `joinedAt`, `profileUpdatedAt`, `emailVerifiedAt`, `phoneNumber`, `residence`, `preferredLanguage`, `extendedProfileAvailable`. |
| `PATCH /api/v1/me` | Có thể gửi một phần `{displayName, bio, avatarUrl, phoneNumber, residence, preferredLanguage}`. Trả Profile đã lưu. |
| `PUT /api/v1/me/interests` | `{interestIds: string[]}`. Trả Profile. |
| `GET/PUT/PATCH /api/v1/me/notification-preferences` | `{itineraryUpdatesEnabled, travelRemindersEnabled, weatherAlertsEnabled, reviewInvitesEnabled}`. |
| `GET/PATCH /api/v1/me/email-preferences` | `{customerCareEnabled, serviceNoticeEnabled}`. PATCH nhận ít nhất một cờ. |
| `GET /api/v1/trips/statistics` | Các số liệu chuyến và hành vi của chủ tài khoản. |

```json
{
  "phoneNumber": "+84912345678",
  "residence": "Việt Nam",
  "preferredLanguage": "vi",
  "extendedProfileAvailable": true,
  "joinedAt": "2026-12-17T09:00:00Z",
  "profileUpdatedAt": "2026-12-17T10:00:00Z",
  "emailVerifiedAt": null
}
```

## API User cho dữ liệu du lịch và phạm vi riêng tư

Tiền tố các route dưới đây là `/api/v1`. `tripId`, `dayId`, `activityId` và `itemId` là UUID.

| Xử lý | Endpoint | Hợp đồng |
| --- | --- | --- |
| Sở thích | `GET /travel-interests`, `PUT /me/interests` | Danh mục phân trang. Body ghi `{"interestIds":["1"]}` với tối đa 12 ID đang hoạt động. Danh sách rỗng bỏ hết sở thích. |
| Gợi ý Khám phá | `GET /recommendations/personalized` | Trả `personalized` và `places`. `personalized=false` biểu thị danh mục chưa có liên kết phù hợp với sở thích hiện tại. |
| Yêu thích | `GET /me/favorites`, `PUT /me/favorites/{provider}/{id}` | `provider=tripmind` với UUID danh mục hoặc `provider=geoapify` với mã nhà cung cấp. Body `{"favorite":true}` hoặc `false`. Gửi lại cùng trạng thái dùng cùng bản ghi theo tài khoản. |
| Chuyến đi | `GET /trips`, `GET /trips/{tripId}` | Tìm kiếm, phân trang và lọc theo `ALL`, `PLANNING`, `UPCOMING`, `IN_PROGRESS`, `COMPLETED`, `ARCHIVED`. `trip` có số hoạt động, `daysUntilDeparture` nếu phù hợp, `visited` và `visitable`. Chi tiết có `tripToolsAvailable` cùng địa chỉ/tọa độ hoạt động đã lưu. |
| Sao chép | `POST /trips/{tripId}/copy` | `{startDate,clientRequestId}`, ngày ISO và UUID. Trả 201 với chuyến `DRAFT`. Gửi lại cùng mã và nội dung trả cùng bản sao, dùng lại mã với nội dung khác trả 409. Ngày và hoạt động được dịch theo ngày mới. Chi tiêu, hành lý, thành viên, hoàn thành và lượt ghé của bản gốc vắng mặt ở bản sao. |
| Đánh dấu đã đi | `PUT /trips/{tripId}/days/{dayId}/activities/{activityId}/visit` | Body `{"visited":true}` hoặc `false`. Trả chi tiết cập nhật với `visited`, `visitable` và `visitedAt`. |
| Thống kê và bản đồ cá nhân | `GET /trips/statistics`, `GET /trips/visited-places?page=0` | Thống kê `trips, completed, countries, cities, visitedPlaces, favorites, aiTrips, travelDays`. Bản đồ trả `{countries,cities,places}`, 20 điểm/trang, tọa độ có thể null. Thành phố lấy từ vùng danh mục `LOCALITY` có xác nhận. |
| Chi tiêu | `GET /trips/{tripId}/expenses`, `PUT/PATCH/DELETE /trips/{tripId}/expenses/{itemId}` | PUT tạo theo UUID, PATCH cập nhật, DELETE trả 204. Body có `categoryId, description, amount, spentOn, notes?`. Tiền phản hồi dạng chuỗi decimal, `usedPercent` có thể null nếu thiếu ngân sách dương. |
| Hành lý | `GET/POST /trips/{tripId}/packing`, `PATCH/DELETE /trips/{tripId}/packing/{itemId}` | POST nhận `id, categoryId, name, quantity` với số lượng 1–32767. PATCH nhận `{"packed":true}` hoặc false và trả danh sách cập nhật. DELETE trả 204. |

Chuyến dùng một `currencyCode` cho các khoản thực tế. Đổi tiền khi đã có khoản chi trả 409 `TRIP_CURRENCY_IN_USE`. Trước V012 phần chi tiêu và hành lý báo `tripToolsAvailable=false` và xử lý ghi trả `503 TRIP_TOOLS_SCHEMA_PENDING`. Dữ liệu chi tiết, ghi chú và tọa độ của bản đồ là dữ liệu riêng của User.

## View của Admin

`tripmind_admin_api` có SELECT trên hai view giới hạn, với view hành trình được thêm ở V012. Admin Backend kiểm tra quyền trước khi truy vấn và truyền UUID dưới dạng tham số. Trước V012 chỉ đọc view danh bạ.

```sql
SELECT d.id AS account_id, d.display_name, d.status, d.created_at,
       j.created_trips, j.completed_trips
FROM tripmind.admin_user_directory d
LEFT JOIN tripmind.admin_customer_journey_summary j ON j.account_id = d.id
WHERE d.id = :account_id;
```

## CRM chỉ đọc

| Method và path | Query | Phản hồi |
| --- | --- | --- |
| `GET /internal/v1/crm/customers/{id}` | UUID đầy đủ | `{customer, interests, trips, travelHistory, visitedDestinations, travelStyles, completedTripMonths, reviews, plannedBudgets}`. |
| `GET /internal/v1/crm/customers/{id}/contact` | UUID và actor | `{id, email, phoneNumber, phoneVerified}`. Số có thể null và `phoneVerified=false`. |
| `GET /internal/v1/crm/customers/{id}/trips` | `page` 0–10.000 mặc định 0, `size` 1–100 mặc định 20, `status` là trạng thái gốc, `sort=NEWEST/OLDEST` mặc định NEWEST, `from/to` ngày bắt đầu ISO, tính cả hai đầu. | `{items, page, size, totalElements}`. Sắp theo ngày bắt đầu và UUID phụ để ổn định. |
| `GET /internal/v1/crm/dashboard` | `from/to` dạng `YYYY-MM-DD` theo Việt Nam, tối đa 366 ngày, mặc định 30 ngày đến hôm nay. | `{from, to, timeZone, customers, signupGrowth, consent, trips, visitedActivities, favorites, popularCountries, popularRegions, popularCities, popularVisitedPlaces, reviews, topReviewedPlacesLifetime, email, plannedBudgets, crmSchemaAvailable}`. |
| `GET /internal/v1/crm/system/health` | — | `{checkedAt, components: {userBackend, postgresql, smtp, gemini, geoapify, weather, emailWorker, emailOutbox, imagesAndMaps}}`. Mỗi mục `{status, checkedAt}`. |

`customer` gồm `id`, `displayName`, `status`, `registeredAt`, `profileUpdatedAt`, `emailVerifiedAt`, `maskedPhone`, `residence`, `preferredLanguage`, `lastActiveAt`. `lastActiveAt` là `null` hiện tại. `trips` gồm `total, completed, inProgress, upcoming, draft, planned, cancelled, archived, withSavedAiActivities`. Các trường này có thể chồng nhóm khi trạng thái gốc, hiển thị hoặc cờ archive khác nhau.

Mỗi phần tử `items` của trips có `id, title, status, displayStatus, startDate, endDate, days, partySize, regions, countries, activities, visited, visitable, completionPercent, origin, plannedBudget, currencyCode, createdAt`. `completionPercent` là `null` khi `visitable=0`. Ngân sách dùng số decimal theo `currencyCode`. Amount có thể null. `origin` là `AI`, `TEMPLATE` hoặc `MANUAL` theo dữ liệu được lưu.

```json
{
  "items": [{
    "id": "20000000-0000-4000-8000-000000000001",
    "title": "Hành trình Đà Nẵng",
    "status": "PLANNED",
    "displayStatus": "IN_PROGRESS",
    "startDate": "2026-12-17",
    "endDate": "2026-12-19",
    "days": 3,
    "partySize": 2,
    "regions": ["Đà Nẵng"],
    "countries": ["Việt Nam"],
    "activities": 4,
    "visited": 2,
    "visitable": 4,
    "completionPercent": 50,
    "origin": "AI",
    "plannedBudget": 4200000,
    "currencyCode": "VND",
    "createdAt": "2026-12-12T08:00:00Z"
  }],
  "page": 0,
  "size": 20,
  "totalElements": 1
}
```

`signupGrowth` là `{date, registrations}` theo từng ngày. `customers` có `total, active, registeredToday, registeredLast7Days, registeredLast30Days, recentActive`. Các mốc đăng ký tính tới hôm nay, độc lập khoảng biểu đồ. `consent` gồm `customerCareOptIn, serviceNoticeOptIn, eligibleCustomerCare, eligibleServiceNotice`, là snapshot hiện tại. `reviews` gồm `total, approved, pending, rejected, withdrawn, averageRating`, điểm trung bình từ review đã duyệt. `email` có `queued, acceptedBySmtp, failed, pending, processing, skipped, unknown` theo ngày xếp hàng. Các danh sách xếp hạng trả từng mục `{key,name,count}`, tối đa 10, riêng danh sách tháng có tối đa 12. `popularCities` dùng khu vực loại `LOCALITY`. `completedTripMonths` nhóm tháng khởi hành của chuyến đã hoàn thành. `plannedBudgets` là `{currencyCode, plannedBudget, tripsWithBudget}[]`. Chuyến, review, yêu thích và email lọc theo thời điểm tạo. Điểm đến đã ghé và `visitedActivities` trên dashboard lọc theo `visited_at`. Trên V011, nhóm dữ liệu cần V013 trả `null` để giao diện báo chưa khả dụng.

Health dùng `CONFIGURED`, `DISABLED`, `HEALTHY`, `DEGRADED`, `UNAVAILABLE`, `NOT_TESTED`. `checkedAt` có thể null nếu chưa có quan sát. Cache 30 giây. Weather và hình ảnh/bản đồ hiện báo chưa kiểm tra. Key bên thứ ba chỉ cho thấy cấu hình, còn worker dựa vào lần poll quan sát gần nhất.

## API email CRM

| Method và path | Request | Response |
| --- | --- | --- |
| `GET /internal/v1/crm/email/capabilities` | — | `200 {send, history}`. |
| `POST /internal/v1/crm/email/check` | JSON `{customerIds, subject?, body?, category?, templateId?}`. 1–20 UUID duy nhất. Tiêu đề tối đa 180 ký tự, không ký tự điều khiển. Nội dung tối đa 5.200 ký tự. | `200 {checkId, eligibleIds, excludedIds}`. `checkId` UUID hoặc null. |
| `POST /internal/v1/crm/email/{id}/enqueue` | ID phiếu, body trống. | `202 {jobId, queuedCount}`. Cùng phiếu đã xử lý trả lại cùng job. |
| `GET /internal/v1/crm/email/history` | `page` 0–10.000, mặc định 0, 20 mục/trang. `status` tùy chọn theo enum CRM. | `200 {items, page, hasNext}`. Mỗi mục `{jobId, customerId, subject, actor, status, queuedAt, processedAt, category}`. |

```json
{
  "customerIds": ["20000000-0000-4000-8000-000000000001"],
  "category": "SERVICE_NOTICE",
  "templateId": "maintenance"
}
```

`PENDING`, `PROCESSING`, `ACCEPTED_BY_SMTP`, `FAILED`, `SKIPPED`, `UNKNOWN` là các giá trị lọc lịch sử. Xem điều kiện opt-in và idempotency trong [tích hợp email CRM](CRM_EMAIL_INTEGRATION.md).

## Lỗi

| HTTP | Mã tiêu biểu |
| --- | --- |
| 400 | `VALIDATION_ERROR`, `INVALID_REQUEST`, `INVALID_PHONE_NUMBER` |
| 401 | `UNAUTHORIZED` cho User, `CRM_AUTH_REQUIRED` cho dịch vụ |
| 403 | `FORBIDDEN`, `CRM_SCOPE_REQUIRED`, `CRM_ACTOR_REQUIRED` |
| 404 | `CRM_CUSTOMER_NOT_FOUND`, `CRM_CHECK_NOT_FOUND`, `PROFILE_NOT_FOUND` |
| 409 | `CRM_RECHECK_REQUIRED` |
| 429 | `RATE_LIMITED`, `CRM_HOURLY_LIMIT` |
| 503 | `DATABASE_UNAVAILABLE`, `PROFILE_SCHEMA_PENDING`, `CRM_SCHEMA_REQUIRED`, `CRM_SEND_DISABLED` |

Lỗi trả Problem Details có `code` và `requestId`. Gateway Admin hiện giữ nguyên HTTP 400/404/409/429 và thông báo chung cho lỗi upstream còn lại. [Bàn giao](USER_TO_ADMIN_HANDOFF.md)

Phiếu hỗ trợ, thông báo trong ứng dụng và đánh giá sản phẩm/AI chưa có endpoint trong hợp đồng này. Khi triển khai, phiếu cần ID hội thoại, danh mục, trạng thái và quyền theo chủ tài khoản/nhân viên. Thông báo cần đích điều hướng và trạng thái đã đọc. Phản hồi AI cần loại, điểm và báo cáo tổng hợp. [Tiến độ mở rộng User](USER_FEATURE_EXPANSION_TODO.md)

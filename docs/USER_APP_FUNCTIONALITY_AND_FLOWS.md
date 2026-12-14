# TripMind User App — Chức năng và luồng người dùng

> Tài liệu bàn giao cho thành viên phát triển giao diện hoặc tích hợp User App. Phạm vi là ứng dụng dành cho khách du lịch; không bao gồm trang quản trị Admin. Nội dung được đối chiếu với source hiện tại ngày 14/12/2026. Đây là mô tả hành vi trong source, không phải cam kết rằng mọi dịch vụ bên ngoài hoặc database đang sẵn sàng ở mọi môi trường.

## 1. Tổng quan

TripMind User App giúp người dùng tìm cảm hứng, khám phá địa điểm, lập lịch trình thủ công hoặc bằng AI, lưu và quản lý chuyến đi, xem thời tiết, quản lý hồ sơ và phiên đăng nhập. Ứng dụng dùng Expo Router/React Native, chạy trên Web và Expo Go/native.

Luồng dữ liệu chính:

```mermaid
flowchart LR
  UI[Expo User App] --> SVC[Frontend services]
  SVC --> API[TripMind User API :8080]
  API --> DB[(Supabase PostgreSQL)]
  API --> GEO[Geoapify: địa điểm và định tuyến]
  API --> GEM[Gemini: tạo lịch trình]
  UI --> MET[Open-Meteo: dự báo thời tiết]
  API --> SMTP[Gmail SMTP: thư tài khoản và chuyến đi]
```

- API backend nằm ở `EXPO_PUBLIC_API_URL`, mặc định trong source là `http://localhost:8080`.
- Trên điện thoại thật, `localhost` là điện thoại. Cần đặt URL thành IP LAN của máy chạy Backend, ví dụ `http://192.168.1.13:8080`.
- Các trang chuyến đi, hồ sơ, cài đặt và tính năng AI cần đăng nhập. Trang khám phá, danh mục, thời tiết và trang nội dung có thể mở khi chưa đăng nhập.
- Token làm mới trên native được lưu bằng Expo SecureStore; access token được giữ trong bộ nhớ. Trên Web, luồng phiên dùng cookie HttpOnly và các origin CORS được cho phép.

## 2. Điều hướng và quyền truy cập

### Điều hướng

- **Web rộng:** thanh đầu trang có Trang chủ, Khám phá, Chuyến đi của tôi, Thời tiết, nút Lập lịch trình AI và menu tài khoản/Đăng nhập/Đăng ký.
- **Mobile/native:** thanh tab dưới gồm Trang chủ, Khám phá, Lịch trình AI, Chuyến đi, Cá nhân. Menu mở rộng có Thời tiết, Hỗ trợ và các mục tài khoản.
- **Menu tài khoản:** hồ sơ, chuyến đi, địa điểm yêu thích, lịch sử du lịch, cài đặt và đăng xuất.
- Header trở nên trong suốt trên hero trang chủ. Footer Web chứa liên kết khám phá, giới thiệu, hỗ trợ và pháp lý.

### Nhóm route

| Nhóm | Route | Màn hình và trạng thái hiện tại |
|---|---|---|
| Công khai | `/` | Trang chủ: hero, tìm kiếm toàn cầu, điểm nổi bật, gợi ý theo tháng, lịch trình mẫu và lối tắt lập kế hoạch. |
| Công khai | `/explore` | Danh mục điểm đến TripMind, lọc và tìm thêm địa điểm qua Geoapify. |
| Công khai | `/destinations/[slug]` | Chi tiết điểm đến trong danh mục TripMind. |
| Công khai | `/destinations/external/geoapify/[externalId]` | Chi tiết địa điểm ngoài từ Geoapify. |
| Công khai | `/itinerary-templates` | Danh sách lịch trình mẫu đã công bố. |
| Công khai | `/itinerary-templates/[slug]` | Chi tiết lịch trình mẫu; có thể dùng mẫu để tạo chuyến. |
| Có route công khai, thao tác yêu cầu tài khoản | `/ai-planner` | AI Planner yêu cầu đăng nhập trước khi mở biểu mẫu và lưu lịch trình. |
| Công khai | `/weather` | Tìm địa điểm và xem thời tiết hiện tại, theo giờ và theo ngày. |
| Công khai | `/hotels`, `/restaurants` | Tìm chỗ ở và nhà hàng theo khu vực qua Geoapify. |
| Công khai | `/about`, `/support`, `/contact`, `/terms`, `/privacy`, `/photo-credits` | Trang thông tin dự án, trợ giúp, liên hệ, nội dung pháp lý và ghi công ảnh. Một số trang vẫn là nội dung giới thiệu/dự thảo. |
| Xác thực | `/register`, `/login` | Tạo tài khoản hoặc đăng nhập. |
| Xác thực | `/verify-email`, `/resend-verification` | Xác minh email hoặc yêu cầu gửi lại thư. Màn xác minh hiện lấy token từ URL fragment trên Web. |
| Xác thực | `/forgot-password`, `/reset-password` | Yêu cầu liên kết và đặt lại mật khẩu. Màn đặt lại hiện lấy token từ URL fragment trên Web. |
| Riêng tư | `/trips` | Danh sách, tìm kiếm, lọc và sắp xếp chuyến đi của tài khoản. |
| Riêng tư | `/trips/create`, `/trips/[id]/edit` | Tạo hoặc chỉnh sửa chuyến đi theo wizard 5 bước. |
| Riêng tư | `/trips/[id]` | Chi tiết chuyến đi với tổng quan, lịch trình, bản đồ, địa điểm và thành viên. |
| Riêng tư | `/profile`, `/profile/edit` | Xem và chỉnh sửa tên, tiểu sử, sở thích. Email chỉ đọc. |
| Riêng tư | `/profile/change-password`, `/profile/sessions` | Đổi mật khẩu, xem và thu hồi phiên đăng nhập. |
| Riêng tư | `/settings` | Liên kết quản lý hồ sơ/mật khẩu/phiên và cài đặt email chăm sóc. |
| Riêng tư, đang phát triển | `/favorites`, `/travel-history` | Hiện là trang trống có nhãn “Đang phát triển”, chưa có luồng lưu yêu thích chung hoặc lịch sử riêng hoàn chỉnh. |

Private route guard kiểm tra trạng thái phiên: đang tải thì hiện skeleton; phiên không khả dụng thì hiện lỗi và nút thử lại; chưa đăng nhập thì chuyển tới `/login` và lưu route đích an toàn để quay lại sau khi đăng nhập.

## 3. Luồng nghiệp vụ chi tiết

### 3.1 Đăng ký, xác minh, đăng nhập và phục hồi mật khẩu

1. Người dùng vào **Đăng ký**, nhập họ tên, email, mật khẩu và xác nhận mật khẩu. Form kiểm tra tên, định dạng email, quy tắc mật khẩu và độ khớp trước khi gửi.
2. Frontend gọi `POST /api/v1/auth/register`. Khi backend yêu cầu xác minh, người dùng được chuyển tới đăng nhập kèm thông báo và lối tắt gửi lại thư xác minh.
3. Người dùng mở liên kết email. Web đọc token trong URL fragment; bấm **Xác minh email** để gọi `POST /api/v1/auth/verify-email`, rồi quay lại đăng nhập. Thư chỉ đến được nếu SMTP và cờ email tương ứng đã cấu hình.
4. Đăng nhập gọi `POST /api/v1/auth/login`, sau đó lấy hồ sơ bằng `GET /api/v1/me`. Với session hết hạn, interceptor thử refresh một lần; lỗi 401 không hợp lệ sẽ xóa phiên cục bộ.
5. **Quên mật khẩu** gọi `POST /api/v1/auth/forgot-password`; thông báo UI trung tính, không xác nhận email có tài khoản hay không. Token đặt lại được gửi qua thư khi dịch vụ email sẵn sàng.
6. Liên kết đặt lại mở `/reset-password`; người dùng nhập mật khẩu mới và xác nhận, gọi `POST /api/v1/auth/reset-password`. Sau thành công, các phiên cũ bị xóa và cần đăng nhập lại.
7. Đăng xuất gọi `POST /api/v1/auth/logout`, thu hồi phiên và xóa refresh token phía thiết bị.

**Lưu ý native:** hai màn xác minh và đặt lại hiện đọc token từ URL fragment trong môi trường Web. Nếu cần hoàn tất trực tiếp từ Expo Go, cần triển khai/kiểm tra universal link hoặc deep link native; đừng coi luồng này đã hoàn chỉnh chỉ dựa vào màn Web.

### 3.2 Trang chủ và tìm cảm hứng

1. Hero trang chủ trình chiếu hai ảnh đã chọn, có nút lùi/tiếp/tạm dừng và hai CTA Khám phá/Lập lịch AI.
2. Ô tìm kiếm toàn cầu gợi ý địa điểm sau khi nhập đủ ký tự; chọn gợi ý hoặc gửi tìm kiếm để mở Khám phá với từ khóa tương ứng.
3. **Điểm đến nổi bật** tải danh mục TripMind và hiển thị dạng gallery/carousel có điều khiển.
4. **Mùa nào nên đi đâu?** cho chọn tháng 1–12; lấy danh sách mùa từ backend. Tự chuyển tháng định kỳ khi đang bật, dừng khi người dùng tương tác hoặc hệ điều hành yêu cầu giảm chuyển động; có nút dừng/chạy.
5. **Lịch trình đề xuất** hiển thị coverflow lịch trình mẫu đã công bố, có nút chuyển và mở chi tiết mẫu.
6. Các lối tắt cuối trang mở Khám phá, lịch trình mẫu và Chuyến đi của tôi.

### 3.3 Khám phá danh mục và tìm địa điểm toàn cầu

1. `/explore` tải danh mục và khu vực, rồi tìm trong danh mục TripMind theo từ khóa, vùng, thể loại, tháng và sắp xếp.
2. Kết quả TripMind có dạng lưới hoặc bản đồ. Có phân trang, xóa bộ lọc và retry nếu request lỗi.
3. Có thể bật autocomplete Geoapify để chọn gợi ý; hoặc bấm **Tìm với Geoapify** để tìm ngoài danh mục TripMind. Người dùng cần gửi ít nhất hai ký tự hoặc chọn vùng.
4. Chọn thẻ TripMind mở `/destinations/[slug]`; chọn kết quả Geoapify mở trang chi tiết ngoài. Trang chi tiết có ảnh, mô tả/thông tin nguồn cung cấp, giờ mở cửa, vị trí/bản đồ, liên kết website và ghi nguồn.
5. **Thêm vào chuyến đi** yêu cầu đăng nhập. Người dùng chọn chuyến hiện có và có thể chọn ngày; hoặc tạo chuyến mới bắt đầu với địa điểm đó. Đây là lưu vào một chuyến đi, không phải danh sách yêu thích toàn tài khoản.

Ảnh có thể dùng ảnh danh mục có nguồn hoặc ảnh dự phòng minh họa gắn nhãn; không được hiểu ảnh dự phòng là ảnh xác thực của địa điểm. Thông tin ngoài được gắn nguồn Geoapify/OpenStreetMap khi phù hợp.

### 3.4 Lịch trình mẫu

1. Trang `/itinerary-templates` tải danh sách mẫu công khai theo trang.
2. Mở mẫu để xem khu vực, số ngày, cover, mô tả, lịch theo ngày và hoạt động có trong mẫu.
3. **Sử dụng lịch trình này** mở wizard tạo chuyến. Nếu chưa đăng nhập, chuyển qua đăng nhập với route đích.
4. Ngày bắt đầu do người dùng chọn; ngày kết thúc được tính theo số ngày mẫu. Người dùng xác nhận thông tin còn lại và tạo chuyến lưu vào tài khoản.

### 3.5 AI Planner

AI Planner có 4 bước và chỉ hoạt động khi người dùng đã đăng nhập:

1. **Chuyến đi:** nhập và chọn điểm đến từ autocomplete Geoapify; đặt tên tùy chọn, ngày đi/về và số người. Hỗ trợ 1–7 ngày tính cả ngày đầu/cuối và 1–100 người.
2. **Sở thích:** chọn nhịp độ Thư thả/Cân bằng/Nhiều hoạt động, phương tiện (ô tô, xe máy, đi bộ, xe đạp), sở thích và ngân sách toàn chuyến (tùy chọn, VND).
3. **Điểm ghé:** frontend yêu cầu backend thu thập ứng viên từ danh mục và nguồn ngoài. Người dùng tìm/lọc theo từ khóa, thể loại; chọn/bỏ địa điểm hoặc tìm lại. Giới hạn UI là 3/5/7 điểm mỗi ngày theo nhịp độ; số ứng viên thực tế phụ thuộc dữ liệu/kết nối, mục tiêu backend tối đa 70.
4. **Xem trước:** gọi Gemini để sắp xếp điểm theo ngày và khung giờ; hiển thị thời gian ghé, thời gian/khoảng cách di chuyển nếu có, ghi chú, bản đồ marker và gợi ý khách sạn/ăn uống/giải trí. Ngân sách là mục tiêu đầu vào, không phải báo giá thực tế.
5. Bấm **Lưu chuyến đi** gọi lưu proposal; thành công chuyển tới `/trips/[id]`. Lịch trình xem trước có thời hạn; nếu hết hạn hoặc dữ liệu thay đổi, người dùng cần tạo lại.

Tại bản xem trước hiện tại, người dùng có thể quay lại bước chọn điểm và tạo lại. Chưa có editor độc lập để sửa từng hoạt động của bản nháp AI trước khi lưu; sau khi lưu có thể sửa trong chi tiết chuyến đi.

### 3.6 Tạo chuyến thủ công và chỉnh sửa chuyến

Wizard có 5 bước:

1. **Điểm đến:** tìm/chọn địa điểm nội bộ hoặc tìm thêm Geoapify; tối đa 24 địa điểm kèm danh sách vùng theo thứ tự. Có thể khởi tạo từ trang chi tiết hoặc mẫu.
2. **Thời gian:** ngày bắt đầu/kết thúc, từ 1 đến 90 ngày. Khi chỉnh sửa, đổi ngày đi dời ngày lịch tương ứng; backend có thể từ chối nếu bỏ ngày vẫn còn hoạt động cần xử lý.
3. **Thành viên:** loại nhóm (một mình, cặp đôi, bạn bè, gia đình, khác), tổng số người và tên người đồng hành tùy chọn. Tên đồng hành chỉ là thông tin chuyến đi, không tự cấp tài khoản/quyền truy cập.
4. **Ngân sách và sở thích:** ngân sách VND/đơn vị tiền chuyến (tùy chọn), sở thích, nhịp độ và phương tiện dự kiến.
5. **Xác nhận:** tên chuyến đi, ghi chú riêng tùy chọn, tóm tắt khu vực/ngày/người/ngân sách/địa điểm; bấm tạo hoặc lưu thay đổi.

Sau khi lưu, ứng dụng chuyển về trang chi tiết. Dùng `clientRequestId` khi tạo mới để chống gửi lặp do bấm nhiều lần/mạng chậm.

### 3.7 Chuyến đi của tôi và chi tiết

**Danh sách `/trips`:**

- Hiển thị thẻ chuyến đi có ảnh, điểm đến, trạng thái, ngày, số người và ngân sách khi có.
- Tìm theo tên/khu vực; lọc Tất cả, Đang lên kế hoạch, Sắp khởi hành, Đang diễn ra, Đã hoàn thành, Đã lưu trữ; sắp xếp theo cập nhật, ngày đi hoặc tên; phân trang.
- Tạo chuyến mới, mở chi tiết, chỉnh sửa. Trạng thái/chuyến lưu trữ được phân nhóm khi trả về từ backend.

**Chi tiết `/trips/[id]` có 5 tab:**

- **Tổng quan:** summary, bản đồ, tiến độ hoạt động có địa điểm, ngân sách mục tiêu, gợi ý dịch vụ, email xác nhận lịch trình, trạng thái và lưu trữ.
- **Lịch trình:** xem các ngày/hoạt động; thêm/sửa/xóa hoạt động; đổi trạng thái Dự kiến/Đã xong/Bỏ qua; sắp xếp trong ngày hoặc chuyển hoạt động sang ngày khác; sửa tên ngày/vùng. Xung đột khung giờ có thể được backend báo.
- **Bản đồ:** điểm đến, điểm dừng, địa điểm đã lưu và tuyến khi tọa độ/nhà cung cấp có dữ liệu. Có liên kết mở bản đồ ngoài khi cần.
- **Địa điểm:** xem danh sách đã lưu, thêm/bỏ địa điểm trong chuyến.
- **Thành viên:** thêm/bỏ tên người đồng hành.

Chủ chuyến có thể đổi trạng thái (đang lên kế hoạch, đã lên kế hoạch, đang diễn ra, hoàn tất, hủy), lưu trữ/khôi phục, chỉnh sửa hoặc xóa mềm chuyến đi. Xóa có hộp xác nhận và tác động lên lịch trình/địa điểm/người đồng hành của chuyến đó. Tiến độ chỉ tính hoạt động chưa bỏ qua và có liên kết tới địa điểm thật. Ngân sách là mục tiêu; ứng dụng không tính thành giá đặt phòng/vé thực tế.

Nút **Gửi lịch trình tới email** gửi yêu cầu `POST /trips/{id}/email-confirmation`; UI báo đã nhận yêu cầu, không khẳng định email đã vào inbox. Kết quả giao thư phụ thuộc cờ email, migration/outbox và SMTP runtime.

### 3.8 Thời tiết, khách sạn và nhà hàng

- **Thời tiết:** mặc định Hà Nội; tìm địa điểm bằng autocomplete, chọn gợi ý có tọa độ rồi tải dự báo Open-Meteo. Hiển thị thời tiết hiện tại, cảm giác như, độ ẩm, gió, mưa, theo giờ, dự báo nhiều ngày và lời khuyên chuẩn bị; nền động theo trạng thái thời tiết. Có cache trong bộ nhớ, dùng dữ liệu cache cũ khi request lỗi và nút thử lại. Open-Meteo là nguồn dự báo, Geoapify cung cấp gợi ý/tọa độ.
- **Khách sạn/nhà hàng:** nhập khu vực và gửi tìm kiếm; kết quả Geoapify có tên, địa chỉ, giờ mở cửa, website/điện thoại nếu nguồn có. Cho mở chi tiết và website. Không có giá, phòng trống, đặt phòng hoặc thanh toán nếu nguồn không cung cấp.
- **TravelSuggestions:** trong preview AI và trang chi tiết chuyến đi có gợi ý nơi lưu trú, ăn uống và giải trí theo khu vực; dữ liệu ngoài được cache ngắn hạn trong phiên UI và ghi nguồn.

### 3.9 Hồ sơ, sở thích, phiên và thông báo

- **Hồ sơ:** xem tên, email, tiểu sử, avatar nếu có. Sửa tên/tiểu sử; email không chỉnh sửa từ form này.
- **Sở thích:** chỉnh danh sách sở thích từ hồ sơ; dữ liệu được dùng cho gợi ý/lập lịch.
- **Đổi mật khẩu:** yêu cầu mật khẩu hiện tại, mật khẩu mới và xác nhận; sau đổi yêu cầu đăng nhập lại vì phiên cũ bị thu hồi.
- **Phiên đăng nhập:** xem phiên hiện tại/khác, thời điểm tạo/hết hạn, kết thúc một phiên. Kết thúc phiên hiện tại sẽ đăng xuất thiết bị.
- **Cài đặt email chăm sóc:** UI có tùy chọn cập nhật lịch trình, nhắc chuyến đi và lời mời đánh giá; người dùng có thể bật/tắt. API lỗi/không sẵn sàng sẽ hiển thị trạng thái lỗi. Việc gửi cần cấu hình backend và migration tương ứng.

## 4. API theo màn hình

Base URL User API là `/api/v1` trên Backend cổng 8080. Các path dưới đây là path sau base URL.

| Khu vực | API chính từ frontend |
|---|---|
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/resend-verification`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password` |
| Hồ sơ | `GET/PATCH /me`; `PUT /me/interests`; `GET /me/sessions`; `DELETE /me/sessions/{id}`; `GET/PUT /me/notification-preferences` |
| Home/Explore | `GET /places`, `/places/filters`, `/destinations/seasonal`, `/itinerary-templates/curated`, `/travel-interests`, `/recommendations/personalized` |
| Geoapify places | `GET /places/autocomplete`, `/places/external/search`, `/places/external/details`; `POST /places/destination` để phân giải điểm đến cho planner |
| Place detail | `GET /places/{key}/guide`; external detail dùng `/places/external/details` |
| Template | `GET /itinerary-templates`, `/itinerary-templates/curated`, `/itinerary-templates/{key}` |
| AI Planner | `POST /ai-planner/candidates`, `/ai-planner/proposals`, `/ai-planner/proposals/{id}/save` |
| Chuyến đi | `GET/POST /trips`; `GET/PATCH/DELETE /trips/{id}`; `PATCH /trips/{id}/status`; `PUT /trips/{id}/archive`; `POST /trips/{id}/email-confirmation` |
| Ngày/hoạt động | `PATCH /trips/{id}/days/{dayId}`; `POST/PATCH/DELETE /trips/{id}/days/{dayId}/activities[/activityId]`; `PUT .../activity-order`; `PUT .../activities/{activityId}/day` |
| Địa điểm/thành viên của chuyến | `POST/DELETE /trips/{id}/saved-places[/placeId]`; `POST/DELETE /trips/{id}/companions[/position]` |
| Bản đồ/tuyến | `GET /trips/{id}/map`; `POST /trips/{id}/days/{dayId}/route` |
| Thời tiết | Frontend gọi trực tiếp `https://api.open-meteo.com/v1/forecast`; autocomplete địa điểm gọi User API/Geoapify. |

Frontend API client dùng timeout mặc định 15 giây; AI có timeout dài hơn. Catalog resource cung cấp loading/error/retry/empty state; endpoint cần đăng nhập gửi JWT do auth layer gắn vào request.

## 5. Trạng thái giao diện cần giữ khi thay đổi UI

Khi redesign, giữ nguyên các nhánh nghiệp vụ sau:

1. **Loading:** skeleton hoặc thông báo cụ thể; không hiển thị danh sách rỗng như thể đã tải thành công.
2. **Error:** thông báo tiếng Việt, retry khi request có thể thử lại; giữ input người dùng trong wizard/AI khi lỗi.
3. **Empty:** nêu rõ chưa có dữ liệu, kèm hành động kế tiếp hợp lý (xóa lọc, tạo chuyến, mở khám phá).
4. **Success:** xác nhận lưu/chỉnh sửa/trạng thái; không báo email đã gửi thành công chỉ vì request được tiếp nhận.
5. **Auth:** giữ route đích an toàn, trạng thái đăng nhập và quyền riêng tư theo chủ tài khoản.
6. **Responsive:** desktop có header điều hướng; native/mobile dùng safe area và thanh tab dưới; form, bản đồ và danh sách phải cuộn được, không phụ thuộc hover.
7. **Attribution:** giữ ghi nguồn Geoapify/OpenStreetMap và giấy phép ảnh khi nội dung được lấy từ nhà cung cấp.

## 6. Tính năng còn giới hạn / không nên hiểu nhầm

- Favorites và Travel History hiện là placeholder; đừng mô tả như luồng hoàn chỉnh.
- Trang điều khoản/quyền riêng tư/liên hệ/hỗ trợ có nội dung dự thảo/giới thiệu; cần hoàn thiện nội dung sản phẩm nếu đưa vào demo chính thức.
- AI Planner cần tài khoản, backend, Gemini và dữ liệu địa điểm; số điểm trả về có thể thấp hơn mục tiêu do vùng/nguồn/quota. Giá ngân sách chỉ là mục tiêu nhập, không phải báo giá.
- Preview AI chưa có thao tác sửa từng stop trước khi lưu; có thể quay lại chọn lại, sau lưu chỉnh lịch trong trang chi tiết.
- Địa điểm yêu thích chung chưa triển khai; thao tác hiện có là thêm địa điểm vào một chuyến.
- Hotel/restaurant pages chỉ tìm và xem thông tin nguồn có; không đặt chỗ, xác nhận tình trạng, hoặc thu tiền.
- Interactive map cần tile key frontend Geoapify và tọa độ; khi thiếu, UI dùng nội dung/link thay thế. Tuyến phụ thuộc dịch vụ định tuyến và tọa độ của các stop.
- Thư xác minh, đặt lại mật khẩu, nhắc chuyến đi và xác nhận lịch trình phụ thuộc migration email, flag runtime, outbox và SMTP. Kiểm tra API thành công không đồng nghĩa người nhận đã nhận email.
- Màn nhận token xác minh/đặt lại hiện xử lý URL fragment trên Web; cần rà riêng universal/deep linking nếu yêu cầu toàn bộ thao tác ngay trong native.
- Không có quyền Admin trong User App; Admin API/cổng 8082 thuộc dự án/phạm vi riêng.

## 7. File source quan trọng

| Phần | Đường dẫn |
|---|---|
| Route và guard | `frontend-user/src/app`, `frontend-user/src/navigation/AppShell.tsx`, `frontend-user/src/navigation/routes.ts` |
| Auth/session | `frontend-user/src/features/auth/screens.tsx`, `frontend-user/src/features/auth/useSession.ts`, `frontend-user/src/services/auth.ts` |
| Trang chủ/khám phá | `frontend-user/src/pages/Home/HomePage.tsx`, `frontend-user/src/pages/ExplorePage.tsx` |
| Danh mục và ảnh | `frontend-user/src/features/catalog`, `frontend-user/src/services/catalog.ts` |
| Planner | `frontend-user/src/features/planner/PlannerPage.tsx`, `frontend-user/src/services/planner.ts` |
| Chuyến đi | `frontend-user/src/features/trips`, `frontend-user/src/services/trips.ts` |
| Bản đồ | `frontend-user/src/features/maps`, `frontend-user/src/services/maps.ts` |
| Thời tiết | `frontend-user/src/features/weather`, Open-Meteo client ở `weatherApi.ts` |
| Hợp đồng API backend | `docs/api-documentation.md`; kiểm kê và giới hạn kiểm thử: `docs/API_INVENTORY.md` |


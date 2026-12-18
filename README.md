# TripMind — AI Travel Planner

TripMind là đồ án chuyên ngành 2 giúp người dùng khám phá điểm đến, tạo lịch trình du lịch và quản lý chuyến đi trên Web, Android và iOS. Ứng dụng User gồm frontend Expo/React Native và REST API Spring Boot. Dữ liệu ứng dụng được lưu trong PostgreSQL trên Supabase.

Repository này phụ trách **TripMind User**. Ứng dụng quản trị Admin được phát triển trong repository riêng và dùng API/database theo hợp đồng đã thống nhất với backend. README này chỉ hướng dẫn chạy phần User.

## Mục lục

- [Chức năng](#chức-năng)
- [Công nghệ](#công-nghệ)
- [Cấu trúc repository](#cấu-trúc-repository)
- [Yêu cầu môi trường](#yêu-cầu-môi-trường)
- [Cài đặt và cấu hình](#cài-đặt-và-cấu-hình)
- [Chạy ứng dụng](#chạy-ứng-dụng)
- [Chạy trên điện thoại](#chạy-trên-điện-thoại)
- [Kiểm tra và kiểm thử](#kiểm-tra-và-kiểm-thử)
- [API](#api)
- [Tài liệu hướng dẫn người dùng](#tài-liệu-hướng-dẫn-người-dùng)
- [Bảo mật và lưu ý dữ liệu](#bảo-mật-và-lưu-ý-dữ-liệu)

## Chức năng

- Đăng ký, đăng nhập, đăng xuất, xác minh email, quên mật khẩu và quản lý phiên đăng nhập.
- Xem trang chủ, tìm kiếm điểm đến, lọc danh mục và xem chi tiết địa điểm.
- Tìm địa điểm toàn cầu bằng Geoapify và xem kết quả trên bản đồ khi có tọa độ/cấu hình bản đồ.
- Xem gợi ý theo mùa, lịch trình mẫu, khách sạn và nhà hàng.
- Lập lịch trình bằng AI dựa trên điểm đến, ngày đi, sở thích, nhịp độ, phương tiện và ngân sách dự kiến.
- Tạo chuyến đi thủ công; xem, chỉnh sửa, sắp xếp hoạt động, quản lý trạng thái và lưu trữ chuyến.
- Xem thời tiết hiện tại và dự báo theo giờ/ngày qua Open-Meteo.
- Quản lý hồ sơ, sở thích, mật khẩu và phiên đăng nhập.
- Hiển thị ảnh địa điểm từ danh mục nội bộ hoặc Wikimedia Commons kèm thông tin ghi nguồn khi có dữ liệu phù hợp.

Một số chức năng phụ thuộc cấu hình API bên ngoài và schema database. Xem [luồng chức năng User](docs/USER_APP_FUNCTIONALITY_AND_FLOWS.md) để biết chi tiết các màn hình, trạng thái và giới hạn hiện tại. Các trang yêu thích chung và lịch sử du lịch có thể chưa hoàn chỉnh trong phiên bản hiện tại.

## Công nghệ

| Thành phần | Công nghệ |
| --- | --- |
| Frontend User | Expo SDK 58, React Native, TypeScript, Expo Router, React Native Web, Axios |
| Backend User | Java 21, Spring Boot 3.4, Spring Security, Spring Data JPA, JDBC, Bean Validation, Actuator |
| Cơ sở dữ liệu | PostgreSQL 17 trên Supabase; Flyway dùng cho migration có kiểm soát |
| AI lập lịch trình | Gemini API, cấu hình tùy chọn |
| Tìm kiếm địa điểm và tuyến | Geoapify, cấu hình tùy chọn |
| Thời tiết | Open-Meteo |
| Email | SMTP STARTTLS; gửi email tự động tắt mặc định |

## Cấu trúc repository

```text
backend/          Spring Boot REST API cho User và Maven Wrapper
frontend-user/    Ứng dụng Expo cho Web, Android và iOS
docs/             Tài liệu kiến trúc, database, API và luồng User
start-dev.ps1     Script PowerShell khởi động Backend và Expo Web
README.md         Hướng dẫn dự án
```

## Yêu cầu môi trường

- Windows 10/11, PowerShell hoặc Command Prompt.
- JDK 21.
- Node.js 22.13+ (nhánh 22) hoặc 24.3+ (nhánh 24), kèm npm.
- Kết nối tới project Supabase `TripMind-DEV` và quyền dùng tài khoản database runtime.
- Expo Go tương thích Expo SDK 58 nếu chạy trên điện thoại.

Kiểm tra cài đặt trong Command Prompt:

```cmd
java -version
node --version
npm --version
```

## Cài đặt và cấu hình

### 1. Clone repository và cài dependency frontend

Thay URL dưới đây bằng URL repository GitHub của nhóm:

```cmd
git clone <URL_REPOSITORY>
cd TripMind_DACN2
cd frontend-user
npm.cmd ci
if not exist .env.local copy .env.example .env.local
```

Mở `frontend-user\.env.local` và đặt URL Backend phù hợp:

```text
EXPO_PUBLIC_API_URL=http://localhost:8080
```

`EXPO_PUBLIC_*` được đưa vào bundle frontend, vì vậy chỉ đặt giá trị công khai ở đây. Không đặt mật khẩu database, Gemini secret, Geoapify server key hoặc SMTP password vào frontend.

Nếu dùng chung `.env.local` cho Expo Web và Expo Go, đặt `EXPO_PUBLIC_WEB_API_URL=http://localhost:8080` cho trình duyệt trên máy phát triển và dùng `EXPO_PUBLIC_API_URL` để trỏ điện thoại đến IP LAN của backend. Mở Web bằng cùng hostname `localhost` để cookie phiên hoạt động.

### 2. Cấu hình Backend và Supabase

Từ thư mục gốc repository, tạo file cấu hình local:

```cmd
if not exist backend\.env copy backend\.env.example backend\.env
```

Mở **Supabase Dashboard → TripMind-DEV → Connect → Session Pooler** để lấy host, cổng, database và username. Backend chạy theo profile `supabase-runtime` cần file `backend\.env.runtime` chứa tài khoản runtime riêng. Tạo file bằng Notepad:

```cmd
notepad backend\.env.runtime
```

Nội dung mẫu (thay các giá trị trong ngoặc nhọn bằng thông tin lấy từ Dashboard hoặc đã cấu hình riêng):

```dotenv
TRIPMIND_RUNTIME_DB_URL=jdbc:postgresql://<SESSION_POOLER_HOST>:5432/postgres?sslmode=require
TRIPMIND_RUNTIME_DB_USERNAME=tripmind_user_runtime.<PROJECT_REF>
TRIPMIND_RUNTIME_DB_PASSWORD=<RUNTIME_DATABASE_PASSWORD>
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USERNAME=<GMAIL_ADDRESS>
SMTP_PASSWORD=<GMAIL_APP_PASSWORD>
EMAIL_FROM=<SAME_GMAIL_ADDRESS>
EMAIL_FROM_NAME=TripMind
EMAIL_NOTIFICATIONS_ENABLED=false
```

Nếu Supabase hiển thị username theo định dạng khác, dùng nguyên username trong mục **Session Pooler**. Tài khoản `tripmind_user_runtime` dành cho Backend; không dùng tài khoản Migration Owner để chạy ứng dụng.

Trong `backend\.env`, điền các thiết lập dùng chung theo `backend\.env.example`, gồm JWT, CORS và các API tùy chọn. Script `start-dev.ps1` yêu cầu cấu hình SMTP trong cả `.env` và `.env.runtime`; dùng cùng một cấu hình SMTP và giữ `EMAIL_FROM` trùng `SMTP_USERNAME`. Cờ gửi email giữ `false` cho tới khi migration email đã được áp dụng và cấu hình được xác nhận.

Các tích hợp tùy chọn:

| Tính năng | Biến Backend | Ghi chú |
| --- | --- | --- |
| Geoapify | `GEOAPIFY_ENABLED`, `GEOAPIFY_API_KEY` | Khóa server đặt trong `backend/.env`. |
| Gemini AI | `AI_PLANNER_ENABLED`, `GEMINI_API_KEY`, `GEMINI_MODEL` | Bật khi đã có khóa và kiểm tra quota của tài khoản nhà cung cấp. |
| Bản đồ Geoapify trên frontend | `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` trong `frontend-user/.env.local` | Đây là khóa công khai; giới hạn theo origin/referrer trong Geoapify. |
| Thời tiết | Không cần API key trong ứng dụng | Frontend lấy dự báo từ Open-Meteo. |
| Email | `SMTP_*`, `EMAIL_FROM`, `EMAIL_NOTIFICATIONS_ENABLED` | SMTP dùng STARTTLS. Tính năng cần cấu hình database/migration tương ứng. |

Không commit `backend/.env`, `backend/.env.runtime`, `frontend-user/.env.local` hoặc bất kỳ password, token, API key nào.

## Chạy ứng dụng

### Cách nhanh trên PowerShell

Sau khi đã cấu hình ba file local (`backend/.env`, `backend/.env.runtime`, `frontend-user/.env.local`) và cài `frontend-user/node_modules`, mở PowerShell tại thư mục gốc:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\start-dev.ps1
```

Script khởi động Backend bằng profile `supabase-runtime`, chờ health check thành công rồi mới mở Expo Web. Mặc định Frontend dùng cổng `8081`, Backend dùng `8080`. Script **không chạy migration** và không in secret ra terminal.

### Chạy thủ công trong hai cửa sổ Command Prompt

**Cửa sổ 1 — Backend:**

```cmd
cd /d <DUONG_DAN>\TripMind_DACN2\backend
mvnw.cmd -Dspring-boot.run.profiles=supabase-runtime spring-boot:run
```

Ví dụ nếu project nằm tại `D:\TripMind_DACN2`, dùng `cd /d D:\TripMind_DACN2\backend`. Đợi Backend khởi động xong rồi mở cửa sổ CMD thứ hai.

**Cửa sổ 2 — Frontend Web:**

```cmd
cd /d <DUONG_DAN>\TripMind_DACN2\frontend-user
npm.cmd run web -- --port 8081
```

Mở `http://localhost:8081`. Nếu Expo báo cổng 8081 đang được dùng, có thể chạy trên 8082:

```cmd
npm.cmd run web -- --port 8082
```

Khi dùng cổng 8082, thêm `http://localhost:8082` và `http://127.0.0.1:8082` vào `CORS_ALLOWED_ORIGINS` trong `backend/.env`, cập nhật `APP_WEB_URL` thành `http://localhost:8082`, sau đó khởi động lại Backend.

### Kiểm tra Backend

```cmd
curl.exe http://localhost:8080/actuator/health
```

Khi Backend và PostgreSQL sẵn sàng, endpoint trả trạng thái HTTP 200 và `UP`. `/api/health` chỉ xác nhận tiến trình API đang phản hồi; `/actuator/health` kiểm tra cả database.

## Chạy trên điện thoại

Điện thoại thật không thể gọi Backend qua `localhost`, vì địa chỉ đó trỏ vào chính điện thoại. Hãy kết nối máy tính và điện thoại vào cùng Wi-Fi, tìm IPv4 của máy tính bằng `ipconfig`, rồi sửa `EXPO_PUBLIC_API_URL` trong `frontend-user/.env.local`, ví dụ:

```text
EXPO_PUBLIC_API_URL=http://192.168.1.13:8080
```

Sau đó trong CMD:

```cmd
cd /d <DUONG_DAN>\TripMind_DACN2\frontend-user
npm.cmd start -- --go --lan
```

Quét QR bằng Expo Go. Cho phép Node/Java qua Windows Firewall trên mạng Private nếu được hỏi. Android Emulator thường dùng `http://10.0.2.2:8080`; iOS Simulator thường có thể dùng `http://localhost:8080` trên macOS. Sau khi đổi `.env.local`, khởi động lại Expo để nạp cấu hình mới.

## Kiểm tra và kiểm thử

Chạy trong thư mục tương ứng:

**Frontend:**

```cmd
cd /d <DUONG_DAN>\TripMind_DACN2\frontend-user
npm.cmd run typecheck
npm.cmd run test:weather
npm.cmd run build
```

`npm.cmd run build` xuất bản Web vào `frontend-user/dist`.

**Backend:**

```cmd
cd /d <DUONG_DAN>\TripMind_DACN2\backend
mvnw.cmd test
mvnw.cmd clean package
```

Một số kiểm thử tích hợp database cần PostgreSQL biệt lập và biến cấu hình riêng. Xem [Chiến lược database/migration](docs/database/migration-strategy.md) trước khi chạy kiểm thử hoặc tác vụ Flyway kết nối database dùng chung.

## API

- Backend User: `http://localhost:8080`; API nghiệp vụ bắt đầu bằng `/api/v1`.
- Health tổng hợp: `GET /actuator/health`.
- Liveness: `GET /api/health`.
- Tài liệu endpoint: [docs/api-documentation.md](docs/api-documentation.md).
- Kiểm kê API và tình trạng triển khai: [docs/API_INVENTORY.md](docs/API_INVENTORY.md).

Tài liệu API có thể bao gồm endpoint dự kiến hoặc phần mở rộng; hãy xem trạng thái trong tài liệu và source trước khi tích hợp. Repository này không kèm Postman collection riêng. Có thể tạo request trong Postman bằng base URL `http://localhost:8080` và tham khảo các path trong tài liệu API.

## Tài liệu hướng dẫn người dùng

- [Chức năng và luồng User App](docs/USER_APP_FUNCTIONALITY_AND_FLOWS.md)
- [Tổng quan dự án](docs/project-overview.md)
- [Kiến trúc hệ thống](docs/system-architecture.md)
- [Tài liệu API](docs/api-documentation.md)
- [Chiến lược database và migration](docs/database/migration-strategy.md)
- [Ghi nhận sẵn sàng demo](DEMO_READINESS_CHECKLIST.md)

## Bảo mật và lưu ý dữ liệu

- Chỉ Backend kết nối PostgreSQL. Frontend không được chứa credential database hoặc khóa API server.
- Backend thông thường dùng tài khoản runtime. Migration Owner chỉ được dùng cho tác vụ migration đã được phê duyệt; ứng dụng không tự chạy Flyway khi khởi động.
- Không commit `.env`, `.env.runtime`, `.env.local`, mật khẩu, token, dữ liệu tài khoản thật hoặc log có thông tin xác thực.
- Giữ `EMAIL_NOTIFICATIONS_ENABLED=false` cho tới khi schema email, quyền runtime và SMTP được xác nhận.
- Chi phí/quota của Gemini và Geoapify phụ thuộc gói nhà cung cấp và số request. Chỉ bật tích hợp khi đã kiểm tra hạn mức.
- Ảnh từ Wikimedia Commons cần giữ tên tác giả, giấy phép và liên kết nguồn theo metadata của ảnh.

## Đóng góp

Tạo branch riêng cho thay đổi, commit phần cần thiết và mở Pull Request để thành viên còn lại review. Không đưa cấu hình cá nhân hoặc credential vào Pull Request.

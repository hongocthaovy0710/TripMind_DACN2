# TripMind – User

Đồ án chuyên ngành 2 của nhóm hai thành viên về lập kế hoạch và quản lý chuyến du lịch có hỗ trợ AI. Repository `TripMind_DACN2` phụ trách ứng dụng User trên Web, Android và iOS cùng API User. Repository `TripMind_Admin` phụ trách ứng dụng quản trị và dùng chung cơ sở dữ liệu PostgreSQL trên Supabase.

Ứng dụng có màn hình kiểm tra kết nối và luồng Authentication cho User. Phase 03 thêm đăng ký, đăng nhập, hồ sơ, quản lý phiên và đặt lại mật khẩu qua SMTP. [Cấu hình Backend User](backend/README.md#authentication-phase-03)

## Công nghệ

- Backend dùng JDK 21, Maven Wrapper, Spring Boot, Spring Web, Data JPA/Hibernate, Security, Bean Validation, Actuator, PostgreSQL JDBC và Flyway.
- Frontend dùng Expo SDK 58, React Native, TypeScript, Expo Router, React Native Web và Axios.
- Database dùng PostgreSQL trên Supabase Cloud, project `TripMind-DEV` tại Singapore. Backend kết nối qua Session Pooler trên cổng `5432`.
- Git và GitHub quản lý phiên bản.

## Cấu trúc

```text
backend/          Spring Boot API, Maven Wrapper và mẫu cấu hình database
frontend-user/    Expo Router, trang kiểm tra kết nối và Axios client
docs/             Tổng quan, kiến trúc, database và API
.env.example      Mẫu tham chiếu các biến môi trường
```

Backend dùng package gốc `com.travelplanner.user`. Các package `integration/ai`, `integration/maps` và `integration/travel` để dành cho tích hợp bên ngoài. Migration nằm trong `backend/src/main/resources/db/migration`.

## Yêu cầu môi trường

- JDK 21. Trên Windows, đặt `JAVA_HOME` trỏ vào thư mục cài JDK và kiểm tra bằng `java -version` và `.\mvnw.cmd -v` trong `backend`. Maven Wrapper tải Maven 3.9.9 ở lần chạy đầu.
- Node.js 22.13 trở lên trong nhánh 22, hoặc Node.js 24.3 trở lên trong nhánh 24, và npm để chạy Expo SDK 58.
- Quyền truy cập project Supabase `TripMind-DEV` để kiểm tra kết nối thật.

## Clone repository

```bash
git clone <URL-repository>
cd TripMind_DACN2
```

## Cấu hình PostgreSQL và môi trường

Chạy các lệnh sau trong PowerShell từ thư mục gốc repository.

```powershell
cd backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Mở **Supabase Dashboard → TripMind-DEV → Connect → Session Pooler**. Điền host từ Dashboard vào `DB_URL`, giữ cổng `5432` và `sslmode=require`. Điền username hiển thị và mật khẩu của database vào `DB_USERNAME`, `DB_PASSWORD`. Giữ mật khẩu trong `backend/.env` hoặc trong biến môi trường của tiến trình. Chỉ chia sẻ các tệp mẫu `.env.example`. [Hướng dẫn kết nối PostgreSQL của Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)

## Chạy và kiểm tra Backend trên Windows

Chạy từ `backend` để Spring Boot tự nạp `.env` trong thư mục này. Khi chạy bằng IDE, đặt working directory là `backend`.

```powershell
.\mvnw.cmd spring-boot:run
```

Mở terminal khác để gọi endpoint health.

```powershell
Invoke-RestMethod http://localhost:8080/actuator/health | ConvertTo-Json -Compress
```

Khi ứng dụng và PostgreSQL đều sẵn sàng, Actuator trả HTTP `200` với `{"status":"UP"}`. Nếu ứng dụng đang chạy và PostgreSQL mất kết nối, Actuator có thể trả HTTP `503` với `{"status":"DOWN"}`. Endpoint cũ `/api/health` chỉ xác nhận ứng dụng đang phản hồi.

Chạy build và test mặc định bằng `.\mvnw.cmd clean package`. Test mặc định chạy độc lập với Supabase. Sau khi điền cấu hình thật, dùng lệnh dưới đây từ `backend` để chạy test kết nối chỉ đọc `SELECT 1`.

```powershell
$env:TRIPMIND_RUN_DB_TEST = 'true'
try {
    .\mvnw.cmd '-Dtest=SupabaseConnectionTest' test
} finally {
    Remove-Item Env:TRIPMIND_RUN_DB_TEST
}
```

## Chạy Frontend User

```powershell
cd frontend-user
npm.cmd ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run web
```

`npm.cmd start` mở Expo để quét QR bằng Expo Go hỗ trợ SDK 58. Dùng `npm.cmd run android` với Android Emulator hoặc `npm run ios` trên macOS có iOS Simulator. [Hướng dẫn Frontend User](frontend-user/README.md)

Chọn giá trị `EXPO_PUBLIC_API_URL` theo thiết bị trong `frontend-user/.env.local` rồi khởi động lại Expo.

- Web trên máy chạy backend dùng `http://localhost:8080`.
- Android Emulator thường dùng `http://10.0.2.2:8080`.
- Điện thoại thật dùng IPv4 của máy chạy backend, ví dụ `http://192.168.1.10:8080`, hoặc URL backend đã triển khai. Kết nối cả hai thiết bị vào cùng mạng khi dùng IPv4 nội bộ và cho phép cổng `8080` đi qua tường lửa trên mạng riêng. Có thể dùng `ipconfig` để xem IPv4. Biến `EXPO_PUBLIC_*` nằm trong bundle và chỉ dùng cho giá trị công khai.

Nếu mở Expo Web qua IP LAN hoặc cổng khác, thêm đúng origin của **trang web** vào `CORS_ALLOWED_ORIGINS` trong `backend/.env`, ngăn cách bằng dấu phẩy, rồi khởi động lại backend. Mặc định cho phép `http://localhost:8081` và `http://127.0.0.1:8081`. Chọn **Kiểm tra kết nối** trên màn hình TripMind để gọi Actuator. Dùng `npm.cmd run typecheck` để kiểm tra TypeScript và `npm.cmd run build` để xuất Web ra `frontend-user/dist`.

Bản đồ đọc `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` từ `frontend-user/.env.local`. Dùng khóa bản đồ riêng, giới hạn theo origin hoặc referrer trong Geoapify và khởi động lại Expo sau khi thay đổi. Backend dùng `GEOAPIFY_API_KEY` cho tìm kiếm và định tuyến. Trên Expo Go, bản đồ chạy trong WebView. Khóa bản đồ cần cho phép yêu cầu từ môi trường WebView để tải được tile.

Khi host bản build Web từ `frontend-user/dist`, cấu hình máy chủ trả `index.html` cho các đường dẫn trang của Expo Router để mở trực tiếp và tải lại trang chi tiết.

## Database dùng chung

Runtime dùng `ddl-auto=none` mặc định, `spring.sql.init.mode=never` và `spring.flyway.enabled=false`. Flyway chạy qua lệnh Maven riêng sau khi có phê duyệt. Sau khi áp dụng migration, profile `schema-validate` chuyển Hibernate sang `validate`. [Quy trình migration](docs/database/migration-strategy.md) · [Hợp đồng dữ liệu Admin](docs/database/admin-data-contract.md)

## Làm việc nhóm với Git

```bash
git switch -c feat/ten-cong-viec
git add <cac-file-can-commit>
git commit -m "feat: mo ta thay doi"
git push -u origin feat/ten-cong-viec
```

Tạo Pull Request để thành viên còn lại review trước khi merge. Thống nhất phân chia backend/frontend và quy ước nhánh trong nhóm. Không commit file môi trường, mật khẩu, token hoặc API key.

## Tài liệu

Thư mục [docs/](docs/) lưu tổng quan dự án, kiến trúc, thiết kế dữ liệu và API Contract dự thảo. [Tổng quan](docs/project-overview.md) · [Kiến trúc](docs/system-architecture.md) · [API Contract](docs/api-documentation.md)

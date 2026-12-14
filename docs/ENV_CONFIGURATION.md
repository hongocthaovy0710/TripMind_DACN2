# Kiểm tra biến môi trường

Giá trị secret không được ghi vào báo cáo. `.env` đã xác minh ở mức configured; `backend/.env.runtime` không đọc được trong sandbox và không được kiểm tra.

| Biến | Nơi dùng | Trạng thái local | Hành động |
|---|---|---|---|
| `DB_URL` | `application.properties` datasource | Đã cấu hình; kết nối thành công | JDBC URL Session Pooler, TLS `sslmode=require`. |
| `DB_USERNAME`, `DB_PASSWORD` | Datasource | Đã cấu hình; kết nối thành công | Không chia sẻ giá trị qua chat. |
| `TRIPMIND_RUNTIME_DB_URL`, `_USERNAME`, `_PASSWORD` | Profile `supabase-runtime`, `.env.runtime` | BLOCKED: file bị sandbox chặn đọc | Chỉ kiểm tra thủ công trong máy cá nhân; không gửi giá trị. Chạy profile runtime khi cấu hình đúng. |
| `JWT_SECRET` | `TokenService` | Đã tạo secret Base64 mới và backend khởi động | Không chia sẻ giá trị qua chat. |
| `JWT_ACCESS_TOKEN_SECONDS`, `JWT_REFRESH_TOKEN_SECONDS`, `PASSWORD_RESET_TOKEN_SECONDS` | Auth config | Optional, có default | Không cần đổi để xử lý network hiện tại. |
| `CORS_ALLOWED_ORIGINS` | `CorsConfig` | Được khai báo | Đảm bảo gồm origin chính xác của frontend, hiện `http://localhost:8081`; không thêm wildcard với credentials. |
| `EXPO_PUBLIC_API_URL` | `frontend-user/src/services/api.ts` | Đã cấu hình thành `http://localhost:8080` | Đúng khi frontend/backend chạy cùng máy. Emulator dùng `10.0.2.2`; điện thoại dùng IPv4 host. |
| `GEOAPIFY_ENABLED` | Geoapify backend | Đã bật, đã live test autocomplete/details | Theo dõi quota và giới hạn. |
| `GEOAPIFY_API_KEY` | Geoapify backend | Đã cấu hình (không hiển thị) | Giữ trong backend env secret store. |
| `EXPO_PUBLIC_GEOAPIFY_MAP_KEY` | Bản đồ phía client | Có thể chưa cấu hình | Tile map cần public key giới hạn referrer; không dùng service key. |
| `AI_PLANNER_ENABLED` | Gemini planner | Đã bật, đã tạo proposal Tokyo/Paris live | Theo dõi quota/rate limit. Người dùng xác nhận Free, chưa gắn billing. |
| `GEMINI_API_KEY` | Gemini backend | Đã cấu hình (không hiển thị) | Giữ phía backend, tuyệt đối không đưa vào `EXPO_PUBLIC_*`. |
| `GEMINI_MODEL` | Gemini backend | Có giá trị cấu hình; proposal đã live thành công | Không tự đổi model/billing. |
| `GEMINI_TIMEOUT` | Gemini backend | Optional | Có default. |
| `SMTP_HOST`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `EMAIL_FROM` | SMTP notification | Chưa cấu hình sender đã xác minh | Cấu hình provider nếu muốn email thực sự được giao; không đưa credential vào chat/frontend. |
| `SMTP_PORT`, `APP_WEB_URL` | SMTP/auth redirect | Có giá trị/default | Kiểm tra URL khi triển khai, không liên quan lỗi API local. |

## An toàn secret

- `.gitignore` loại `.env`, `.env.*` và cho phép lại `.env.example`.
- Git track các file `.env.example`; không phát hiện `.env` hoặc `.env.runtime` trong danh sách file được track.
- Không in giá trị credential, JWT, mail password hoặc API key.
- Không có bằng chứng trong lần kiểm tra này về secret được commit; chưa chạy secret scanner chuyên dụng.

## Lưu ý encoding

`backend/.env` phải là UTF-8 **không BOM**. Sau lần ghi file bằng Windows PowerShell `Set-Content -Encoding utf8`, dấu BOM làm sai key đầu tiên `DB_URL`; đã loại BOM và xác nhận backend kết nối DB.

Mô tả email provider, template, endpoint xác nhận chuyến đi và migration còn cần duyệt: [EMAIL_NOTIFICATION_ANALYSIS.md](EMAIL_NOTIFICATION_ANALYSIS.md). Không có email thật gửi trong lượt này.

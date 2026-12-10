# Frontend User

Ứng dụng TripMind dùng React Native, Expo SDK 58, TypeScript, Expo Router và Axios. Trang chủ, khám phá và giới thiệu AI có thể mở khi chưa đăng nhập. Các trang chuyến đi và tài khoản yêu cầu đăng nhập.

```powershell
npm.cmd ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run web -- --localhost --port 8081
```

`EXPO_PUBLIC_API_URL` mặc định là `http://localhost:8080`. Dùng `npm.cmd run typecheck` và `npm.cmd run build` để kiểm tra TypeScript và xuất Web.

Font Be Vietnam Pro dùng chung cho nội dung, điều hướng và biểu mẫu. Playfair Display Italic dùng cho điểm nhấn editorial. Homepage tải từng mục dữ liệu qua API riêng để một lỗi mạng chỉ ảnh hưởng tới mục tương ứng.

Khi triển khai thư mục `dist`, cấu hình máy chủ phục vụ `index.html` cho URL ứng dụng như `/trips/abc` và phục vụ trực tiếp các tệp tĩnh. Hero dùng hai ảnh minh họa Hà Giang tạo bằng ImageGen, phần AI Planner dùng ảnh minh họa Tràng An từ Phase 04. Xem `/photo-credits` để biết tác giả và giấy phép từng ảnh chụp trong danh mục. Font Be Vietnam Pro và Playfair Display dùng giấy phép OFL đi kèm các gói font.

<details>
<summary>Prompt tạo ảnh hero Phase 05 bằng ImageGen tích hợp</summary>

> Horizontal 16:9 high-end editorial full-screen photograph for Vietnamese travel magazine website. A Vietnamese mountain road and layered Hà Giang karst ridges in soft amber morning fog, analog realistic photography, desaturated olive and cream. Rightmost third: a small lone backpacker in warm rust orange and olive looks away from camera over textured ridges, wild grasses and switchback road, safely standing off the road. Intentional composition: entire left 48 percent from top to bottom is very pale bright warm ivory atmospheric mist with faint soft mountain silhouettes and almost no contrast, to host very dark overlaid text. Top 12 percent across entire image is pale continuous sky for a dark web navigation. One continuous photographic scene, natural fog blends left into scenic right. No text, logos, UI, framing, labels or watermark.

> Vertical 9:16 photorealistic luxury editorial travel photograph of Hà Giang inspired mountains, mist, muted olive ridges and switchback road at soft dawn. Top 58 percent of frame is uniformly bright natural warm ivory dawn fog with the faintest mountains and clean negative space for dark overlaid headline and header. All contrast and landscape texture concentrated in bottom third, a lone backpacker in rust-colored jacket and olive backpack very small at lower right looking over the valley. Warm natural editorial grade, subdued realistic photograph. No text, symbols, UI, logos, frames or watermark.

</details>

<details>
<summary>Prompt tạo ảnh Tràng An bằng ImageGen tích hợp</summary>

> Use case: photorealistic-natural. Asset type: full-width website hero for a premium Vietnamese travel planner, wide 2.4:1 editorial landscape. Tràng An and Tam Cốc inspired northern Vietnam limestone karst peaks, winding jade river through lush rice fields, tranquil atmospheric mist and warm golden daylight. High-end real editorial travel photograph, natural film-like colors, foreground textures, distant layered mountains, minute sampan far away if present. Compose the striking river curves and prominent sunlit scenic details in center-right, with darker low-contrast leafy mountain shadows filling the left third to keep white interface text legible. The central crop should still read nicely on a phone. Full bleed photograph. No typography, symbols, graphics, frames, watermark or branding.

</details>

Trên iPhone, cập nhật Expo Go lên bản hỗ trợ SDK 58 và kết nối cùng mạng với máy phát triển. Thay `192.168.1.10` bằng IPv4 thực tế của máy chạy backend, hoặc dùng URL backend đã triển khai. Đặt biến trong PowerShell để dùng riêng cho phiên chạy này.

```powershell
$env:EXPO_PUBLIC_API_URL = 'http://192.168.1.10:8080'
npm.cmd start -- --go --lan
```

Quét mã QR bằng Camera và mở trong Expo Go. Nếu Expo yêu cầu đăng nhập, dùng cùng tài khoản trong Expo Go và `npx.cmd expo login`. Xem [README gốc](../README.md) để biết cấu hình thiết bị và CORS, và [lịch sử phiên bản Expo Go trên App Store](https://apps.apple.com/vn/app/expo-go/id982107779) để kiểm tra bản iPhone.

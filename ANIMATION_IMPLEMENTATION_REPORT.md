# Animation implementation report

## Homepage carousel

- Tự chuyển slide sau 7 giây.
- Crossfade 900 ms; Ken Burns zoom từ 1.0 lên 1.055 trong một chu kỳ.
- Dừng timer/zoom khi người dùng pause, tab document bị ẩn hoặc hệ thống bật reduced motion.
- Chuyển slide trực tiếp khi reduced motion bật.
- Chỉ ảnh kế tiếp được preload; các ảnh khác được tải khi tới lượt.

## Seasonal gallery

- Khi đổi tháng, danh sách được mount lại và fade từ 0 lên 1 trong 260 ms.
- Tháng mặc định lấy theo giờ `Asia/Ho_Chi_Minh`.

## Shared interactions

- `Control` trên Web có transition 160 ms cho màu nền, transform, shadow và viền. Focus outline/accessibility được giữ.

## Verification

Typecheck PASS, Expo Web export PASS. Reduced motion và hiệu ứng trong browser chưa được nhìn trực tiếp trong phiên vì browser host không khả dụng.

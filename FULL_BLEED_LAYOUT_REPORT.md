# Full-bleed layout report

Các hero là phần tử nền full-width ở cấp page. Nội dung văn bản/điều khiển được căn giữa bằng `ResponsiveContainer` để giữ chiều dài dòng và lề phù hợp.

| Route | Banner / hero |
|---|---|
| `/` | Carousel ảnh toàn viewport, header trong suốt và đổi nền khi cuộn |
| `/explore` | Banner Tràng An tràn chiều ngang; công cụ tìm kiếm ở phần content |
| `/ai-planner` | Banner ảnh editorial; Wizard ở vùng content |
| `/weather` | Banner editorial; dự báo nằm trong content |
| `/trips` | Hero ảnh cho chuyến đi của người dùng; filters/danh sách trong content |
| `/trips/[id]` | Ảnh cover và phần đầu trip tràn chiều ngang; tabs/nội dung trong content |
| `/hotels` và `/restaurants` | Banner giới thiệu tra cứu; input/kết quả trong content |

Các trang chưa có trong danh sách trên vẫn giữ layout hiện tại. Full-bleed ở đây chỉ áp dụng cho cấu trúc nền/ảnh; không thay đổi route, dữ liệu, hay quyền truy cập.

Kiểm tra code và typecheck PASS. Chưa xác nhận trực quan bằng screenshot vì browser host không khả dụng.

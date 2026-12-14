# TripMind — checklist sẵn sàng demo

Cập nhật: 14/12/2026  
Trạng thái: **Frontend build ổn định; demo end-to-end còn blocker cần xử lý.**

## Đã kiểm tra

- [x] Frontend TypeScript typecheck.
- [x] Expo Web export.
- [x] 7 weather unit tests.
- [x] Backend Maven suite: 23 pass, 27 database integration tests skipped, 0 failures/errors.
- [x] Backend GET health, featured, suggested, seasonal: HTTP 200; current response counts 6 featured, 6 suggested, 3 seasonal.
- [x] Trang chủ đang chạy mở được trên Brave desktop.
- [x] Home hero hiển thị hai slide Tràng An và Vịnh Hạ Long, attribution, tìm kiếm và nút chuyển/tạm dừng.
- [x] Mũi tên coverflow đổi điểm đến ở vị trí trung tâm.
- [x] Gallery mùa tháng 12 hiện 3 mục thật và trải theo chiều rộng, không tạo dữ liệu trùng.
- [x] Ngân sách Planner là tổng chuyến tùy chọn do người dùng tự nhập; không có mức mặc định/preset.
- [x] Font Playfair đã bỏ; font ứng dụng Be Vietnam Pro hiển thị trên Home desktop.
- [x] Không migration, không ghi database, không tạo account/trip, không gửi email.

## Chưa qua hoặc bị chặn

- [ ] Geoapify: trang chi tiết chuyến đi nhận thông báo rate limit ở đề xuất khách sạn/nhà hàng.
- [ ] Gemini: chưa chạy request trực tiếp trong session người dùng và chưa xác nhận lịch trình được tạo thực.
- [ ] Save/reload trip: chưa ghi test trip hoặc kiểm tra ownership/runtime grants với DB.
- [ ] Migration V005.3: còn pending; email notifications phải để tắt.
- [ ] Weather live: Open-Meteo unit tests pass nhưng chưa xác nhận response live trong lượt này.
- [ ] Mobile và các route Explore, Planner, Weather, Trips, Trip Detail chưa được audit trực quan đầy đủ.
- [ ] 27 database integration tests cần PostgreSQL/Supabase đã bị skip; kết quả này không thay thế kiểm tra runtime DB.

## Kịch bản demo an toàn hiện tại

1. Mở Home; chuyển qua hai hero slide và dùng mũi tên carousel điểm đến.
2. Mở Explore để trình bày luồng tìm kiếm; nếu Geoapify bị giới hạn, nói rõ nhà cung cấp đang rate-limit và không trình bày kết quả cũ như kết quả live.
3. Mở AI Planner để trình bày tùy chọn ngày, sở thích, phương tiện và nhập tổng ngân sách VND. Chỉ tuyên bố tạo/lưu AI khi đã tự kiểm tra live trên tài khoản test.
4. Mở Weather để trình bày giao diện; chưa khẳng định dữ liệu live cho đến khi xác nhận request thành công.
5. Mở My Trips/Trip Detail để trình bày giao diện; dữ liệu account hiện tại là dữ liệu người dùng, tránh sửa hoặc xóa trong demo.

## Trước khi demo đầy đủ

- [ ] Cấp inbox test cụ thể nếu muốn chạy registration/email test; giữ tối đa một trip test đã được cho phép.
- [ ] Xác nhận trạng thái V005.3 và runtime grants trước khi kiểm thử email hoặc lưu trip.
- [ ] Chạy lại Backend sau bản build mới; sau đó kiểm tra Gemini, Geoapify và Open-Meteo bằng request tối thiểu.
- [ ] Xác nhận reload My Trips và mở lại chi tiết cùng một trip test.
- [ ] Thử các route trên kích thước mobile và kiểm tra console.

Xem `FINAL_FUNCTIONAL_REPORT.md` và `docs/TRIPMIND_UPGRADE_TODO.md` để biết giới hạn chi tiết.

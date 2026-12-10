# Phase 08.1 · Đối chiếu tọa độ danh mục

Đọc TripMind-DEV (`…qroprr`) trong transaction chỉ đọc. Kiểm tra 12 địa điểm `PUBLISHED` loại `ATTRACTION`, gồm 8 danh mục `NATURE` và 4 danh mục `CULTURE`. Cả 12 bản ghi có khu vực, địa chỉ và cặp tọa độ đều trống. Tọa độ đề xuất làm tròn theo kiểu `numeric(9,6)` đang dùng trong `tripmind.places`.

## Địa điểm

| Địa điểm và khu vực | Latitude | Longitude | Nguồn và mức xác minh |
| --- | ---: | ---: | --- |
| Bãi Sao · Phú Quốc | 10.052473 | 104.035193 | Geoapify/OSM xác nhận đúng tên và loại `beach`. Mốc trên bãi tắm, không xác định lối vào. [Cổng du lịch Phú Quốc](https://dulich.phuquoc.gov.vn/vi/baisao) |
| Biển Mỹ Khê · Đà Nẵng | 16.075625 | 108.246878 | Geoapify/OSM xác nhận bãi biển ở An Hải. Kết quả trùng tên tại Tịnh Khê được loại. Mốc trên bãi tắm. [Cổng du lịch Đà Nẵng](https://danangfantasticity.com/en/best-beaches-da-nang) |
| Bãi biển Nha Trang · Nha Trang | 12.236305 | 109.197912 | Geoapify/OSM trả đối tượng loại `beach` trên đường Trần Phú với tên ngắn Nha Trang. Mốc của bãi tắm dọc Trần Phú. [UBND phường Nha Trang](https://nhatrang.khanhhoa.gov.vn/tin-bai/diem-den/ve-dep-bai-bien-tran-phu-nha-trang-1637) |
| Đại Nội Huế · Huế | 16.467684 | 107.579080 | Geoapify/OSM phân loại Ngọ Môn là cổng thành. Tên phường Phú Xuân và tọa độ khớp cổng phía nam Hoàng thành. Dùng cổng Ngọ Môn làm mốc đến Đại Nội. [Bộ VHTTDL](https://bvhttdl.gov.vn/khai-truong-khong-gian-ngo-mon-phuc-vu-du-lich-2021010121262841.htm) · [Tuyến tham quan Đại Nội](https://tuongtac.hue.gov.vn/phan-anh/gop-y-de-xuat-cho-du-lich-ve-quan-dai-noi-hue-a10014.html) |
| Phố cổ Hội An · Hội An | 15.877117 | 108.326023 | Geoapify/OSM xác nhận Chùa Cầu là cầu đi bộ tại Hội An. Dùng điểm ghé Chùa Cầu được nêu trong lịch trình mẫu làm mốc. [Cục Du lịch Quốc gia](https://vietnam.travel/things-to-do/historic-hoi-an-melting-pot-of-cultures/) |
| Tràng An · Ninh Bình | 20.252686 | 105.918077 | Geoapify/OSM xác nhận công trình du lịch gần bến xuất phát tuyến 1–3. Dùng khu đón khách của bến ở khu sinh thái. [Sở Du lịch Ninh Bình](https://sodulich.ninhbinh.gov.vn/vi/doanh-nghiep-lu-hanh/bai-thuyet-minh-tuyen-du-lich-ben-thuyen-trang-an-den-trinh-den-suoi-tien-hanh-cung-vu-lam-175.html) · [Đối chiếu đối tượng OSM của bến](https://www.openstreetmap.org/way/474685617) |
| Cao nguyên đá Đồng Văn · Đồng Văn, Hà Giang | — | — | Chưa có điểm dừng được xác nhận. Kết quả gần tên dẫn đến vườn quốc gia Du Già, trong khi bản ghi mô tả cả cao nguyên. |
| Địa đạo Củ Chi · Củ Chi, TP.HCM | — | — | Bến Đình và Bến Dược là hai khu tham quan riêng. Dữ liệu hiện tại chưa chỉ định khu nào. [Công báo TP.HCM](https://congbao.hochiminhcity.gov.vn/DKC.MFiles.CB/VanBan/File/40407?cbid=cbid&ngaybanhanh=29-08-2014) |
| Hồ Hoàn Kiếm · Hà Nội | — | — | Geoapify/OSM trả điểm trên đối tượng mặt nước. Hoạt động đi bộ quanh hồ cần chọn mốc ở bờ. [Du lịch Việt Nam](https://vietnam.travel/things-to-do/greg-normans-tour-old-quarter/) |
| Hồ Xuân Hương · Đà Lạt | — | — | Geoapify trả điểm trên hồ. Chưa xác nhận mốc xuất phát cho hoạt động đi bộ quanh bờ. |
| Thung lũng Mường Hoa · Sa Pa | — | — | Geocoding trả các địa danh hành chính Sa Pa/Sa Pả. Chưa xác nhận đầu đường đi bộ hoặc bản làng cụ thể. |
| Vịnh Hạ Long · Hạ Long | — | — | Geoapify trả tọa độ mặt vịnh. Điểm đến bằng đường bộ cần cảng khởi hành đã xác định. [UNESCO](https://whc.unesco.org/en/list/672/) |

Geoapify cho phép lưu kết quả Geocoding khi giữ attribution của nguồn. Cặp tọa độ lấy từ đối tượng Geoapify dẫn nguồn OpenStreetMap. Trang chi tiết dùng nhãn mốc và ghi nguồn Geoapify/OSM khi cặp tọa độ khớp đúng dữ liệu duyệt. [Điều kiện lưu kết quả Geocoding](https://www.geoapify.com/geocoding-api/) · [Điều khoản ghi nguồn](https://www.geoapify.com/terms-and-conditions/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)

## Lịch trình mẫu

| Lịch trình | Hoạt động | Có `place_id` | Có thể dùng mốc sau đợt này | Còn thiếu vị trí cụ thể |
| --- | ---: | ---: | ---: | ---: |
| Đà Lạt cuối tuần | 4 | 1 | 0 | 4 |
| Đà Nẵng ba ngày | 6 | 1 | 1 | 5 |
| Hà Giang bốn ngày | 8 | 1 | 0 | 8 |
| Hà Nội cuối tuần | 4 | 1 | 0 | 4 |
| Hội An một ngày | 2 | 1 | 1 | 1 |
| Huế hai ngày | 4 | 1 | 1 | 3 |
| Ninh Bình hai ngày | 4 | 1 | 1 | 3 |
| Phú Quốc ba ngày | 6 | 1 | 1 | 5 |
| **Tổng** | **38** | **8** | **5** | **33** |

30 hoạt động chưa có `place_id`. Các mục có tên rõ như Ngũ Hành Sơn, Văn Miếu, chùa Thiên Mụ và Dinh Cậu cần bản ghi địa điểm riêng. Các mục như ẩm thực ven biển hoặc dạo dọc sông cần mốc do Admin chọn. Ba hoạt động đã liên kết nhưng vẫn thiếu mốc là đi bộ quanh Hồ Xuân Hương, đi bộ quanh Hồ Hoàn Kiếm và khám phá cao nguyên đá Đồng Văn.

**Các mục còn thiếu theo ngày và vị trí trong ngày**

- **Đà Lạt** · 1.1 Hồ Xuân Hương, 1.2 chợ Đà Lạt, 2.1 Hồ Tuyền Lâm, 2.2 Thiền viện Trúc Lâm.
- **Đà Nẵng** · 1.2 ẩm thực ven biển, 2.1 Ngũ Hành Sơn, 2.2 làng đá Non Nước, 3.1 bờ sông Hàn, 3.2 trung tâm thành phố.
- **Hà Giang** · 1.1 Cổng trời Quản Bạ, 1.2 điểm ngắm Núi Đôi, 2.1 cao nguyên đá Đồng Văn, 2.2 phố cổ Đồng Văn, 3.1 điểm dừng ngắm sông Nho Quế, 3.2 Mèo Vạc, 4.1 Du Già, 4.2 trung tâm Hà Giang.
- **Hà Nội** · 1.1 Hồ Hoàn Kiếm, 1.2 các phố nghề, 2.1 Văn Miếu – Quốc Tử Giám, 2.2 bảo tàng chưa chọn.
- **Hội An** · 1.2 dạo sông Hoài và tìm hiểu nghề thủ công.
- **Huế** · 1.2 dạo ngoài Kinh thành, 2.1 chùa Thiên Mụ, 2.2 ven sông Hương.
- **Ninh Bình** · 1.2 ngắm cảnh ven sông, 2.1 Cố đô Hoa Lư, 2.2 các đền thờ trong khu di tích.
- **Phú Quốc** · 1.2 An Thới, 2.1 Dinh Cậu, 2.2 chợ đêm Phú Quốc, 3.1 Hàm Ninh, 3.2 ẩm thực biển.

## Cập nhật và phục hồi

- Bản sao lưu chỉ đọc ngoài Git gồm `places-before.csv`, `templates-before.csv` và checksum SHA-256. Phạm vi gồm danh mục công khai, dữ liệu mẫu và hai cột cần khôi phục.
- [Script cập nhật](operations/phase08.1-apply-coordinates.sql) chỉ ghi hai cột tọa độ của sáu bản ghi khớp dữ liệu đã rà. Transaction hủy toàn bộ nếu địa chỉ, tọa độ cũ hoặc nhận dạng địa điểm đã thay đổi.
- [Script phục hồi](operations/phase08.1-restore-coordinates.sql) khôi phục cặp `NULL` ban đầu và yêu cầu cả sáu cặp hiện tại khớp với đợt cập nhật.
- PostgreSQL 17.5 biệt lập đã chạy cập nhật và phục hồi thành công. Sáu cặp được cập nhật, năm hoạt động có tọa độ qua liên kết, và các trường còn lại cùng 38 bản ghi hoạt động trùng bản trước thử nghiệm. Ghi lại lần hai, cập nhật sau khi Admin sửa địa chỉ và phục hồi sau khi một cặp tọa độ bị chỉnh đều hủy toàn bộ transaction.
- Trước khi áp dụng, cần người dùng xác nhận, đọc lại database đích và đối chiếu sáu bản ghi với bản sao lưu mới nhất. Sau khi áp dụng, kiểm tra trang chi tiết, marker và một tuyến có điểm nội bộ qua Routing API.

## Kiểm tra trước Phase 09 · 30/11/2026

Kết quả đọc lại TripMind-DEV khớp checksum của hai tệp sao lưu ngày 29/11. Danh mục vẫn có 0/12 địa điểm với tọa độ và 0/38 hoạt động mẫu có tọa độ qua liên kết.

Các điểm dưới đây khớp qua Geoapify Geocoding và Place Details. Chúng là ứng viên cho điểm dừng riêng. Việc gắn chúng vào vị trí hiện tại của lịch trình cần quyết định của Admin. Nguồn tọa độ [Geoapify](https://www.geoapify.com/) · [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

| Địa điểm hiện có | Điểm dừng cụ thể | Latitude | Longitude | Đối tượng nguồn |
| --- | --- | ---: | ---: | --- |
| Cao nguyên đá Đồng Văn | Pháo đài Đồn Cao | 23.280245 | 105.361647 | [OSM](https://www.openstreetmap.org/node/4333176791) · [UBND xã Đồng Văn](https://dongvan.tuyenquang.gov.vn/vi/tin-bai/doan-cong-tac-ban-quan-ly-cong-vien-dia-chat-toan-cau-unesco-cao-nguyen-da-dong-van-kiem-tra-cong-tac-chuan-bi-phuc-vu-tai-danh-gia-tai-xa-dong-van?id=240908&type=NEWS) |
| Cao nguyên đá Đồng Văn | Chợ Cổ Đồng Văn | 23.278837 | 105.361405 | [OSM](https://www.openstreetmap.org/way/854829776) |
| Địa đạo Củ Chi | Địa đạo Bến Đình | 11.061413 | 106.527646 | [OSM](https://www.openstreetmap.org/way/207074801) |
| Địa đạo Củ Chi | Địa đạo Bến Dược | 11.143253 | 106.463211 | [OSM](https://www.openstreetmap.org/node/4171787601) |
| Hồ Hoàn Kiếm | Cầu Thê Húc, mốc đi bộ | 21.030769 | 105.852782 | [OSM](https://www.openstreetmap.org/way/9566542) |
| Hồ Xuân Hương | Quảng trường Lâm Viên, mốc gần bờ hồ | 11.938841 | 108.445013 | [OSM](https://www.openstreetmap.org/way/1303837487) · [Cơ sở dữ liệu ngành Du lịch](https://csdl.vietnamtourism.gov.vn/vcgt/?item=279) |
| Thung lũng Mường Hoa | Cầu Mây, mốc trên đường đi bộ | 22.294467 | 103.904804 | [OSM](https://www.openstreetmap.org/way/252717564) |
| Vịnh Hạ Long | Cảng tàu khách quốc tế Hạ Long, Bãi Cháy | 20.953643 | 107.055455 | [OSM](https://www.openstreetmap.org/node/14053384506) · [Sở Du lịch Quảng Ninh](https://dulich.quangninh.gov.vn/Trang/ChiTietTinTuc.aspx?nid=6039) |

Bãi đá cổ Sa Pa vẫn cần xác minh điểm đến qua dữ liệu bản đồ. Với Vịnh Hạ Long, chọn cảng theo vé hoặc lịch tàu vì Bãi Cháy và Tuần Châu là hai đầu mối khác nhau. Với Địa đạo Củ Chi, chọn Bến Đình hoặc Bến Dược theo lịch tham quan. [Du lịch số Quảng Ninh](https://dulichso.quangninh.gov.vn/article/tuan-chau-hay-cang-tau-khach-quoc-te-ha-long-dung-den-nham-cang-fce)

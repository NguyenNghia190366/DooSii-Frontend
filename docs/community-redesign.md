# Cộng đồng — Banner và bố cục rộng

18/11/2026.

Bản banner social được chốt sau đó: xem [community-social-banner.md](community-social-banner.md). Mô tả banner tem vải dưới đây ghi lại lần chỉnh bố cục đầu tiên.

- Bỏ `max-w-5xl` của bảng tin, cho trang dùng toàn bộ vùng nội dung bên cạnh sidebar. Padding co giãn theo viewport; không giới hạn workspace ở 1500px riêng cho route cộng đồng.
- Banner dùng Sigmar, nền denim nhạt và viền khâu, thông điệp “Cùng gu, cùng chuyện.”, các tấm vải/tem gợi chia sẻ phong cách và PASS. Chi tiết là CSS/SVG và icon; không giả bài đăng, người dùng hay số liệu.
- Gỡ khung h1 lồng bên trong banner do CSS chung. Các override chỉ nhắm community hero và card, không thay quy tắc tiêu đề các trang khác.
- Lưới dựa trên chiều rộng container: 3 cột từ 1160px, 2 cột ở vùng vừa và 1 cột dưới 620px. Banner chuyển sang một cột ở vùng hẹp. Làm nhẹ đường viền tương tác trong thẻ bài.
- `CommunityFeedCards` dùng lại cùng nội dung, media, liên kết quay về bộ lọc/vị trí, tương tác và key bài như trước. API, phân trang, quyền đăng bài và xử lý dữ liệu không đổi.

## Kiểm chứng

- Lint/build và 190 kiểm tra FE đạt; SSR cộng đồng hiện có đạt (role, loại bài, media, quyền shop và trạng thái bán). Build vẫn có cảnh báo bundle lớn hiện có.
- GET public từ BE local trả 3 bài thật; không seed/sửa DB. Trang chạy `/community` tải đúng dữ liệu, chọn Basic trả 1 bài; Gần bạn hiện trạng thái chọn vị trí và form hiện có. Không yêu cầu quyền định vị, không thử gửi bài/thích/báo cáo.
- Bản preview CasualUser render chính `CommunityHero`, `CommunityFeedCards` và layout role, dùng tên mẫu Nguyễn văn B và dữ liệu API công khai. Không tạo hoặc thay phiên đăng nhập. Ảnh preview không phải bằng chứng nghiệm thu đăng nhập/tương tác có xác thực.
- Ở viewport 1920px: vùng bảng tin khoảng 1585px (thay giới hạn cũ 1024px), 3 cột. 1440px: vùng 1125px, 2 cột. 390px: 1 cột, không tràn ngang. Đã kiểm tra trực quan banner và thẻ bài ở các cỡ trên.

Ảnh: `community-redesign-desktop.jpg`, `community-redesign-mobile.jpg`. Dữ liệu bài PASS kiểm thử xuất hiện trong ảnh là bài đã có sẵn trong DB, giữ nguyên nội dung/ảnh/giá do API trả về.

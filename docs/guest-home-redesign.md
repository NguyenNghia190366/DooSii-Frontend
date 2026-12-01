# Trang khách — Denim & Paper

Triển khai 18/11/2026 theo mockup đã được chọn.

- Header ngang, hero ảnh ghép, 3 lối khám phá, sản phẩm shop, bản đồ/cộng đồng và lời mời đăng ký. Xanh denim `#183c55`, chữ `#163b58`, nền kem `#f7f3e9`, viền khâu `#c7ad7c`, Noto Serif/Inter.
- GuestLayout dùng khi chưa đăng nhập, đồng bộ header/footer các trang công khai. Layout của tài khoản đã đăng nhập vẫn qua nhánh hiện có.
- `Món hay đang chờ bạn` gọi `GET /api/products?page=1&pageSize=4&sort=newest` qua public API và adapter hiện có. BE chỉ trả món AVAILABLE, công khai, shop hoạt động/chủ Shop/KYC được duyệt. Không dùng PASS, dữ liệu trong store mock hoặc sản phẩm tĩnh để lấp thẻ.
- Giá lấy trực tiếp từ BE (đã là giá web), không cộng lại 2,5% ở FE. Ảnh/tên/shop/link lấy cùng DTO. Thiếu ảnh có trạng thái rõ; lỗi API có thử lại; không có sản phẩm có trạng thái trống.
- Một sản phẩm dùng thẻ spotlight; nhiều sản phẩm dùng lưới tối đa 4. `Xem tất cả` dẫn tới `/discover`, dùng lại danh mục có tìm kiếm/bộ lọc/phân trang. Bookmark bộ lọc ở URL trang chủ cũ chuyển sang `/discover` giữ query.
- Hero là ảnh minh họa được tạo riêng theo mockup, lưu trong `src/img/guest-hero-collage.png`. Khu bản đồ là minh họa dẫn tới bản đồ thật; khu cộng đồng là lối vào, không giả danh bài đăng/người dùng hay số liệu.

## Kiểm tra

- `npm test`: 190/190 đạt; lint và production build đạt. Cảnh báo bundle lớn hơn 500 kB hiện có.
- API local và trình duyệt cùng ghi nhận một sản phẩm đủ điều kiện: ID 1462, “ÁO Tshirt đỏ”, shop LoidFor (ID 15), 205.000đ. Không seed hoặc thay DB.
- Click từ trang chủ mở đúng chi tiết và cùng giá; danh mục `/discover` có bộ lọc, tìm không khớp trả 0 sản phẩm.
- Desktop và mobile 390×844 được kiểm tra trực quan. Mobile `scrollWidth === clientWidth === 390`, không có ảnh lỗi.
- Không sửa BE, migration, luồng thanh toán hoặc dữ liệu tài khoản. Server Vite phục vụ bản mới tại `http://127.0.0.1:5173/` trong phiên làm việc.

![Desktop](guest-home-desktop.jpg)

![Mobile](guest-home-mobile.jpg)

# Banner CasualUser

18/11/2026: Banner thành viên và trang khách dùng chung `DiscoveryHero` để đồng bộ ảnh, viền khâu, màu và CTA.

- CasualUser/CasualSeller giữ lời chào từ `currentUser.fullname`, có fallback “bạn”, cùng nhãn THÀNH VIÊN. Không hard-code tên trong app.
- Tiêu đề Sigmar, tên tự xuống dòng; container query chuyển một cột khi chiều rộng thực tế (sau sidebar) không đủ.
- Hai CTA đã được bỏ khỏi banner thành viên; banner khách vẫn giữ các nút khám phá/bản đồ.
- Banner Shop/Admin giữ cách hiển thị trước đó. Guest vẫn dùng “Đồ cũ, gu mới.”
- Lint/build đạt. SSR xác nhận tên động, escape ký tự đặc biệt và tiêu đề guest. Kiểm tra trực quan desktop/mobile/tên dài và container hẹp: không tràn ngang.
- Ảnh `casual-banner-desktop.jpg` và `casual-banner-mobile.jpg` là bản xem thử render từ cùng component và layout với tên mẫu Nguyễn văn B, không phải phiên đăng nhập thật. Không thay session hoặc dữ liệu BE.

## Trang trí đã được duyệt

- Laptop: đường chỉ khâu, móc áo, cúc và ngôi sao phía trên lời chào; tem “Gu riêng của bạn” với đường chỉ uốn phía dưới.
- Container dưới 560px: cụm móc áo/ngôi sao và tem chuyển vào cột riêng bên phải tên; phần mô tả ở hàng dưới. Dưới 340px giảm cỡ chữ để giữ khoảng cách.
- Chi tiết là SVG/CSS, không tải thêm ảnh, không chuyển động, ẩn với screen reader vì chỉ trang trí. Không xuất hiện trên banner khách.
- Kiểm tra preview component thực ở desktop, mobile 390px, tên dài tại 320px: không tràn ngang và tem không chồng lên tiêu đề. Lint/build đạt.
- Ảnh hiện tại: `casual-banner-decorated-desktop.jpg`, `casual-banner-decorated-mobile.jpg`.

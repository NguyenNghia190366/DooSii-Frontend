# B6 — Responsive và nghiệm thu Admin

Hoàn thành ngày 25/11/2026, tiếp nối B1–B5.

## Kết quả

14 route admin và dashboard đã được kiểm tra ở chiều rộng thực tế 360, 390, 768, 1366 và 1920 px. Các quan sát cuối không có `document.documentElement.scrollWidth > window.innerWidth`. Bảng nhiều cột cuộn trong vùng có nhãn/focus riêng; không dùng cách giấu overflow toàn trang để che lỗi.

Đợt này sửa ba điểm:

1. **So sánh địa chỉ đổi shop:** một chuỗi không có khoảng trắng kéo cột grid rộng khoảng 3.931 px ở màn hình 360 px. Thay grid tự co theo nội dung bằng cột `minmax(0,1fr)`, cho phép phần tử con co và ngắt từ dài. Giữ hai cột từ 640 px.
2. **Bài gốc trong báo cáo cộng đồng:** tiêu đề dài kéo cột grid và ảnh ra ngoài màn hình khi mở hồ sơ. Khóa kích thước cột theo khung bằng `minmax(0,1fr)` và `min-width:0` ở con trực tiếp. Kiểm tra lại phần mở rộng, đổi ảnh và nội dung dài ở cả mobile/laptop.
3. **Menu admin mobile:** Escape trên nút mở menu nay đóng được menu. Escape trên liên kết bên trong vẫn đóng menu và trả focus về nút; chọn trang vẫn tự đóng menu.

Không thay endpoint, quyền BE, cách tính tiền hoặc handler quyết định nghiệp vụ. Thay đổi sản phẩm nằm ở `AdminShopRelocationDetail.jsx`, `admin-ui.css` và phần nút menu admin của `ShopperDashboardLayout.jsx`.

## Kiểm tra responsive

- 86 quan sát được lưu, bao gồm lỗi ban đầu và các lần kiểm tra lại; `finalResponsive` lấy quan sát cuối theo route/kích thước/trạng thái mở rộng và không còn lỗi tràn.
- Ma trận chính: 15 màn × 5 mức rộng, cộng kiểm tra lại hai lỗi, bài mở rộng và bảng.
- Tên shop, tiêu đề, tài khoản nhận, email và mã tham chiếu có chuỗi liền 393 ký tự; lý do/địa chỉ/nội dung bài gồm nhiều đoạn dài.
- Bảng PASS có 20 dòng; bảng mở shop, PASS, đổi vị trí và nạp phí có vùng cuộn riêng. Thử phím mũi tên trên bảng đã focus: `scrollLeft` tăng, chiều rộng tài liệu giữ nguyên.
- Ảnh shop/bài cộng đồng lớn và ảnh CCCD tổng hợp hiển thị trong khung. Ảnh riêng tư lỗi chặn duyệt; tải lại hồ sơ khôi phục được ảnh. Các URL bằng chứng vẫn qua bộ kiểm tra HTTPS hiện có.
- Kiểm tra breadcrumb chi tiết, liên kết quay lại, menu mobile, Escape/focus và trạng thái menu sau chọn trang.

## Quyền và các thao tác

56 lượt truy cập trực tiếp = 14 route admin × Guest/CasualUser/Shopper/Banned. Đã kiểm tra nhật ký adapter cập nhật trực tiếp: không có menu admin hoặc lần tải endpoint admin; các lời gọi dashboard của role khác được tách khỏi endpoint admin. Khách chuyển về màn đăng nhập mô phỏng, role khác về dashboard. Đây là kiểm tra chặn FE, không thay thế kiểm tra phân quyền BE.

| Nhóm | Nghiệm thu mô phỏng |
| --- | --- |
| Mở shop | Duyệt bị chặn khi chưa xác nhận ghim; từ chối phải có lý do; lỗi ghi giữ bản nháp; nút khóa khi đang ghi; thử lại hiện kết quả từ chối. |
| Xác thực PASS | Ảnh lỗi chặn duyệt; mở đủ hai ảnh mới cho duyệt; hủy xác nhận không ghi; duyệt gửi đúng version và bỏ nút quyết định khi xong. |
| Đổi địa chỉ | Xem lại chưa ghi; lỗi ghi cho thử lại cùng requestId; xử lý xong bỏ form. |
| Rút tiền | Duyệt bắt buộc xác nhận ngân hàng riêng; quay lại bước xem xét chưa ghi; payload giữ `bankDetailsConfirmed`; kết quả duyệt nội bộ không được gọi là chuyển tiền thành công. |
| Lệnh chi | Thiếu giải trình bị chặn; hủy xác nhận không ghi; duyệt giữ version; tra cứu lệnh lỗi dùng `/902/sync`, không tạo lệnh mới. |
| Đối soát online | Xem lại chưa ghi; lưu mã hoàn và giải trình; bộ lọc resolved hiển thị lại mã hoàn, không còn form đã đóng. |
| Cọc | Đọc được khoản thu; hoàn cọc cần xác nhận trả hàng/phần trả tại quầy; gửi đúng version và `confirmedReturnAndCashHandled`. |
| Khiếu nại | Xem lại chưa ghi; quyết định RELEASE_SELLER hiển thị kết quả và bỏ form. |
| Cộng đồng | Hủy, ẩn rồi mở lại bài dùng xác nhận inline và version; bỏ qua báo cáo qua hai bước, hồ sơ rời danh sách chờ. |
| Bộ lọc/phân trang | Lọc mở shop còn một hồ sơ; đổi địa chỉ từ trang 2 đổi trạng thái sẽ gửi trang 1 đúng bộ lọc. Đối soát online đổi sang nhóm đã xử lý. |
| Trạng thái tài nguyên | Loading/lỗi không hiển thị trống giả; dữ liệu trống có thông báo riêng; khôi phục API đưa danh sách trở lại. |

`forms` trong JSON chứa 10 nhóm kiểm tra, trong đó lệnh chi duyệt và đối soát lệnh lỗi được ghi riêng. Yêu cầu thất bại rồi gửi lại được ghi thành hai lần thử có chủ ý, không phải hai lần xử lý thành công.

## Kiểm tra mã

- `npm test`: **195/195 đạt**, không bỏ qua test.
- `npm run lint`: đạt, không cảnh báo.
- `npm run build`: đạt; 2.150 module. Còn cảnh báo chunk JS lớn hơn 500 kB và thời gian plugin như trước. Không sửa ngưỡng để che cảnh báo.
- Render scripts đạt: `admin-ui-render-check`, `admin-review-render-check`, `admin-operations-render-check`, `pass-verification-render-check`, `bank-transfer-render-check`, `payment-review-render-check`, `personal-wallet-render-check`, `community-part7-render-check`.
- Kiểm tra khung admin/cộng đồng chạy lại sau sửa menu. Các bài test Node bao gồm validation, adapter, endpoint, cancellation/session, version/requestId, quy tắc rút/hoàn và return progress.

## Phạm vi môi trường và bằng chứng

Fixture `.build-part7/admin-b6-preview.html` dùng component/layout thật cùng Axios adapter giả. Các số tài khoản, giấy tờ, hồ sơ và quyết định đều tổng hợp. Mọi mutation dừng ở adapter; không gọi BE hoặc ngân hàng thật. Xác nhận native được stub và ghi log riêng trong fixture để tránh hộp thoại kẹt công cụ; mã xác nhận của ứng dụng thật giữ nguyên. Bản đồ có thể tải tile OpenStreetMap cho tọa độ giả; không gọi tìm địa chỉ/geocoding.

Nghiệm thu này xác nhận UI, điều hướng, chặn FE và payload/thao tác với phản hồi mô phỏng; không chứng nhận đối soát hoặc giao dịch tài chính thật, và không thử chuyển tiền. Máy chủ Vite phụ cổng 5174 được dừng sau khi kiểm tra; không thay máy chủ FE/BE của người dùng.

- `admin-ui-b6-browser-results.json`: 86 quan sát, kết quả cuối, 56 kiểm tra quyền và các nhóm form.
- `admin-ui-b6-desktop.jpg`: chi tiết đổi địa chỉ trên laptop.
- `admin-ui-b6-mobile-media.jpg`: bài gốc và ảnh trên mobile.
- `admin-ui-b6-mobile-table.jpg`: bảng 20 dòng cuộn riêng trên mobile.

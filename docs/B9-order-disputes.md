# B9 — Khiếu nại đơn hàng

## Giao diện và API

- Chi tiết `/orders/:id` có mục Khiếu nại đơn hàng. Người mua đủ điều kiện có thể nhập lý do, tải 2–5 ảnh JPG/PNG/WebP (mỗi ảnh tối đa 5 MB), hoặc cung cấp video HTTPS. API upload video chưa có; video dùng link, không upload file.
- Ảnh gửi qua Axios đến `/api/uploads/image?folder=disputes`. Cache kết quả upload để retry không tải lại những ảnh đã thành công. Sau đó `POST /api/Orders/:id/dispute` với reason/evidenceVideoUrl/evidenceImages; không gửi buyerId hoặc số tiền từ FE.
- GET `/api/Orders/:id/dispute` cho người mua/người bán/admin xem nội dung, bằng chứng, trạng thái và giải trình. Chỉ 404 được coi là chưa có khiếu nại; lỗi kết nối/phân quyền hiển thị lỗi và thử lại.
- `/admin/disputes`: GET `/api/Admin/disputes` với status/page/pageSize, có tổng số và phân trang server.
- `/admin/disputes/:orderId`: xem đơn, bằng chứng và chọn REFUND_BUYER hoặc RELEASE_SELLER. Bắt buộc giải trình và có bước xem lại/xác nhận trước POST `/api/Admin/disputes/:disputeId/arbitrate`.
- Dashboard admin có đường dẫn Khiếu nại đơn hàng. Các thao tác gửi hàng/xác nhận nhận hàng và gửi khiếu nại được khóa chéo khi đang gửi.

## BE đã bổ sung/sửa

- Dùng cùng khóa đơn trong transaction như payment/ship/confirm. Tạo khiếu nại commit cùng đổi trạng thái DISPUTED; chặn trùng và chặn thay đổi trạng thái không hợp lệ.
- Mở khi đang giao, hoặc trong tối đa 24 giờ từ DeliveredAt (fallback CompletedAt cho đơn hoàn tất cũ). Không dùng UpdatedAt hoặc thời gian hiện tại để tự tạo một hạn mới cho dữ liệu thiếu timestamp.
- Order response có deliveredAt, disputeDeadline, canOpenDispute; FE dùng cờ từ server và kiểm tra đúng buyer để hiển thị form. BE vẫn kiểm tra lại khi POST.
- Lý do không rỗng, tối đa 1000 ký tự; URL HTTPS tối đa 500 ký tự, không có username/password. Tối đa 5 ảnh; nếu không có video phải có ít nhất 2 URL ảnh khác nhau.
- Banned không được tạo/xem khiếu nại. Admin hiện tại trong DB mới được xem queue/phân xử; không chỉ dựa vào role cũ trên JWT. Admin được xem chi tiết đơn để đối chiếu bằng chứng.
- Phân xử khóa cùng đơn, chỉ xử lý PENDING_REVIEW + DISPUTED. Giữ và cập nhật khoản escrow đã có; không tạo escrow mới nếu thiếu dữ liệu. Phân xử lại trả 409.
- REFUND_BUYER cập nhật order/escrow và mở khóa đúng sản phẩm của đơn. RELEASE_SELLER cập nhật escrow hiện có và sản phẩm SOLD; giữ timestamp giải ngân cũ nếu khoản đó đã RELEASED.
- Queue admin có lọc trạng thái hợp lệ, phân trang 1..1.000.000, pageSize 1..50, thứ tự ổn định theo CreatedAt/Id.
- Chỉ thay DTO/service/controller và whitelist folder; không thay entity/schema, không cần migration mới.

## Giới hạn

Phân xử hiện cập nhật trạng thái đơn và khoản ký quỹ trong hệ thống. Chưa tích hợp gọi nhà cung cấp để hoàn/chuyển tiền ngân hàng thật. Các dữ liệu giả lập dùng cho kiểm thử không đại diện cho khoản tiền thực.

Ảnh upload dùng Cloudinary hiện có; chưa xác minh upload bằng chứng trên Cloudinary thật trong lần này. Ảnh đã upload nhưng người dùng bỏ form hoặc gửi khiếu nại thất bại có thể cần cơ chế dọn file không còn tham chiếu về sau; không tự dùng API xóa ảnh chung để xóa tệp không rõ quyền sở hữu.

## Xác minh ngày 2026-10-15

- `npm test`: 92/92.
- `npm run build`: thành công; cảnh báo bundle lớn hiện có.
- `npm run lint`: 8 cảnh báo cũ ở prototype Chat/Orders/HoldManagement; không có lỗi mới ở phần khiếu nại.
- Render SSR: 4 ca cho queue, chi tiết, route không hợp lệ và URL bằng chứng an toàn.
- BE build: 0 warning/error. EF không có model changes chưa tạo migration.
- Kiểm tra đọc qua Axios/Vite proxy: điều kiện người mua/đơn hết hạn; GET 404 khi chưa có khiếu nại; quyền seller; chặn người ngoài; admin xem đơn/queue và validation bộ lọc.
- Trình duyệt: đăng nhập buyer giả lập, gửi khiếu nại với video HTTPS thành công; giao diện chuyển sang Đang khiếu nại / Chờ phân xử và hiển thị đúng lý do, link bằng chứng. Kết nối điều khiển trình duyệt treo sau đó, chưa xác minh bước bấm phân xử trên UI hoặc chụp ảnh kết quả.
- Sau xác nhận của người dùng, chạy `scripts/dispute-api-smoke`: 23 nhóm kiểm tra HTTP qua Vite proxy thành công, gồm gửi đồng thời chỉ tạo một case, bằng chứng lưu lại, quyền truy cập, khóa xác nhận nhận hàng, validation/phân trang admin, hoàn tiền trước/sau hoàn tất, mở khóa sản phẩm, phân xử đồng thời chỉ áp dụng một lần và giải ngân đúng escrow hiện có. Script kỳ vọng HTTP 409 khi xác nhận nhận hàng trên đơn đang khiếu nại.
- Cả fixture API và UI đã được dọn qua finally; không chuyển tiền hoặc upload file thật. Metadata chứa tài khoản thử đã được xóa.

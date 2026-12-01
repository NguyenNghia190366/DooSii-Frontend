# B3 — Shop tự gửi, khách nhận kiện và kiểm tra hàng

07/11/2026. Hoàn thiện luồng hiện có, không gọi API hãng hoặc tự tạo vận đơn.

## Shop bàn giao hàng

- Đơn PAYOS chỉ được gửi khi ESCROW_HOLDING, PaidAt có giá trị và đúng một escrow HOLDING khớp tổng tiền. COD tiếp tục được gửi từ COD_PENDING theo luồng riêng.
- Form mới tại chi tiết đơn có bước kiểm tra trước khi xác nhận bàn giao. Với hãng cụ thể khách đã chọn, form khóa hãng và BE chặn thay hãng; API chuẩn hóa mã hãng để lưu. Đơn cũ/SHOP tự sắp xếp cho phép nhập tên hãng thủ công.
- Mã vận đơn bắt buộc, tối đa 100 ký tự và không có ký tự điều khiển. Ảnh kiện tùy chọn qua API phải là HTTPS hợp lệ.
- Retry cùng hãng, mã và ảnh sau khi đã gửi trả dữ liệu cũ, không đổi ShippedAt hoặc gửi thông báo trùng. Không được thay vận đơn sau bàn giao bằng thao tác gửi lại. Cần hỗ trợ nếu đã nhập sai thông tin.
- Gửi hàng tạo thông báo cho khách. Mã vận đơn/ngày gửi không được dùng làm bằng chứng khách đã nhận.

## Khách nhận và kiểm tra

- Chỉ buyer của đơn PAYOS đang IN_TRANSIT được ghi nhận nhận kiện; cần escrow đúng tiền và không có khiếu nại. Thao tác giữ trạng thái IN_TRANSIT và giữ ký quỹ, ghi DeliveredAt, thông báo shop.
- Retry nhận kiện không thay mốc hoặc kéo dài hạn. Khách có 24 giờ từ DeliveredAt để khiếu nại theo luồng bằng chứng hiện có. Quá 72 giờ mới đủ điều kiện tự hoàn tất nếu không có khiếu nại/ngoại lệ vận chuyển.
- Nút chấp nhận hàng có bước xác nhận riêng: chỉ bấm khi đã thực sự nhận và kiểm tra hàng. Thao tác hoàn tất và ghi RELEASED vào sổ, chưa phải chuyển khoản ngân hàng cho shop.
- Nếu chưa nhận kiện: chi tiết đơn hướng dẫn liên hệ shop hoặc gửi khiếu nại; không bấm nhận hàng. Không tự hoàn tất khi chưa có DeliveredAt. Chưa có hàng chờ hỗ trợ tự động cho các đơn khách không phản hồi.
- COD giữ luồng xác nhận giao và nhận đủ tiền của seller; không coi buyer nhận kiện là bằng chứng đối soát COD.

## Kiểm chứng

- 81 kiểm tra thanh toán/gửi–nhận trên SQL DB riêng tự xóa, gồm 39 HTTP/JWT; thêm retry bàn giao không đổi mốc/không trùng thông báo và chặn thay vận đơn đã gửi.
- 35 kiểm tra phí ship/hãng, thêm chặn đổi hãng khách chọn, ký tự điều khiển và lưu mã hãng chuẩn khi gửi.
- FE 159 tests đạt; lint sạch, build đạt (cảnh báo bundle lớn hiện có). SSR kiểm tra hãng khóa và bước kiểm tra thông tin vận đơn. Chưa kiểm thử tương tác trình duyệt trong đợt này.
- BE build 0 warnings/errors. Không đổi entity/schema; không có migration mới. Không gửi hàng hoặc chuyển tiền thật, không tạo đơn đã trả tiền giả trong DB ứng dụng.
- Local BE chạy từ BE/.build-part7/manual-delivery-live, tiếp tục ép PayOSPayouts__Enabled=false; appsettings/connection string của người dùng giữ nguyên.

# Thanh toán PayOS và giao hàng — 04/11/2026

Cập nhật 05/11: xem [kiểm chứng PayOS local và đóng hồ sơ đối soát](payos-local-verification.md). Bản cập nhật có migration mới cho audit đối soát; thông tin không cần migration bên dưới chỉ áp dụng cho thay đổi ngày 04/11.

## Luồng đã tích hợp

1. Khách đặt sản phẩm shop: BE báo giá, tạo đơn PAYOS và khóa món 15 phút. Giá/phí từ BE.
2. Tạo QR/link qua SDK PayOS; tái sử dụng link đã lưu khi retry. Trang return/cancel chỉ dẫn về đơn, không tự đánh dấu đã trả tiền.
3. Webhook được kiểm chữ ký, mã đơn/link, tài khoản, số tiền và khóa món. Giao dịch hợp lệ tạo đúng một khoản HOLDING. Thông báo buyer/seller lưu cùng transaction và phát SignalR sau commit; REST là nguồn dữ liệu nếu realtime lỗi.
4. Shop nhập hãng vận chuyển và mã vận đơn. BE yêu cầu khoản HOLDING khớp số tiền, PaidAt và trạng thái đơn.
5. Khách có hai lựa chọn: ghi nhận đã nhận kiện, tiếp tục kiểm tra; hoặc kiểm tra và chấp nhận hàng để hoàn tất ngay. Ghi nhận nhận kiện không giải phóng tiền, không đổi trạng thái khỏi IN_TRANSIT. Retry không đổi mốc nhận.
6. Thời hạn khiếu nại hiện có là 24 giờ sau DeliveredAt. Worker chỉ tự hoàn tất sau 72 giờ từ DeliveredAt, không dựa trên ShippedAt. Không có xác nhận nhận hàng thì không tự suy đoán đã giao thành công.
7. Hoàn tất ghi nhận RELEASED và SOLD; đây là số dư nội bộ, chưa phải chuyển khoản cho shop.

## Ngoại lệ

- Tiền về muộn, sai số tiền hoặc giao dịch thêm: lưu REVIEW_REQUIRED, không tự ghi ký quỹ. Hiện cảnh báo trên đơn, chặn tạo thêm QR cho đơn đang đối soát.
- Admin: Dashboard → Đối soát thanh toán (`/admin/payment-reviews`), phân trang 20 giao dịch. Kiểm quyền Admin hiện tại trong DB. Chỉ đọc thông tin giao dịch, không trả raw webhook hoặc bí mật.
- Hủy đơn chưa trả tiền dùng luồng cũ. Khách đã trả tiền nhưng shop chưa gửi có thể yêu cầu hủy bằng lý do: dùng hàng chờ khiếu nại hiện có, đóng băng đơn và báo admin/shop. Không cho gửi hàng hoặc ghi tiền cho seller khi yêu cầu hủy trước gửi đang xử lý. Admin ghi nhận quyết định hoàn tiền; chưa có API chuyển tiền hoàn thật.
- Khiếu nại giao hàng tiếp tục yêu cầu bằng chứng theo quy tắc hiện có.

## Cấu hình và kiểm thử trước phát hành

- Giữ ClientId/ApiKey/ChecksumKey ở BE. Không thay các khóa hoặc appsettings của người dùng trong lần triển khai này.
- Kiểm tra tĩnh: ba khóa đã có; ReturnUrl/CancelUrl trong appsettings hiện là localhost. Khi deploy, đổi thành URL FE thật tương ứng `/payment/success`, `/payment/cancel`.
- Cấu hình webhook công khai HTTPS về `/api/Payments/webhook`. Chưa xác minh đăng ký webhook hoặc gọi PayOS thật trong đợt này.
- Khởi động lại BE và FE để dùng bản code mới. Không thay entity/schema, không cần migration mới cho thay đổi này.
- Chưa kết nối API hãng vận chuyển: shop giao/thuê hãng rồi nhập vận đơn, không tự gọi shipper hoặc đồng bộ hành trình.
- Không tự động chi trả shop/hoàn tiền ngân hàng. Kênh chi và nguồn tiền chi hộ cần triển khai riêng. Chưa có cơ chế đóng hồ sơ REVIEW_REQUIRED sau đối soát.
- Đơn đã gửi nhưng khách không phản hồi vẫn cần xử lý hỗ trợ khi chưa có mốc giao thành công từ hãng.
- Giữ nguyên chính sách giá/phí hiện có; cần chốt chính sách tài chính trước vận hành tiền thật.

## Kiểm chứng

- FE: 148 tests đạt; build và lint đạt. Build còn cảnh báo bundle gần 1 MB.
- Render tiến trình đơn bằng SSR: COD giữ 3 mốc, PAYOS thêm mốc nhận hàng, không đánh dấu hoàn tất khi mới nhận.
- BE: build solution không warning/error.
- 34 kiểm tra đạt trong bộ `BE/tests/Doosii.OnlinePaymentChecks`: SQL Server thật trong DB `DoosiiOnlineTest_GUID` tự xóa, không đọc cấu hình ứng dụng. SDK HTTP được thay bằng handler giả; không có request PayOS bên ngoài hoặc chuyển tiền thật.
- Phạm vi SQL: tạo/retry QR; chữ ký; webhook trùng; gửi khi chưa trả tiền; ghi nhận nhận hàng; retry không đổi hạn; khách chấp nhận; worker 72 giờ; thanh toán muộn/sai số tiền; chặn trả thêm; yêu cầu hủy trước gửi; admin phân xử nội bộ; quyền hàng chờ đối soát.
- Chưa kiểm thử thủ công toàn luồng trên trình duyệt hoặc giao dịch tiền thật ở hosting.

Chạy bộ SQL tại BE: `dotnet run --project tests/Doosii.OnlinePaymentChecks` (cần quyền tạo/xóa DB thử trên SQL cục bộ). Bộ test dùng Windows Integrated Security; không thay thông tin kết nối DB ứng dụng.

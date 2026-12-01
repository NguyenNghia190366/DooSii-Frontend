# B1/B2 — cập nhật local và chuẩn bị thanh toán thật (05/11/2026)

## B1 hoàn tất

- Xác minh đúng `localhost/DoosiiDb`; user-secrets không ghi đè connection string. Migration `20261104164929_AddPaymentReviewResolutions` đã có sẵn trong DB trước thao tác, nên không chạy lại hoặc sửa schema thừa.
- Backup COPY_ONLY + CHECKSUM và RESTORE VERIFYONLY thành công. Bản sao lưu nằm trong `BE/.build-part7/backups`, được Git ignore.
- Build solution thành công 0 warning/error vào `BE/.build-part7/online-release`.
- Restart đúng process API của repo; giữ Visual Studio, FE và tunnel đang chạy. API mới chạy nền bằng dotnet, working directory `BE/Doosii.API`, environment Development, HTTPS 7117 / HTTP 5241. Log và PID ở `BE/.build-part7/online-release/server.*`.
- Xác nhận Swagger 200 và route nhận hàng/đối soát mới tồn tại. Số đơn trước/sau restart vẫn là 4. Các kiểm tra local route return, auth và từ chối webhook rỗng đều đạt.

## B2 đã được cho phép chuẩn bị

Chủ dự án chọn tạo món thử riêng giá 2.000đ. Tạo hai tài khoản tổng hợp có email `b2-...@example.invalid`, một shop và một sản phẩm được gắn nhãn TEST/không giao hàng. Không dùng tài khoản hoặc thông tin ngân hàng của shop khác.

- ProductId: 1463; StoreId: 1075.
- Báo giá qua API thật: sản phẩm 2.000đ, vận chuyển 30.000đ, ký quỹ 50đ, tổng **32.050đ**. Không sửa chính sách phí để giảm số tiền thử.
- Công cụ một lần nằm trong `BE/.build-part7/live-payment-tool`; state và mật khẩu của tài khoản tổng hợp được Data Protection + DPAPI bảo vệ trên máy local, không ghi vào Git hoặc log.
- Tạo đơn/link qua API BE thật và SDK PayOS thật không tự chuyển tiền. Người dùng tự xem tổng tiền, người nhận và thanh toán qua app ngân hàng.
- Khi có đơn, sản phẩm thử được ẩn khỏi danh mục công khai. Không xóa order/payment log/escrow nếu đã nhận tiền thật; cần giữ chứng từ đối soát.

Thông tin QR/order đang chuẩn bị được lưu vào `FE/.codex-tmp/payos-tunnel/b2-payment.json` (được ignore). Chỉ đọc trạng thái bằng lệnh tại BE:

Đã tạo link PayOS thật cho đơn **#1164**, tổng **32.050đ**, hạn thanh toán **00:53:40 ngày 05/11/2026 (giờ Việt Nam)**. QR ở `.codex-tmp/payos-tunnel/b2-payment-1164.png`; chưa có chuyển tiền khi tạo link. Nếu hết hạn, không dùng lại QR cũ; kiểm tra trạng thái trước khi tạo lượt mới.

```powershell
dotnet .build-part7/live-payment-tool/out/LivePayment.dll status
```

## Điều kiện nghiệm thu B2

1. Khách tự thanh toán đúng tổng tiền trong thời hạn đơn; không dùng QR sau hết hạn.
2. Webhook ký hợp lệ tự đưa đơn sang ESCROW_HOLDING, có đúng một log APPLIED và một escrow HOLDING khớp TotalAmount; không tự tạo webhook giả để đánh dấu đã trả tiền.
3. Chủ tài khoản nhận đối chiếu tiền thực vào ngân hàng. Trạng thái webhook không thay cho sao kê ngân hàng.
4. Sau khi xác nhận bước nhận tiền, tiếp tục thử thao tác gửi/nhận/chấp nhận hàng bằng tài khoản TEST, có ghi rõ không vận chuyển vật lý. Kiểm tra ledger seller nhưng không gọi chi trả ngân hàng.

Tại thời điểm chuẩn bị tài liệu, chưa chuyển tiền thật và chưa khẳng định B2 đã qua. Chờ người dùng thanh toán rồi mới kiểm tra webhook/DB.

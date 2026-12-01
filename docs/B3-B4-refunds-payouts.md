# B3/B4 — Hoàn tiền và chi trả shop (06/11/2026)

## Phạm vi

Đã thêm FE, API, schema, hàng chờ bền vững, worker chi tiền và adapter SDK PayOS. Kiểm thử bằng đơn đã thanh toán giả trong DB riêng `DoosiiBankTransferTest_GUID`, không tạo khoản tiền/đơn thành công giả trên DoosiiDb và không gửi tiền thật. Gateway TEST chỉ được tiêm trong project test, không có cấu hình bật fake gateway trên API ứng dụng.

## B3 — Hoàn tiền khách

1. Giữ quy trình hủy/khiếu nại và admin phán quyết hiện có. Trạng thái REFUNDED của đơn là quyết định hoàn tiền, không phải bằng chứng ngân hàng.
2. Người mua của đơn PAYOS đã được duyệt hoàn gửi BIN, số tài khoản, tên chủ tài khoản tại chi tiết đơn. Lệnh hoàn toàn bộ TotalAmount lấy từ BE, không nhận amount từ FE.
3. BE yêu cầu PaidAt, một khoản thu APPLIED khớp TotalAmount, một escrow REFUNDED khớp số tiền. Không có chứng từ thu thì không tạo lệnh chi.
4. Tài khoản nhận được chốt cho lệnh; retry cùng nội dung không tạo thêm lệnh. Đổi tài khoản sau gửi bị chặn để hỗ trợ đối soát.
5. Admin đối chiếu tài khoản thực của khách và giải trình trước khi duyệt. Chặn tự duyệt và JWT Admin đã bị thu hồi quyền.
6. Worker chỉ gửi khi kênh chi được bật và lệnh READY, dùng khóa idempotency + reference cố định.

Hoàn từng phần, chi cho khoản chuyển thừa/tiền về muộn và tự xác thực chủ tài khoản ngân hàng chưa thuộc bước này. Các khoản REVIEW_REQUIRED của kênh thu vẫn dùng hàng chờ đối soát hiện có.

## B4 — Chi trả shop

- Yêu cầu rút mới có trường BIN 6 số. Số tiền rút tối thiểu 50.000đ và công thức quỹ khả dụng được giữ nguyên.
- Khi admin duyệt yêu cầu có BIN, tạo lệnh chi trong cùng transaction. Lệnh cũ thiếu BIN không bị tự đoán mã ngân hàng hoặc tự gửi.
- Worker kiểm lại yêu cầu APPROVED, đúng tài khoản/amount và số dư không thiếu hụt trước lần gửi đầu.
- Approval và kết quả ngân hàng tách riêng: WithdrawalRequest vẫn APPROVED để tiếp tục giữ khoản tiền khỏi số dư khả dụng; BankTransfer thể hiện tiến trình chi. Không trừ ví lần thứ hai khi ngân hàng xác nhận thành công.
- Seller xem trạng thái chi và nhãn TEST trong lịch sử rút tiền. Admin theo dõi cả hai nguồn tại `/admin/bank-transfers`.

## Trạng thái và phục hồi

`PENDING_APPROVAL → READY → SUBMITTING → PROCESSING → SUCCEEDED`

- Worker lấy lease trên DB trước khi gọi mạng; không giữ transaction khi gọi PayOS. Hai worker đồng thời không gửi hai lần.
- Timeout/không biết kết quả/sai thông tin trả về → REVIEW_REQUIRED. Không tạo reference mới hoặc tự gửi lại. Tra cứu bằng providerId hoặc reference cũ để phục hồi.
- SDK kiểm chữ ký phản hồi; BE đối chiếu reference, amount, BIN và tài khoản trước khi chấp nhận trạng thái.
- FAILED giữ nguyên khoản tiền để xử lý hỗ trợ, không tự nhả số dư hoặc gửi lại. Chưa có thao tác tự động đổi tài khoản/retry bằng mã mới sau thất bại.
- Chỉ SUCCEEDED mới hiển thị cổng xác nhận chuyển thành công. Mô phỏng luôn có ProviderMode=TEST và nhãn MÔ PHỎNG; không được đổi lệnh đã gửi từ TEST sang LIVE.
- Audit lưu người yêu cầu/duyệt, phiên bản, mốc xử lý, reference/providerId/mã giao dịch ngân hàng. Thông báo thành công được lưu cùng transaction.
- Sau khi SUCCEEDED, worker không tự gửi hoặc truy vấn định kỳ lại. Đối soát đảo chiều xảy ra sau thành công vẫn cần quy trình vận hành riêng.

## Kênh chi thật đang tắt

Bản BE local được chạy với `PayOSPayouts__Enabled=false`. Không thay khóa kênh thu và không bật chi thật. Mẫu cấu hình ở `BE/Doosii.API/appsettings.Payouts.example.json` không được load tự động.

Khi triển khai thật, cần kênh chi đã kích hoạt, nguồn tiền chi hộ và ClientId/ApiKey/ChecksumKey riêng của kênh chi. Dùng user-secrets/environment; không đưa khóa vào FE/Git. Không tự dùng khóa kênh thu.

**Khi bật Enabled=true và có đủ khóa, worker sẽ xử lý các lệnh READY đã duyệt.** Phải kiểm hàng chờ, tài khoản nhận, nguồn tiền và phí trước khi bật. Thử tiền thật cần phê duyệt riêng; các kiểm thử dưới đây không chứng minh tài khoản kênh chi thật đã được kích hoạt.

## Database và kiểm chứng

- Migration `20261106052600_AddBankTransfers`: thêm WithdrawalRequests.BankBin nullable và hai bảng `order.BankTransfers`, `order.BankTransferEvents`. Unique theo order hoàn, withdrawal và reference. Không thay dữ liệu đơn/thu tiền cũ.
- DB thử được tạo trên SQL Server thật và tự xóa. Test fake có log APPLIED, escrow RELEASED/REFUNDED, order hoàn tất để kiểm đúng nguồn quỹ; các bản ghi đó không tồn tại trong DB ứng dụng.
- 44 kiểm tra B3/B4 đạt, gồm 13 HTTP/JWT/model-binding và 4 SDK với HTTP giả. Có chặn quyền, version cũ, thiếu chứng từ, hạn khiếu nại, worker đồng thời, timeout sau khi cổng nhận, amount lệch, trạng thái thất bại, retry và số dư không trừ hai lần.
- 69 kiểm tra hồi quy thanh toán cũ đạt.
- FE 153 tests đạt; build/lint đạt. Render SSR kiểm tra nhãn TEST, không báo đã trả khi PROCESSING, quyền admin và form hoàn chỉ cho đúng buyer/PAYOS. Chưa kiểm thử tương tác trình duyệt trong đợt này.
- BE build 0 warnings/errors, EF xác nhận model khớp migration.

## Đã cập nhật bản local

- Sao lưu COPY_ONLY/CHECKSUM + RESTORE VERIFYONLY hợp lệ vào `BE/.build-part7/backups` trước cập nhật.
- BE mới chạy từ `BE/.build-part7/b3b4-live`, environment Development và ép `PayOSPayouts__Enabled=false`. BE cũ đã dừng trước bước này; không dừng tiến trình khác.
- Đã áp dụng migration `20261106052600_AddBankTransfers` lên DoosiiDb. Số đơn trước/sau vẫn là 5; BankTransfers và BankTransferEvents đều 0: không đưa dữ liệu đã thanh toán giả từ test vào DB ứng dụng.
- API refund/admin mới có trong Swagger; gọi admin/bank-transfers khi chưa đăng nhập trả 401.
- Trang admin: `http://localhost:5173/admin/bank-transfers`, đăng nhập bằng tài khoản Admin của dự án. Hàng chờ thật hiện trống và kênh chi tắt. Các ca thành công mô phỏng nằm trong bộ test tự tạo/xóa DB riêng.

Chạy lại từ BE:

```powershell
dotnet build tests/Doosii.BankTransferChecks --no-restore -p:OutputPath=D:/Summer26/EXE101/CheckPoint3MVP/BE/.build-part7/b3b4-checks/
dotnet .build-part7/b3b4-checks/Doosii.BankTransferChecks.dll
```

Nguồn hợp đồng PayOS: [API lệnh chi](https://payos.vn/docs/api/). Adapter dùng SDK payOS 2.1.0 hiện có, timeout 15 giây và không tự retry POST ở tầng SDK.

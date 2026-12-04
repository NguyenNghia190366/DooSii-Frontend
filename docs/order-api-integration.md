> [!NOTE]
> **Historical Milestone:** Hệ thống đơn hàng hiện đã mở rộng phí ship theo shop/tỉnh (shippingSettingsApi.js), đơn PASS, COD, Return & Refund/Payout. Xem [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# B3: checkout, đơn hàng và thanh toán qua Axios

Luồng này áp dụng cho sản phẩm shop có ID số từ BE, mỗi Product tương ứng một món. Các bài Pass/sản phẩm local và giữ đồ tại shop theo giờ chưa nối trong B3.

## Màn hình và API

| Màn hình | API |
| --- | --- |
| Chi tiết sản phẩm → Mua ngay | `GET /products/{id}` trả sellerId để chặn mua của chính mình trên FE |
| `/checkout/{productId}` | `GET /Orders/quote/{id}`, `POST /Orders/create-escrow` |
| `/orders` | `GET /Orders/my-purchases`, `GET /Orders/my-sales` |
| `/orders/{id}` | `GET /Orders/{id}`, `POST /Orders/{id}/ship`, `POST /Orders/{id}/confirm-received` |
| Thanh toán trong chi tiết đơn | `POST /Payments/payos-qr`, `GET /Payments/order/{id}/status` |
| `/payment/success`, `/payment/cancel` | Đọc orderCode và mở chi tiết đơn; kết quả URL không xác nhận đã thanh toán |

Axios dùng client/token refresh chung. Request đọc hủy khi đổi ID/tài khoản. Ghi dữ liệu gắn sessionEpoch và chặn double click; phản hồi cũ sau logout không mở đơn hoặc cập nhật UI của tài khoản khác. Không lưu đơn API vào Zustand/localStorage.

## Tạo đơn và phí

FE gửi productId, productVersion, clientRequestId và họ tên/điện thoại/địa chỉ người nhận. BE tự lấy seller, tên, giá và ảnh từ Product trong DB. Các trường sellerId/productPrice/shippingFee/productName do client tự chèn bị bỏ qua.

Báo giá gồm phí ký quỹ 2,5% (làm tròn VND) và phí giao hàng do BE quyết định: cấu hình `Orders:ShippingFee`, mặc định 30.000đ để giữ mức giao hàng trước đây của FE. Thông tin giao nhận nằm trên Order, không đưa lại vào DTO hồ sơ người dùng.

Tạo đơn lấy khóa theo buyer và Product; lookup idempotency dùng transaction ReadCommitted để tránh range-lock deadlock khi hai người mua cùng món. Product, Order và OrderItems được commit trong một transaction. Unique `(BuyerId, ClientRequestId)` chống tạo trùng; ProductVersion chặn mua theo báo giá cũ sau khi chủ shop sửa giá. Shop phải active, owner Shopper, KYC APPROVED, Product published và AVAILABLE. BE kiểm tra lại quyền và chặn tự mua; một người thành công thì người còn lại nhận 409.

`ReservedOrderId` gắn lượt giữ với đúng Order. Đơn mới chờ thanh toán 15 phút. Worker và API kiểm tra thanh toán hủy đơn hết hạn, chỉ mở khóa sản phẩm đang thuộc lượt giữ của chính đơn đó. Webhook, worker, gửi hàng và nhận hàng cùng khóa dòng Order; SQL rowversion bảo vệ ghi đè. API mutation khi cần gửi `version` mới nhất.

Snapshot tên/giá/ảnh được giữ trên OrderItems, không đổi theo sản phẩm sau này. Migration mở rộng tên/URL snapshot để tương thích giới hạn Product hiện có, giữ index lookup buyer và backfill ReservedOrderId cho các lượt giữ cũ xác định được. PaymentLogs cũ được đánh dấu LEGACY.

## Thanh toán

- Có đủ PayOS ClientId/ApiKey/ChecksumKey: gọi SDK đã cài, tạo link với số tiền từ đơn và hạn thanh toán của BE. Lưu phản hồi/link trên Order; retry/reload lấy lại link đã tạo. QRData là nội dung QR do PayOS trả về, FE dựng ảnh bằng qrcode; không xem chuỗi QR là URL ảnh.
- Chưa cấu hình PayOS: trả isSandbox=true và QR chỉ chứa chữ `DOOSII DEMO`. FE ghi rõ “không dùng để chuyển khoản”; không có tài khoản ngân hàng hay link thanh toán giả và không đổi trạng thái đơn.
- PayOS lỗi khi đã cấu hình: trả lỗi, không tự chuyển sang ngân hàng/QR mẫu. Nếu create đã tới cổng nhưng mất phản hồi, BE kiểm tra link theo orderCode để phục hồi trang PayOS đúng linkId.
- Webhook xác minh HMAC SHA256 trên toàn bộ object data gốc, sort key theo alphabet, so sánh constant time. Không chấp nhận TEST_SIGNATURE hoặc checksum placeholder. Phải thành công, VND, đúng order/paymentLinkId/tài khoản và đúng tổng tiền để tạo một escrow HOLDING.
- Reference là khóa idempotency payment log. Webhook trùng không tạo khoản ký quỹ thứ hai. Tiền đến sai số tiền, sau hết hạn hoặc sau khi đơn đã được ghi nhận được lưu `REVIEW_REQUIRED`; không tự chuyển đơn thành đã trả tiền, không chiếm lượt giữ mới. Cần đối soát thủ công các bản ghi này.
- FE polling một request mỗi lần, cách 5 giây; dừng khi đổi trang, logout hoặc hết trạng thái chờ thanh toán. Đếm ngược dùng serverTime/expiresAt, không tự quyết định đã thanh toán. API kiểm tra trạng thái thực hiện hết hạn trên BE.

PayOS cần cấu hình trên BE và webhook URL công khai trỏ tới `/api/Payments/webhook` để nhận thanh toán thật. Thiết lập return/cancel URL trỏ về các route FE ở trên. Không đặt API key/checksum key vào FE. Môi trường local hiện chưa cấu hình PayOS; chưa kiểm thử giao dịch ngân hàng thật.

Tài liệu đã đối chiếu: [PayOS API](https://payos.vn/docs/api/), [chữ ký webhook](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/), [SDK .NET](https://payos.vn/docs/sdks/back-end/net/), [qrcode](https://github.com/soldair/node-qrcode).

## Giao hàng và nhận hàng

Seller chỉ gửi hàng khi Order ESCROW_HOLDING; gửi hãng vận chuyển, mã vận đơn và version. Buyer chỉ xác nhận nhận khi IN_TRANSIT và không có khiếu nại. FE có bước xác nhận rõ việc hoàn tất đơn/giải phóng ký quỹ. BE cùng transaction cập nhật Order COMPLETED_RELEASED, escrow RELEASED và Product SOLD; không tạo khoản ký quỹ giả nếu đơn chưa có khoản tiền đã nhận.

RELEASED là ghi nhận trong sổ ký quỹ của ứng dụng; B3 không thực hiện chuyển khoản ngân hàng/payout. Auto-complete chỉ xét DeliveredAt đã được nguồn giao hàng xác nhận, không còn suy ra giao thành công từ ShippedAt. Cần nối nguồn xác nhận giao hàng trước khi dùng tự hoàn tất 72 giờ; hiện buyer có thể xác nhận thủ công.

## Kiểm thử

```powershell
npm test
npm run build
npm run lint
dotnet build ../BE/Doosii.sln
dotnet ef database update --project ../BE/Doosii.DAL --startup-project ../BE/Doosii.API
dotnet run --project scripts/order-api-smoke/OrderSmoke.csproj
```

Smoke dùng DB local và API qua Vite localhost:5173. Tạo riêng users/shop/KYC/category/products/orders, tự xóa trong finally. Kiểm thử SDK dùng HttpMessageHandler giả lập với phản hồi ký đúng DTO của SDK đã cài; không gọi cổng thật, không chuyển tiền. Webhook positive dùng checksum chỉ tồn tại trong test DI, không thay đổi cấu hình server.

Bao gồm chống sửa giá/seller/phí từ FE, cạnh tranh hai buyer, retry đồng thời, stale quote, quyền đọc/thao tác, demo QR, từ chối TEST_SIGNATURE, kiểm tra chữ ký data gốc, webhook trùng, gửi/nhận một lần, sai tiền, hết hạn và tiền muộn khi có lượt giữ mới. `--ui` giữ fixture tối đa 20 phút; tạo `.codex-tmp/order-ui.done` để dọn sớm.

Luồng khiếu nại, hoàn tiền/payout, phí giao hàng theo địa chỉ và giữ đồ tại shop theo giờ cần các bước riêng.

Đã qua 62 test FE và 27 kiểm tra HTTP/DB/SDK. FE build thành công, lint chỉ còn warnings ở màn hình cũ; BE build 0 warnings/0 errors và model khớp migration. Trình duyệt đã kiểm tra mua ngay, reload checkout, tạo đơn, QR demo, polling khi nhận thanh toán giả lập và seller gửi hàng. Nhận hàng/hoàn tất được kiểm thử bằng API, gồm gửi hai lần đồng thời. Fixture và tài khoản test đã dọn; tab đã trả về bản đồ ở trạng thái chưa đăng nhập.

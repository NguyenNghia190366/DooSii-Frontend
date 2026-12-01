# Rà soát khả năng mở thanh toán online cho PASS — 09/11/2026

Phạm vi: đọc mã FE/BE hiện tại; không thay đổi nghiệp vụ, cấu hình cổng, dữ liệu hay gọi giao dịch thật. Đây là rà soát tĩnh, không phải nghiệm thu PASS online. Các kết quả test CCCD trước đó không chứng minh PASS online đã chạy được.

## Kết luận

Có thể dùng lại nền tảng Order/Payment/Escrow/BankTransfer, nhưng chưa thể mở lựa chọn PAYOS cho PASS. Có các nhánh chỉ nhận SHOP_PRODUCT và ví chỉ cho Shopper; cần hoàn thiện cả vòng đời và đường chi trả trước khi bật thu tiền.

## Các điểm đã có và điểm cần bổ sung

| Mảng | Bằng chứng hiện tại | Việc cần làm |
|---|---|---|
| Nguồn đơn | OrderItem có SourceType, PassPostId, snapshot tên/giá/người bán/version | Giữ nguyên nguồn PASS_POST; không tạo sản phẩm shop giả |
| CCCD | PurchasablePassAsync kiểm tra người bán đã duyệt, role CasualUser, bài ACTIVE, không bị admin ẩn, AVAILABLE, không tự mua | Dùng lại ở báo giá/tạo đơn online; xử lý rõ hồ sơ/role đổi trong lúc thanh toán, không chặn quyền giải quyết đơn cũ một cách máy móc |
| Tranh mua | CreatePassCodAsync có transaction, khóa người mua, khóa community:post, PassOrderLock, version và idempotency | Dùng cùng khóa cho COD/PAYOS; kiểm tra mua đồng thời với sửa/ẩn/đánh dấu đã bán; thống nhất thứ tự khóa tránh deadlock |
| Phí ship | PassQuote lấy Orders:ShippingFee, mặc định 30.000đ; không chọn tỉnh/hãng; request không có expected total/shipping quote version | Bổ sung địa chỉ/tỉnh nơi gửi của cá nhân, báo giá theo nơi nhận và hãng nếu áp dụng; chốt tổng tiền/version tại BE, yêu cầu khách xác nhận lại khi thay đổi |
| Tạo đơn | Chỉ có CreatePassCodRequest và /Orders/pass/cod; trạng thái COD_PENDING | Thêm hợp đồng báo giá/tạo PASS online, PENDING_PAYMENT, phí và deadline; giữ tương thích COD |
| PayOS | PaymentService có QR, xác thực chữ ký, chống trùng reference, đối soát tiền muộn/sai tiền, escrow | Webhook dòng kiểm tra món dùng RequireShopProductId; cần kiểm tra PassOrderLock thuộc chính đơn, không truy vấn Product cho PASS |
| Hết hạn | OrderLifecycle.ExpireAsync chỉ mở khóa Product qua RequireShopProductId | Giải phóng PassOrderLock đúng chủ đơn khi quá 15 phút; webhook muộn không được chiếm lại món đã bán cho đơn khác |
| Gửi/nhận | OrderService kiểm tra SellerId/BuyerId, cho nhập hãng/mã vận đơn, xác nhận nhận kiện | Phần lớn dùng lại; kiểm tra FE/BE cho người bán cá nhân, hãng đã chốt và trạng thái ngoại lệ |
| Hoàn tất | CompleteAsync dùng RequireShopProductId; worker tự hoàn tất gọi cùng hàm | Đánh dấu PASS SOLD và đóng khóa đúng đơn; thử hoàn tất thủ công, tự động và chạy lặp |
| Khiếu nại | DisputeRules có hạn 24h sau nhận; đơn chưa nhận có đường khiếu nại; hủy trước gửi tạm dừng đơn | AdminService.ArbitrateDisputeAsync cả hoàn tiền lẫn giải phóng tiền đều dùng RequireShopProductId; cần xử lý PASS riêng, không tự mở bán khi hàng còn ở khách/đang hoàn |
| Giao lỗi/trả hàng | DeliveryIssueService và ReturnService đã có nhánh PASS, nhưng Change giao lỗi chỉ COD | Không coi nhánh COD là hoàn chỉnh cho PAYOS; nối sự cố giao hàng online với đóng băng escrow/khiếu nại/hoàn tiền |
| Ví/rút tiền | CalculateAsync tổng hợp theo SellerId; lệnh chi có idempotency/trạng thái/đối soát | WalletRules.EnsureSellerAsync chỉ Shopper; Wallet.jsx cũng chặn CasualUser. Cần quyền ví dành cho người PASS đã xác minh ở BE/FE và kiểm tra lại khi duyệt/gửi lệnh rút |
| Ngân hàng | CreateWithdrawal nhận bank/BIN/account/holder, kiểm tra định dạng; payout dùng lại dữ liệu đã chốt | Chưa có bằng chứng đối chiếu chủ tài khoản ngân hàng với CCCD trong đường rút đã đọc. Cần quy định/kiểm tra tài khoản nhận tiền; không coi KYC PASS là xác thực tài khoản ngân hàng |
| Checkout FE | ApiCheckout(pass) chỉ COD, quotePassCod/createPassCod, không chọn tỉnh/hãng | Thêm lựa chọn PAYOS sau khi backend đủ vòng đời; dùng trang QR/trạng thái/đơn hiện có, thay thông báo chỉ dành cho shop |

## Điểm cần chốt về phí

OrderService tính phí 2,5% giá sản phẩm và cộng vào tổng người mua; WalletService đồng thời tính số tiền bán khả dụng bằng giá sản phẩm + ship − EscrowFee. Ví dụ món 100.000đ, ship 30.000đ: tổng khách 132.500đ, khoản người bán 127.500đ, chênh 5.000đ. Cần làm rõ có chủ ý thu phí ở cả hai phía hay không trước khi dùng lại công thức cho PASS. Đây là hành vi suy ra từ mã, chưa thay đổi chính sách đơn shop.

Ngưỡng rút hiện tại tối thiểu 50.000đ, nên món thử giá 2.000đ không đủ để nghiệm thu rút tiền nếu không có số dư mô phỏng bổ sung.

## Thứ tự triển khai đề xuất

1. Thống nhất công thức phí, chính sách phí ship PASS và điều kiện tài khoản nhận tiền; ghi thành hợp đồng báo giá/chi trả rõ ràng.
2. Hoàn thiện thao tác vòng đời theo nguồn SHOP_PRODUCT/PASS_POST: kiểm tra giữ món, hết hạn, hoàn tất, hoàn tiền/giải phóng escrow. Dùng chung transaction và khóa cho COD/PAYOS.
3. Tạo báo giá + đơn PASS online, nối PayOS và đối soát; kiểm thử fake gateway trước khi mở FE.
4. Mở ví/rút tiền cho người PASS đủ điều kiện, nối quy trình lệnh chi hiện có; giữ quyền của shop và cơ chế kiểm tra số dư/tranh chấp.
5. Nối checkout FE, giao nhận/khiếu nại và nghiệm thu toàn luồng trên database riêng.

## Các ca bắt buộc trước khi bật

- Hai khách mua cùng món; COD đua PAYOS; retry cùng request; đổi nội dung với request cũ.
- Giá/phí/địa chỉ/hãng đổi sau báo giá; người bán bị khóa/hồ sơ đổi trạng thái; bài bị ẩn khi đang giữ.
- Webhook hợp lệ/sai chữ ký, trùng, sai tiền, tiền muộn, callback trang thành công chưa có webhook; timeout khi tạo link.
- Hủy/hết hạn giải phóng đúng khóa; tiền muộn không mở lại đơn hoặc lấy món của khách khác.
- Gửi, nhận, hoàn tất thủ công/tự động, giao lỗi, hủy sau thanh toán, khiếu nại, hoàn tiền trước/sau nhận hàng.
- Ví chỉ ghi nhận đúng một lần; khoản chưa hết hạn khiếu nại chưa rút được; rút đồng thời/đối soát thiếu hụt/payout timeout không chi hai lần.
- Hồi quy đơn shop, PASS COD và giữ đồ tại shop.

# B2 — Nạp ví phí COD qua PayOS

Ngày 09/11/2026. Theo quyết định mới nhất: người bán chọn **số tiền nạp**, không quy đổi số đơn ước tính.

## Hành vi

- Shop mở Ví phí COD, chọn mức 50.000/100.000/200.000/500.000đ hoặc nhập số khác. Giới hạn BE/FE: VND nguyên từ 10.000 đến 5.000.000đ.
- Tạo yêu cầu nạp với ClientRequestId, thời hạn 15 phút; hiển thị QR/trang PayOS do gateway trả về. Không tạo QR minh họa khi chưa cấu hình PayOS.
- Chỉ cho một yêu cầu chưa hết hạn đang chuẩn bị/chờ thanh toán mỗi chủ ví. Retry cùng mã/số tiền dùng lại yêu cầu; khác số tiền cùng mã bị từ chối. Sau một lần nạp có thể tạo lần mới cùng số tiền bằng mã mới.
- Có 20 yêu cầu gần nhất, mở lại thanh toán/kiểm tra sau khi reload; yêu cầu CREATING do timeout có nút thử lại cùng mã. Giao diện poll trạng thái BE mỗi 5 giây khi mở yêu cầu đang chờ; dừng khi đạt trạng thái cuối hoặc unmount. Không dùng query return/cancel để cộng tiền.
- Chỉ webhook hợp lệ mới tạo một TOP_UP trong ledger và đổi CREDITED. Đóng trang PayOS không tự hủy yêu cầu hoặc đổi số dư.

## API và cơ chế chống trùng

`/api/seller/cod-fee-wallet/top-ups`: GET lịch sử gần nhất, POST tạo/retry; `/{id}` GET trạng thái riêng tư. Chỉ chủ ví Shopper hiện tại được đọc/tạo, kiểm tra role từ DB. Endpoint cần JWT, phản hồi no-store.

Webhook giữ nguyên URL `/api/Payments/webhook`. Mã nạp dùng dải `4000000000000 + TopUpId`, tách khỏi mã đơn hàng Int32. Bộ xác minh HMAC-SHA256 dùng chung với thanh toán đơn hàng; kiểm tra mã, tiền tệ, paymentLinkId, số tiền, tài khoản nhận khi có thông tin từ link và reference ngân hàng. Chữ ký/luồng tích hợp đối chiếu [tài liệu webhook PayOS](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/) và [API chính thức](https://payos.vn/docs/api/).

Intent được lưu trước khi gọi gateway. Retry khi gateway timeout kiểm tra link đã tồn tại, không tạo intent mới. Webhook có chữ ký hợp lệ có thể khôi phục intent CREATING trước khi phản hồi link được lưu. Trình tạo link không ghi đè trạng thái đã CREDITED.

Trong một transaction: khóa chủ ví và yêu cầu nạp, kiểm tra reference đã xử lý, ghi payment event + ledger + trạng thái credit. Unique reference ngân hàng, unique TopUpId của ledger và CreditOperationId bảo vệ nhiều lớp. Các webhook đồng thời và gửi lặp chỉ tạo một dòng credit. Không cộng tiền từ GET trạng thái, URL callback hoặc kết quả tạo link.

## Ngoại lệ và đối soát

Sai số tiền, tiền về sau hạn hoặc chuyển thêm một reference mới: ghi REVIEW_REQUIRED, không cộng thêm. Nếu đã được credit trước đó, giữ trạng thái CREDITED đồng thời bật cờ cần đối soát; không mất khoản tiền đã ghi nhận. Người dùng được nhắc không chuyển thêm tiền.

Admin xem `/admin/cod-fee-top-ups` qua menu Đối soát nạp phí COD, API `/api/admin/cod-fee-top-ups/reviews?page=1`; cần role Admin hiện tại trong DB. Trang chỉ đọc reference/số tiền/mã nạp để đối chiếu. Chưa có chức năng hoàn tiền hay cộng bù thủ công cho các khoản ngoại lệ.

Migration `20261109124140_AddCodFeeTopUps`: hai bảng requests/payment events và FK nguồn nạp từ ledger. Đã áp dụng qua EF sau backup COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY. Guard downgrade từ chối xóa lịch sử nạp. Database ứng dụng không có request/payment/credit giả.

## Kiểm tra

- 43 SQL/SDK/webhook/HTTP checks đạt: range, quyền, cache retry, một pending request, private history, chữ ký/link/bank/currency sai, webhook đồng thời, double reference, sai tiền, tiền muộn, khôi phục timeout, callback sớm, route webhook dùng chung, admin đối soát và guard rollback.
- Hồi quy đơn online: 89 checks (gồm 39 HTTP); B1 ví phí: 25 checks. Tất cả dùng database riêng/gateway giả.
- FE: 168 test đạt, lint/build đạt (cảnh báo bundle lớn hiện có). SSR kiểm tra pending/credited/review/expired, QR thiếu dữ liệu, link hosted đúng origin và trang ví.
- UI thực: đăng nhập shop tổng hợp, chọn 100.000đ, tạo link từ gateway giả; ví vẫn 0đ khi PENDING. Gửi cùng webhook hai lần: UI chuyển CREDITED, ví 100.000đ, một dòng lịch sử. SQL fixture xác nhận 1 payment event + 1 credit. Fixture đã dừng/database đã dọn.

![Nghiệm thu với ngân hàng và dữ liệu giả](cod-top-up-verified-20261109.jpg)

## Vận hành

Cần khởi động lại BE bản mới; FE dev nhận mã mới. Dùng cấu hình kênh thu PayOS hiện có và cùng webhook HTTPS công khai. Return URL mặc định lấy origin của PayOS:ReturnUrl rồi trỏ `/cod-fee-wallet`; có thể đặt PayOS:CodFeeReturnUrl nếu FE ở đường dẫn khác.

Chưa thực hiện chuyển khoản thật hoặc xác minh tunnel/webhook đang hoạt động với PayOS thật trong B2 này. Không tạo link thanh toán thật bằng tài khoản người dùng trong nghiệm thu. B3 giữ phí khi có đơn và B4 chốt/giải phóng phí vẫn chưa bật.

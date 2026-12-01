# B3 — Thu cọc giữ đồ qua PayOS

Cập nhật: [B4 đã tách kiểm tra mã và xác nhận giao nhận](pickup-b4.md). Shop kiểm tra mã trước khi khách trả phần còn lại; hoàn tất giao nhận là thao tác riêng.

## Luồng hiện hành

1. Shop bật cọc 20% trong Quản lý shop. Mặc định tắt và không tự đổi cấu hình của shop khi cập nhật.
2. Khách xem báo giá BE rồi gửi yêu cầu. Món được giữ độc quyền; không giữ hay trừ ví phí trả trước.
3. Shop duyệt: tạo đúng một ý định thu cọc, hạn thanh toán 15 phút tính từ lúc duyệt. Chưa mở mã nhận khi chưa có cọc hợp lệ.
4. Khách mở QR hoặc trang PayOS trong chi tiết lượt giữ. BE dùng mã giao dịch riêng `5.000.000.000.000 + reservationId`, không trùng đơn giao hàng hay nạp ví phí. Quay về từ trang PayOS không đánh dấu đã trả tiền.
5. Webhook hợp lệ, đúng liên kết, đúng số tiền, còn thời hạn và còn giữ đúng món mới ghi nhận cọc. Chống trùng bằng mã tham chiếu ngân hàng và chỉ mục duy nhất cho khoản thu được áp dụng. Một số tiền nhận thêm không được cộng ví lần nữa.
6. Sau khi BE xác nhận cọc, khách được xem mã nhận. Shop chỉ hoàn tất khi có mã đúng và xác nhận đã giao món/thu phần còn lại tại quầy.
7. Khoản cọc chờ hết hạn khiếu nại 24 giờ sau hoàn tất. Maintenance chỉ ghi nhận phần cọc trừ hoa hồng vào số dư rút khi không có khiếu nại hay đối soát chưa xử lý. Dùng lại luồng rút tiền/ngân hàng hiện có.

| Ví dụ | Số tiền |
| --- | ---: |
| Giá gốc người bán nhập | 100.000đ |
| Giá web đã gồm hoa hồng 2,5% | 102.500đ |
| Khách cọc online 20% | 20.500đ |
| Khách trả trực tiếp tại shop | 82.000đ |
| Hoa hồng duy nhất được chốt từ cọc | 2.500đ |
| Phần cọc shop được nhận trong ví | 18.000đ |
| Tổng shop nhận gồm tiền tại quầy | 100.000đ |

Tiền thu trực tiếp tại quầy không được cộng vào ví. Khoản cọc không tạo doanh thu ảo bằng một đơn giao hàng, và không sử dụng ledger phí COD. Trạng thái `RELEASED` cùng snapshot số tiền/hoa hồng là dấu chốt phần cọc sau hạn khiếu nại.

## Hết hạn, lỗi tiền và hoàn cọc

- Không trả cọc trong 15 phút: hết hạn và giải phóng món. Tiền đến sau đó không tự phục hồi lượt giữ hoặc chiếm món của người mua mới.
- Sai số tiền, chuyển thêm hoặc tiền muộn: lưu từng khoản thu có chữ ký hợp lệ ở trạng thái đối soát. Không tự coi đã đủ cọc. Sau khoản chuyển sai không tái sử dụng mã cọc cũ; khách xử lý hoàn, hủy và tạo yêu cầu mới nếu vẫn muốn mua.
- Hủy trước nhận hoặc không đến sau khi đã trả cọc: hoàn toàn bộ cọc, chưa thu hoa hồng. Chưa thu tiền thì không tạo giao dịch hoàn tưởng tượng.
- Khách gửi tài khoản ngân hàng cho từng khoản thu được hoàn. Tài khoản được chốt khi gửi; gửi lại cùng thông tin dùng một lệnh chi. Admin đối chiếu tài khoản và duyệt tại trang Hoàn tiền và chi trả. Chỉ trạng thái cổng chi `SUCCEEDED` mới ghi đã hoàn, với cùng mã tham chiếu để tránh chuyển hai lần.
- Khiếu nại trong 24 giờ sau nhận cần lý do và liên kết bằng chứng HTTPS; tiền cọc bị giữ. Admin xử lý tại trang Đối soát thanh toán online, mục cọc nhận tại shop. Quyết định hoàn sau nhận bắt buộc xác nhận đã xử lý trả hàng và phần tiền khách trả tại quầy. DooSii chỉ hoàn khoản cọc mình đã thu; khoản tiền mặt cần shop xử lý riêng.
- Sau quyết định tiếp tục chi trả shop, vẫn chờ đủ 24 giờ; không giải ngân sớm. Cùng một lượt không tạo lại khiếu nại đã giải quyết.

## API và xử lý cổng

- GET `/api/pickup-deposits/{reservationId}`: trạng thái cọc, thời hạn UTC, các khoản thu và tiến độ hoàn; chỉ người liên quan/Admin được xem. Không lộ thông tin QR hoặc tài khoản ngân hàng người mua cho shop.
- POST `/{reservationId}/qr`: chỉ người mua tạo thanh toán; lỗi cấu hình trả 503, không hiển thị QR giả. Liên kết được lưu để gửi lại không tạo ý định mới.
- POST `/receipts/{receiptId}/refund`: người mua gửi tài khoản nhận hoàn cho đúng khoản thu, số tiền do BE xác định.
- POST `/{reservationId}/dispute`: người mua khiếu nại có bằng chứng.
- GET `/reviews`, POST `/{reservationId}/resolve`: Admin xem đối soát và xử lý khiếu nại, kiểm tra quyền hiện tại và version; không tự xử lý giao dịch của mình.
- Dùng webhook chung POST `/api/Payments/webhook`; không cần đăng ký một URL webhook mới chỉ vì mở cọc. Luồng đơn giao hàng và nạp ví phí vẫn định tuyến theo khoảng mã riêng.

Không giữ khóa SQL trong lúc gọi PayOS. Lease ngắn chống hai yêu cầu tạo link cùng lúc; lỗi tạo link sẽ kiểm tra link hiện có bằng cùng mã giao dịch. Webhook đến trước khi BE lưu được liên kết từ SDK sẽ được yêu cầu gửi lại, không tự gắn một liên kết chưa biết vào lượt giữ. Đồng bộ ngân hàng thực hiện bằng gateway chi và cơ chế đối soát hiện có.

Thời hạn link và xác minh chữ ký được đối chiếu với [API payOS](https://payos.vn/docs/api/) và [tài liệu chữ ký webhook](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/). Không dùng redirect của trình duyệt làm bằng chứng thanh toán.

## Dữ liệu và vận hành

Migration `20261110054220_AddPickupDepositPayments` bổ sung `order.PickupDeposits`, `order.PickupDepositPayments`, hạn cọc trên lượt giữ và nguồn hoàn `PICKUP_REFUND` trên lệnh chi ngân hàng. Có ràng buộc trạng thái/số tiền, duy nhất khoản áp dụng và duy nhất lệnh hoàn theo khoản thu. Down chặn khi đã có ý định/hạn thanh toán cọc để tránh bỏ lịch sử tài chính.

Đã xác minh DoosiiDb local ở migration B3. Lượt lịch sử duy nhất vẫn được giữ; 0 ý định cọc, 0 khoản thu cọc, 0 lệnh hoàn cọc và 0 shop đang bật cọc trong DB thật. Không tạo dữ liệu thử, tiền giả hay gọi chuyển tiền thật trong DB này. Các DB fixture được dọn sau kiểm thử.

Bản sao COPY_ONLY/CHECKSUM đã RESTORE VERIFYONLY thành công: `C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\DoosiiDb_before_PickupDepositPayments_20261110_AC0F7ABB07A540E1ACA372CE16DD9B76.bak`. Bản sao trước thay đổi cấu hình cọc vẫn được giữ theo báo cáo B2. Không sửa appsettings hoặc thông tin đăng nhập cổng.

Khởi động lại BE nếu đang chạy bản cũ. Thu tiền thật cần PayOS đã cấu hình và URL webhook công khai đang hoạt động; kênh chi cần cấu hình riêng. Các giới hạn trước đây về bản B2 chưa mở thu cọc được thay thế bằng luồng trong báo cáo này.

## Nghiệm thu

| Bộ kiểm tra | Đạt |
| --- | ---: |
| Pickup B3 SQL/HTTP/SDK giả, thu cọc, hoàn, khiếu nại và rút tiền | 104 |
| Pickup B1/B2 SQL/HTTP, ví phí và 8 tranh mua pickup–COD–online | 132 |
| Lệnh hoàn/rút tiền cũ, đã gồm HTTP/JWT và SDK chi giả | 50 |
| Thanh toán giao hàng PayOS SQL/HTTP | 128 |
| Nạp ví phí PayOS SQL/HTTP/SDK giả | 43 |
| Schema pickup, DTO và migration Up/Down | 35 |
| **Tổng BE** | **492** |
| FE unit/API | 179 |

Đã thử 6 webhook trùng chạy đồng thời; 3 lượt thanh toán tranh với hủy; rollback khi lỗi ghi khoản thu rồi nhận lại webhook; mã QR được dùng lại; timeout tạo link được khôi phục; sai chữ ký/liên kết/tài khoản; sai số tiền/tiền đến muộn/chuyển thêm; hết hạn đúng phút 15; hủy đã trả cọc; no-show; khiếu nại/hoàn hoặc tiếp tục chi; mốc 24 giờ; hoàn và rút tiền gửi lại không tạo lệnh thứ hai. Chỉ 18.000đ mỗi món mẫu đi vào ví thay vì cộng cả tiền tại quầy.

Build BE 0 warnings/errors; FE lint/build qua, còn cảnh báo bundle lớn đã có trước. SSR xác minh số tiền, quyền xem mã/hoàn tất khi đã trả cọc, chặn khi đối soát và nhãn lệnh hoàn cọc. Chưa nghiệm thu chuyển khoản ngân hàng thật hoặc toàn bộ thao tác trình duyệt với tài khoản thật.

Hiệu chỉnh số liệu: 50 ca của bộ lệnh chi đã bao gồm 13 ca HTTP và 4 ca SDK, nên không cộng thêm hai nhóm này lần nữa.

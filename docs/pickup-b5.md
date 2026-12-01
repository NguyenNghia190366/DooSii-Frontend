# B5 — Hoàn cọc, khiếu nại và đối soát chi

## Luồng hoàn cọc

1. Hủy trước nhận, no-show hoặc khiếu nại được kết luận hoàn: khoản cọc đã áp dụng chuyển REFUND_DUE, chưa được coi là đã chuyển tiền.
2. Tiền muộn/sai/chuyển thêm vẫn có từng hồ sơ khoản thu để hoàn riêng; không phục hồi lượt giữ đã hết hạn, không cộng số dư shop thêm lần nữa.
3. Khách gửi tài khoản nhận hoàn trong chi tiết lượt giữ. BE lấy đúng số tiền từ khoản thu, dùng duy nhất một BankTransfer theo khoản thu. Gửi lại không tạo lệnh thứ hai.
4. Admin đối chiếu ở Hoàn tiền và chi trả. Có liên kết từ hồ sơ cọc sang danh sách lệnh chi đã lọc đúng lượt giữ, cùng mã tham chiếu DooSii, mã cổng và mã ngân hàng nếu đã có.
5. Nếu thông tin chưa đúng và lệnh chưa gửi chi, Admin chọn Yêu cầu khách sửa tài khoản. Lệnh về NEEDS_CORRECTION, bỏ phê duyệt cũ, không được dispatch.
6. Khách sửa tài khoản bằng version hiện tại; lệnh về PENDING_APPROVAL và phải được Admin duyệt lại. Giữ nguyên ID, số tiền và mã tham chiếu của lệnh.
7. READY chỉ là đã duyệt. SUBMITTING/PROCESSING/REVIEW_REQUIRED/FAILED chưa phải đã hoàn. Chỉ kết quả SUCCEEDED khớp mã tham chiếu, số tiền, ngân hàng, tài khoản và mã cổng mới ghi nhận RefundedAt.

Khách có thể sửa khi còn PENDING_APPROVAL hoặc NEEDS_CORRECTION và chưa có lượt gửi chi. READY phải được Admin trả về sửa trước. Từ lượt gửi đầu tiên, tài khoản không được đổi dù cổng còn báo lỗi. Thao tác sửa/duyệt dùng CAS; một lần sửa làm version duyệt cũ hết hiệu lực.

## Đối soát lỗi ngân hàng

- Timeout sau khi cổng đã nhận lệnh: giữ tiền ở trạng thái cần đối soát, tra cứu lại cùng mã tham chiếu. Không gửi lại bằng mã mới.
- Kết quả sai số tiền/tài khoản/BIN/mã lệnh: không ghi nhận đã hoàn.
- Admin có thể tra cứu lại lệnh FAILED; worker không tự gửi lại lệnh thất bại. Việc tra cứu không tạo một lượt chuyển tiền mới.
- Nếu cổng tiếp tục xác nhận FAILED hoặc chưa có bằng chứng thành công, hồ sơ vẫn cần Admin/ngân hàng xử lý. B5 không tự tạo lệnh chi thứ hai để thay thế một lệnh cũ.
- Lỗi ghi DB sau khi ngân hàng đã xử lý: kết quả nội bộ và lịch sử cùng rollback; lần sau tra cứu lại chính lệnh đó, không phát sinh khoản chi thứ hai.

Kênh chi tắt vẫn có thể tiếp nhận và duyệt hồ sơ nhưng chưa thực hiện chuyển tiền. Chế độ TEST luôn hiển thị mô phỏng, không được hiểu là có giao dịch ngân hàng thật. Cơ chế mã tham chiếu và idempotency được đối chiếu với [API lệnh chi payOS](https://payos.vn/docs/api/); không suy luận thành công từ việc gửi request.

## Khiếu nại và đóng băng

- Khách khiếu nại trong 24 giờ từ lúc hoàn tất giao nhận, cần lý do và bằng chứng HTTPS. API trả quyền khiếu nại và thời hạn từ BE; FE dùng giờ máy chủ để hiển thị.
- DISPUTED giữ phần tiền của lượt đó khỏi số dư rút. Maintenance không tất toán, và chưa được yêu cầu/duyệt hoàn khoản cọc gốc khi Admin chưa giải quyết. Các khoản chuyển thêm không phải cọc gốc được đối soát riêng.
- Admin chỉ có một quyết định thắng khi hai người xử lý đồng thời. Gửi lại đúng quyết định đã lưu trả về kết quả hiện tại, không ghi quyết định/thông báo lần hai.
- Quyết định REFUND cần xác nhận đã xử lý trả hàng và phần tiền khách trả tại quầy. DooSii chỉ hoàn khoản cọc đã thu online; quyết định chưa phải kết quả ngân hàng.
- Quyết định RELEASE không bỏ qua hạn 24 giờ hoặc đối soát chưa hoàn thành. Đóng băng chỉ áp dụng khoản cọc đang tranh chấp; tiền hợp lệ từ các lượt khác không bị khóa toàn ví.
- Ví shop giữ dòng lịch sử tranh chấp/hoàn cọc. Hoàn cọc không cộng doanh thu hay trừ thêm hoa hồng/ví phí.

Ví dụ giá gốc 100.000đ: giá web 102.500đ, cọc 20.500đ, trả tại quầy 82.000đ. Nếu hoàn cọc, khách được hoàn đủ 20.500đ, chưa thu hoa hồng; nếu đủ điều kiện chi trả shop thì phần cọc vào ví là 18.000đ sau hoa hồng duy nhất 2.500đ.

## Lịch sử và giao diện

Lưu các mốc tạo ý định, nhận/đối soát tiền, hoàn tất giao nhận, đóng băng, quyết định Admin, yêu cầu hoàn, sửa tài khoản, duyệt chi, kết quả cổng và tất toán. Lịch sử ghi cùng transaction với trạng thái tài chính, có khóa sự kiện để chống trùng.

Khách thấy trạng thái hoàn, tài khoản đã gửi được che bớt số, yêu cầu sửa và tiến trình ngân hàng. Shop chỉ thấy tiến trình hoàn, không đọc được tài khoản ngân hàng nhận hoàn của khách. Trạng thái cọc/hoàn/khiếu nại đang xử lý được cập nhật khi trang còn mở; tài khoản hoặc phiên đăng nhập đổi sẽ hủy request cũ.

Admin có hai tab hồ sơ đang xử lý và lịch sử đã xử lý. Mỗi hồ sơ nối sang danh sách lệnh chi của lượt giữ tương ứng. Lệnh đã gửi không hiển thị thao tác sửa; lệnh thất bại có thao tác tra cứu cùng mã lệnh.

## API bổ sung

- PUT `/api/pickup-deposits/receipts/{id}/refund-destination`: người mua sửa ngân hàng bằng version khi lệnh còn được sửa.
- POST `/api/admin/bank-transfers/{id}/request-correction`: Admin trả yêu cầu hoàn cọc về sửa trước khi gửi chi, cần version và giải trình.
- GET `/api/pickup-deposits/reviews?status=pending|resolved&page=1`: tách hàng chờ và lịch sử.
- GET `/api/admin/bank-transfers?pickupReservationId={id}`: danh sách lệnh chi của đúng lượt giữ.
- GET chi tiết cọc bổ sung thời hạn/quyền khiếu nại, version trạng thái, lịch sử xử lý, quyền sửa tài khoản và thông tin tiến trình hoàn.

Các API yêu cầu quyền hiện tại trong DB; không tự duyệt hoặc giải quyết giao dịch của mình. Version hoặc quyền sửa từ FE chỉ phục vụ hiển thị, BE luôn kiểm tra lại trước khi thay đổi.

## Dữ liệu và cập nhật local

Migration `20261110070337_AddPickupDepositResolutionAudit` thêm bảng order.PickupDepositEvents và thời điểm/quyết định/phiên bản yêu cầu xử lý tranh chấp. Có FK, khóa sự kiện duy nhất, ràng buộc dữ liệu quyết định và chặn Down khi có lịch sử mới (51054). Không tạo lịch sử giả cho hồ sơ cũ.

Đã backup COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY trước khi áp dụng: `C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\DoosiiDb_before_PickupRefundsB5_20261110_E0791518090848B9A8201093D46E35C8.bak`.

Đã xác minh DoosiiDb ở migration B5: giữ nguyên 1 lượt lịch sử, 0 ý định cọc, 0 khoản thu cọc, 0 audit cọc và 0 lệnh hoàn cọc trong DB thật. Không sửa khóa/config PayOS, không chuyển tiền hoặc tạo dữ liệu mô phỏng trong DB thật. Khởi động lại BE nếu đang chạy bản cũ và sử dụng FE mới để có màn hình sửa/đối soát.

## Nghiệm thu

| Bộ hiện hành | Đạt |
| --- | ---: |
| Pickup có cọc B3/B4/B5 SQL/HTTP, hoàn/chi, khiếu nại và rút tiền | 193 |
| Trong đó: 51 kiểm tra B5 sửa ngân hàng/đối soát/đóng băng/audit/lỗi/concurrency | đã gồm phía trên |
| Pickup B1/B2/B4 không cọc, ví phí, giao nhận và tranh mua | 163 |
| Lệnh hoàn/rút tiền cũ, gồm HTTP/JWT và SDK chi giả | 50 |
| Model/DTO/migrations Up/Down | 35 |
| **Tổng BE** | **441** |
| FE unit/API | 186 |

51 ca B5 gồm: đóng băng và chặn rút; chặn hoàn cọc gốc lúc đang tranh chấp; quyết định gửi trùng; sửa ngân hàng có CAS và duyệt lại; sửa tranh với dispatch; hai lần sửa tranh nhau; timeout sau khi cổng nhận; kết quả không khớp; FAILED được tra cứu nhưng không gửi lại; lỗi audit sau ngân hàng thành công; lỗi audit lúc đóng băng; hai quyết định Admin trái nhau; tranh chấp tại đúng mốc 24 giờ tranh với maintenance; che tài khoản khỏi shop và nối lịch sử đã xử lý. Các ca HTTP kiểm tra thêm quyền, JSON cấm đổi số tiền, duyệt version cũ và kết quả chi giả.

Build BE 0 warnings/errors; FE lint/build và SSR qua, còn cảnh báo bundle lớn đã có trước. Test dùng SQL tạm và PayOS/ngân hàng mô phỏng, tự dọn DB sau kiểm thử. Chưa nghiệm thu chuyển khoản thật hoặc toàn bộ tương tác trình duyệt với tài khoản thật.

Số lượng trong mỗi bộ là tổng của bộ đó, không cộng lặp các nhóm con HTTP/SDK. Báo cáo B3 đã được sửa số tổng của bộ lệnh chi theo cách tính này.

# Nghiệm thu PASS COD và giữ đồ tại shop — 07/11/2026

Kết quả đạt trong phạm vi HTTP/JWT/SQL của code hiện tại và render SSR của FE. Dữ liệu trong DB thử dùng một lần; không tạo đơn giả hoặc giữ hàng trong DoosiiDb, không gọi PayOS/Cloudinary/ngân hàng thật. Không phải đợt nghiệm thu thao tác trình duyệt hay cấu hình production.

## Tranh mua và quyền sở hữu lượt giữ

| Ca | Kết quả |
|---|---|
| Hai người cùng mua một bài PASS | Một đơn thắng, một phản hồi xung đột; PassOrderLock trỏ đúng đơn thắng. |
| Bốn người cùng mua PASS, 3 vòng/món khác nhau | Mỗi vòng 1 response 200, 3 response 409; SQL có đúng một OrderItem của món và một lock đúng chủ. |
| Người thắng gửi lại đồng thời cùng yêu cầu | Hai response trả cùng order ID; không tạo đơn mới. |
| Hủy PASS trước gửi | Nhả đúng lock; có thể mua lại bằng báo giá mới. |
| Gửi PASS và thu đủ COD | COD_COMPLETED, PASS SOLD, lock đã dọn; không tạo escrow. Hủy sau gửi bị chặn. |
| Hai lượt giữ cùng được shop duyệt | Chỉ một ACCEPTED, phía còn lại xung đột; món chỉ có một lượt giữ. |
| Bốn retry cùng yêu cầu giữ | Một lần tạo, các lần sau cùng reservation ID. |
| Duyệt giữ tranh checkout COD | Một bên thắng; ReservedOrderId và ReservedPickupReservationId không đồng thời có giá trị. |
| Duyệt giữ tranh checkout PAYOS chưa thanh toán | Một response 200, một 409; đúng một chủ khóa trong SQL; không phát sinh escrow khi chưa trả tiền. Hủy sau tranh chấp giải phóng đúng lượt giữ, món trở lại AVAILABLE. |
| Nhận hàng bằng mã tranh với hủy | Chỉ một chuyển trạng thái thành công, phía còn lại bị xung đột. |
| Xác nhận nhận hàng hai lần đồng thời | Không giao/hoàn tất món hai lần. |

PASS_POST và SHOP_PRODUCT là hai nguồn riêng. Không có cơ chế suy ra hai bản ghi khác nhau là cùng một món ngoài đời. Giữ đồ tại shop chỉ áp dụng sản phẩm shop, không áp dụng bài PASS.

## Các nhánh khác đã kiểm

- Quyền buyer/seller/admin/Banned; không đọc mã riêng của người khác hoặc tự giữ món của mình.
- Mã nhận sáu số, sai mã/giới hạn thử và khóa 429; snapshot và version cũ.
- Hết hạn chờ duyệt/nhận hàng, worker nhả đúng món, không nhả lượt giữ của đơn khác.
- Đổi vị trí shop chặn hoàn tất tại địa điểm cũ; hủy/xung đột trước khi chấp nhận.
- Giao COD lỗi → giao lại/hoàn về; chưa nhận lại món thì không nhả lock; trả hàng theo thời hạn/quyền/chứng từ.
- Thông báo/outbox, retry khi push lỗi, publish đồng thời và không rò mã nhận vào realtime.

## Kết quả chạy

| Bộ | Số kiểm tra đạt |
|---|---:|
| PickupChecks — HTTP/JWT/SQL/hành vi, gồm PASS và ca tranh mua mới | 246 |
| OrderSourceChecks — migration, snapshot, PASS COD, retry | 37 |
| DeliveryChecks — giao lỗi, giao lại, hoàn về | 20 |
| ReturnChecks — trả hàng, phân quyền, thời hạn, migration | 35 |
| **Tổng BE** | **338** |

- FE 159 tests đạt; lint sạch, build đạt. Cảnh báo bundle lớn hiện có vẫn còn.
- `pickup-render-check.mjs` đạt: quyền thao tác, mã riêng, trạng thái đóng, thay đổi địa điểm và chỉ đường theo snapshot.
- `local-commerce-render-check.mjs` đạt: pickup API hiện tại và đường dẫn commerce API không dùng giữ đồ local cũ.
- Các project BE build 0 warnings/errors. Ca chặn rollback khi outbox đang chờ cố ý phát SQL error 51011; đã được test bắt và xác nhận đạt, không phải lỗi còn tồn tại.
- Chỉ thay đổi test: thêm các vòng PASS tranh mua và ca pickup tranh PAYOS, thêm log từng ca; kỳ vọng phân trang của fixture cập nhật từ 2 thành 3 vì có thêm lượt pickup PAYOS đã hủy. Không sửa/nới quy tắc ứng dụng để test qua.

## Dấu vết và an toàn dữ liệu

- Log/kết quả trong BE/.build-part7/pass-pickup-acceptance; log cuối Pickup là Doosii.PickupChecks-final.log. Bản test cuối chứa ca mới ở BE/.build-part7/pass-pickup-final.
- DB DoosiiOrderSourcesTest_GUID, DoosiiPickupHttpTest_GUID, DoosiiDeliveryTest_GUID, DoosiiReturnsTest_GUID tự xóa sau chạy.
- DoosiiDb vẫn 5 đơn, 0 BankTransfers. Không cần deploy lại vì chỉ bổ sung kiểm thử.
- Tính năng hiện tại là giữ đồ không thu cọc: khách trả tiền tại quầy, shop xác nhận nhận đủ tiền cùng mã. Không có nghiệm thu tiền cọc/hoàn cọc online trong đợt này.

Trước phát hành vẫn cần kiểm giao diện thật và startup ứng dụng trên môi trường triển khai, đặc biệt pepper/key ring/Data Protection bền vững cho mã nhận. Không suy kết quả fixture thành xác nhận cấu hình production.

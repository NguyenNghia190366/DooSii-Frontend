> [!NOTE]
> **Historical Milestone (Pickup B1):** Đặt cọc online (pickupDepositApi.js) đã được triển khai ở các bước B2–B6. Xem [pickup-b6.md](./pickup-b6.md) và [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# B1 — Giữ đồ miễn phí, đến shop lấy

Hoàn thiện ngày 10/11/2026. Chưa bật đặt cọc online.

## Luồng mới

1. Khách xem giá web đã gồm phí dịch vụ, chọn giờ đến từ 30 phút đến 24 giờ tới, nhập tên/điện thoại và xem lại trước khi gửi. Tối đa 3 lượt còn hiệu lực.
2. BE kiểm tra phiên bản món, quyền và shop; lưu giá web, phí hoa hồng, tên/địa chỉ/tọa độ shop và giờ hẹn. Lượt mới **khóa món ngay khi gửi thành công**, đồng thời giữ 2,5% giá gốc từ ví phí shop trong cùng giao dịch SQL.
3. Shop phản hồi trong tối đa 2 giờ hoặc trước giờ hẹn, tùy hạn nào đến trước. Không có mã nhận khi còn chờ. Shop chấp nhận thì mã riêng của khách được cấp, hạn đến nhận là giờ hẹn + 30 phút. Khách chờ shop đồng ý trước khi ghé.
4. Khách xem/kiểm tra món và thanh toán giá web tại quầy, sau đó cung cấp mã nhận. Shop xác nhận đã nhận đủ tiền và nhập mã để hoàn tất. Món SOLD và phí được thu từ khoản giữ trong cùng giao dịch, không tạo khoản thu online hay tiền bán hàng có thể rút giả.
5. Shop từ chối, khách/shop hủy hoặc quá hạn thì mở đúng món và trả đúng khoản phí đang giữ. Gửi lại cùng thao tác không thu/trả hai lần.

Ví dụ: giá gốc 100.000đ → giá web 102.500đ. Ví shop giữ 2.500đ lúc tạo lượt; khách không nạp ví thay shop và không trả cọc. Nhận thành công thu 2.500đ, nên shop nhận ròng 100.000đ từ giao dịch. Hủy/hết hạn trả khoản giữ; không phát sinh thu phí.

## Các chốt bảo vệ

- Thiếu phí trả 409 `COD_FEE_INSUFFICIENT`, chưa lưu lượt/khóa món/biến động ví; shop nhận thông báo cần nạp.
- Chung một ví phí cho COD và giữ tại shop. Khoản phí có `PickupReservationId` riêng, không giả làm order COD. Lịch sử ví dẫn tới đúng lượt giữ.
- Khóa tài khoản ví theo thứ tự ID trước món/lượt giữ; đồng bộ với checkout COD và online, kể cả khi checkout dọn lượt giữ vừa hết hạn.
- Giá và nơi nhận lưu ở thời điểm tạo lượt mới. Chỉnh giá không đổi lịch sử; thay vị trí shop thì phải hủy và tạo lại, không âm thầm chuyển địa điểm hẹn.
- Mã nhận chỉ khách được xem sau khi shop duyệt, mã được bảo vệ tại máy chủ. Nhập sai 5 lần khóa thử trong 15 phút; chỉ mã đúng và xác nhận thu tiền mới hoàn tất.
- Mất điều kiện bán hoặc tài khoản bị khóa: maintenance hủy lượt và trả phí. Nhắc shop trước hạn phản hồi 15 phút; nhắc hai bên khi gần giờ hẹn 30 phút. Sự kiện được chống trùng qua outbox hiện có.
- Lượt cũ có phí snapshot NULL vẫn theo lịch sử cũ: không khóa thêm lúc PENDING, không thu phí hồi tố. Khi duyệt lượt mới, các yêu cầu cũ khác cho cùng món được đóng theo cơ chế cũ.

## Dữ liệu và migration

`20261110013008_AddPickupPrepaidFees` thêm `CommissionFeeSnapshot` nullable vào `store.PickupReservations` và FK nullable `PickupReservationId` vào `[order].CodFeeEntries`. Ràng buộc nguồn phí chỉ cho đúng một nguồn order hoặc pickup; lượt mới đang hiệu lực có chỉ mục duy nhất theo món. Điều chỉnh ràng buộc snapshot để lưu nơi nhận từ lúc PENDING. Không chuyển đổi tiền hoặc thu hồi phí của dữ liệu cũ.

Down chặn bỏ schema khi đã có lịch sử giữ phí mới (51046). Sao lưu COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY trước khi cập nhật DB local. Khởi động lại BE để dùng code và background maintenance mới.

Đã áp dụng migration vào DoosiiDb local và xác minh không có lượt/biến động phí mô phỏng được tạo trong DB thật; các DB kiểm thử đã dọn sạch.

## Nghiệm thu

| Bộ hiện hành | Kết quả |
| --- | ---: |
| Pickup B1 SQL + HTTP/JWT, phí/expiry/code/snapshot/legacy | 82 đạt |
| Schema pickup cũ, Up/Down và ràng buộc | 35 đạt |
| COD giữ/thu/trả phí và tranh số dư | 43 đạt |
| Online shop SQL + HTTP/JWT | 128 đạt |
| FE unit/API | 173 đạt |

Đã thử 8 lượt bắt đầu đồng thời giữa pickup–COD–online trên cùng món, nhiều lượt tranh 2.500đ phí cuối, request/complete replay, sai mã/khóa mã, hủy/từ chối/quá hạn/no-show, nhắc hạn trùng, thay giá/địa chỉ, mất điều kiện và gây lỗi tại HOLD/CHARGE/RELEASE. Không để lại lượt/món/tiền lệch nhau khi rollback.

Build BE 0 warnings/errors, FE lint/build và SSR lịch sử ví qua. Cảnh báo bundle lớn vẫn như trước. Các fixture đều là DB tạm, tiền mô phỏng; không gọi ngân hàng thật và không tạo dữ liệu test trong DoosiiDb. Không phải nghiệm thu toàn bộ thao tác trên trình duyệt. Bộ HTTP cũ `Doosii.PickupChecks` có giả định PENDING chưa giữ món và là hợp đồng trước B1; bộ hiện hành cho thay đổi này là `Doosii.PickupFeeChecks` và `Doosii.PickupSchemaChecks`.

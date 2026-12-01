# B4 — Kiểm tra mã trước, nhận tiền và giao món sau

Cập nhật: [B5 hoàn thiện hoàn cọc, khiếu nại và đối soát chi](pickup-b5.md), gồm sửa tài khoản trước chi và lịch sử xử lý.

## Luồng đã triển khai

1. Khách mở mã nhận riêng khi lượt giữ còn hiệu lực; lượt có cọc cần BE xác nhận cọc hợp lệ trước.
2. Shop chọn **Kiểm tra mã nhận**, nhập mã 6 số và xác nhận kiểm tra. BE lưu thời điểm và người kiểm tra mã, giữ trạng thái ACCEPTED. Đây là xác minh quyền nhận lượt giữ, không phải xác minh CCCD hay xác nhận đã nhận tiền/hàng.
3. Khách kiểm tra món, đồng ý nhận rồi thanh toán phần còn lại tại shop. Mã đúng chưa làm mất quyền hủy trước nhận theo chính sách hiện hành.
4. Sau khi kiểm tra mã, shop mới có nút **Xác nhận đã thu đủ tiền và giao món**. Màn hình hiển thị đúng phần phải trả tại quầy; shop xác nhận đã thực nhận đủ tiền và giao đúng món.
5. BE kiểm tra lại quyền, phiên bản, thời hạn, nơi nhận, quyền giữ món và tình trạng cọc trước khi hoàn tất. Món chuyển SOLD và thời điểm giao nhận được ghi nhận.
6. Với cọc online, hạn khiếu nại 24 giờ bắt đầu từ lúc hoàn tất giao nhận, không phải lúc kiểm tra mã. Hết hạn và không có tranh chấp/đối soát mới chốt phần cọc trừ hoa hồng vào số dư rút. Luồng rút/ngân hàng B3 được giữ nguyên.

Ví dụ giá web 102.500đ: khách đã cọc 20.500đ, chỉ trả 82.000đ tại quầy. Sau đủ điều kiện, phần cọc shop được nhận là 18.000đ sau hoa hồng duy nhất 2.500đ. Không cộng tiền tại quầy vào ví, không thu thêm phí khi kiểm tra mã.

## Tách biệt hai thao tác trên BE

POST `/api/pickup-reservations/{id}/verify-code`:

```json
{
  "version": "VERSION_TU_CHI_TIET_LUOT_GIU",
  "pickupCode": "012345"
}
```

Chỉ shop hiện tại của món được kiểm tra. Sai mã 5 lần khóa thử trong 15 phút; không coi lỗi cấu hình bảo vệ mã là khách nhập sai. Kiểm tra đúng không hoàn tất, không thu phí, không tạo thời hạn giải ngân và không đổi hạn đến nhận. Gửi lại cùng mã hợp lệ trả lại kết quả đã kiểm tra, không đổi thời điểm hoặc gửi thông báo lần hai.

POST `/api/pickup-reservations/{id}/complete` dùng version mới từ kết quả kiểm tra mã:

```json
{
  "version": "VERSION_TU_KET_QUA_KIEM_TRA_MA",
  "amountReceivedAtStore": 82000,
  "confirmedPaymentReceived": true,
  "confirmedItemHandedOver": true
}
```

BE yêu cầu đã kiểm tra mã bởi đúng shop, hai xác nhận đều đúng và số tiền nhận tại quầy khớp snapshot còn lại. Đây là khai báo của shop sau khi kiểm tra tiền thực nhận; BE không tự kiểm chứng tiền mặt/chuyển khoản trực tiếp.

Không nhận `pickupCode` trong request complete nữa. Client cũ gửi hợp đồng một bước bị từ chối; không tự kiểm tra mã và hoàn tất trong cùng request. Các DTO cấm trường lạ, nên request verify không thể kèm xác nhận thanh toán để đi tắt.

Các trường `pickupCodeVerifiedAt`, `pickupCodeVerifiedById` xuất hiện trong chi tiết/danh sách. Mã, hash và dữ liệu bảo vệ mã vẫn không xuất hiện trong DTO thông thường, URL hay thông báo. Sau khi shop đã kiểm tra mã, endpoint đọc mã riêng không tiếp tục hiển thị lại. FE tự kiểm tra thay đổi ở lượt đang hiệu lực để hai bên cập nhật trạng thái.

## Hủy, hết hạn và tranh chấp

- Kiểm tra mã rồi khách từ chối món: vẫn hủy trước nhận; giữ lịch sử đã kiểm tra mã. Lượt không cọc trả khoản phí đang giữ một lần. Lượt có cọc chuyển sang hoàn toàn bộ cọc đã thu, không thu hoa hồng.
- Kiểm tra mã rồi không hoàn tất: hạn giữ ban đầu vẫn áp dụng. No-show sau kiểm tra mã không tự chuyển thành đã nhận hàng; cọc vẫn được xử lý hoàn theo B3.
- Đổi nơi nhận, mất điều kiện tài khoản/shop, cọc chưa đủ hoặc cần đối soát: không được hoàn tất dù trước đó đã kiểm tra mã.
- Hai lần kiểm tra mã hoặc hoàn tất chạy đồng thời không tạo hai lần xác nhận, thu phí hay tất toán. Kiểm tra mã tranh với hủy không biến lượt hủy thành đơn đã bán.
- Khiếu nại, hoàn tiền và rút tiền sau giao nhận tiếp tục dùng cơ chế B3. Xác nhận hoàn tất gửi lại không đổi mốc 24 giờ.

## Dữ liệu và vận hành

Migration `20261110061926_AddPickupCodeVerification` thêm hai trường nullable cho thời điểm/người kiểm tra mã vào store.PickupReservations, FK đến người dùng và ràng buộc thời gian/trạng thái/chủ shop. Down chặn khi có lịch sử kiểm tra mã (51053).

Không tự gán đã kiểm tra mã cho lượt cũ. Lịch sử hoàn tất trước B4 được giữ nguyên; lượt cũ còn hiệu lực phải thực hiện bước kiểm tra trước khi hoàn tất theo luồng mới.

Đã sao lưu COPY_ONLY/CHECKSUM, RESTORE VERIFYONLY rồi cập nhật DB local. Bản sao đã xác minh: `C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\DoosiiDb_before_PickupHandover_20261110_3F8C7E426BEF4E5CBEBB2BB7B3323ACA.bak`. Sau migration: 1 lượt lịch sử, 0 lượt được gán kiểm tra mã, 0 ý định/khoản thu/lệnh hoàn cọc trong DB thật. Không thay cấu hình PayOS, không tạo tiền thử hay gọi ngân hàng thật.

Khởi động lại BE nếu đang chạy bản cũ; sử dụng FE mới cùng API mới vì hợp đồng complete đã tách thành hai bước.

## Nghiệm thu

| Bộ kiểm tra hiện hành | Đạt |
| --- | ---: |
| Pickup B1/B2/B4 SQL/HTTP, mã/khóa mã, CAS, hủy/hết hạn, ví phí và tranh mua | 163 |
| Trong đó: kiểm tra mã và giao nhận B4, audit, quyền, hủy/expiry và các thao tác đồng thời | 29 |
| Pickup có cọc B3/B4 SQL/HTTP, hoàn tiền, khiếu nại, chi trả và rút tiền | 125 |
| Schema/DTO và migration Up/Down | 35 |
| **Tổng BE** | **323** |
| FE unit/API | 182 |

Đã kiểm tra: mã đúng chưa bán món/thu phí/mở giải ngân; khóa sau 5 lần sai; kiểm tra mã trùng; quyền shop/khách; complete trước verify và client một bước bị chặn; thiếu xác nhận hoặc sai số tiền bị chặn; hủy/no-show sau verify; đổi địa chỉ/tài khoản bị khóa giữa hai bước; hoàn tất đồng thời; hạn khiếu nại tính từ giao nhận trễ hơn lúc kiểm tra mã; mốc đúng 24 giờ vẫn giữ tiền và không tất toán hai lần.

Build BE 0 warnings/errors; FE lint/build và SSR qua, còn cảnh báo bundle lớn đã có trước. Các DB fixture tự dọn sau kiểm thử; không có DB pickup tạm còn lại. Nghiệm thu dùng PayOS/kênh chi mô phỏng, chưa thao tác toàn luồng trên trình duyệt với tài khoản/ngân hàng thật.

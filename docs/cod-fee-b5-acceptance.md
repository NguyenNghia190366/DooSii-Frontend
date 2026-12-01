# B5 — Giao diện và nghiệm thu ví phí COD

Ngày 09/11/2026. Phạm vi ví phí COD của shop, kế thừa B1–B4. Dữ liệu tổng hợp và gateway PayOS giả; không chuyển khoản thật, không tạo tiền thử trong DoosiiDb.

## Giao diện

- Menu Ví phí COD, ba số dư khả dụng/đang giữ/đã thu, lịch sử có liên kết đúng đơn và phân trang.
- Bổ sung nhắc nạp khi khả dụng bằng 0, liên kết tới phần nạp tiền trong trang; không nhầm khoản đang giữ với tiền đã thu.
- Thông báo thiếu phí xuất hiện ở chuông của đúng shop, bấm vào tới ví phí và đánh dấu đã đọc.
- Khách thấy lý do không tạo được đơn; không bị yêu cầu nạp tiền vào ví của shop.
- Chi tiết COD bỏ dòng phí dịch vụ 0đ gây hiểu nhầm (EscrowFee COD là 0, hoa hồng riêng đã nằm trong giá web và được giữ từ ví shop). Đơn online tiếp tục hiển thị phí ký quỹ/đã gồm trong giá theo dữ liệu đơn.
- Sửa câu phí ship thành “đã tính trong tổng tiền”, tránh khẳng định đã thu khi chưa thanh toán.

## Nghiệm thu trực tiếp

FE 5178/API 5260 riêng, database `DoosiiTopUpTest_*`; shop/người mua tổng hợp đăng nhập qua giao diện. Ví, Orders, Notifications, shipping settings và delivery issue dùng controller/service thật; Auth và gateway là fixture.

1. Khách nhập địa chỉ/tỉnh và đặt COD khi shop có 0đ → hiện thông báo thiếu phí, “Đơn chưa được tạo”.
2. Shop nhận thông báo qua chuông; mở đúng trang Ví phí COD. Ví có nhắc nạp khi hết khả dụng.
3. Shop tạo yêu cầu nạp giả 10.000đ; gửi cùng webhook hai lần. Ví chỉ cộng 10.000đ, một payment event và một TOP_UP.
4. Khách bấm lại đặt COD → tạo đơn thành công. Ví hiển thị 7.500đ khả dụng, 2.500đ đang giữ, 0đ đã thu.
5. Hủy đơn bằng API fixture → giải phóng 2.500đ.
6. Tạo thêm hai đơn qua API thật → giao diện ví hiển thị 5.000đ khả dụng và 5.000đ đang giữ; mỗi đơn có HOLD riêng.
7. Một đơn gửi/thành công, lặp xác nhận hoàn tất; một đơn giao lỗi → hoàn về → nhận lại, lặp nhận lại. API và giao diện cuối cùng cùng hiển thị 7.500đ khả dụng, 0đ đang giữ, 2.500đ đã thu, 7 dòng ledger.

SQL đối chiếu: 1 đơn CANCELLED, 1 COD_COMPLETED, 1 COD_RETURNED; 1 TOP_UP, 3 HOLD, 2 RELEASE, 1 CHARGE; 1 bank event dù gửi webhook lặp.

![Thông báo thiếu phí với shop tổng hợp](cod-b5-notification-20261109.jpg)

![Ví sau chốt/trả phí bằng dữ liệu giả](cod-b5-wallet-20261109.jpg)

## Kiểm tra tự động lượt B5

| Nhóm | Kết quả |
|---|---|
| Giữ/chốt/trả phí | 43 SQL/controller checks đạt, gồm thiếu phí rollback, tranh cùng món, tranh số dư cuối, ba đơn đủ tiền giữ đồng thời, hủy/hoàn tất từng đơn độc lập, retry và lỗi ledger |
| Nạp/webhook | 43 SQL/SDK/webhook/HTTP checks đạt; gateway giả, bao gồm gửi lặp đồng thời, sai tiền, tiền muộn, đích/link/chữ ký sai, timeout recovery |
| FE | 168 tests đạt, lint/build đạt; cảnh báo kích thước bundle hiện có |
| SSR | Ví trống/nhắc nạp, đang giữ, phí đã thu, phân trang, phân quyền, escape lịch sử và trạng thái đối soát đạt |
| Build BE | API và các project kiểm tra: 0 lỗi, 0 cảnh báo |

## Giới hạn quan sát

Nút xác nhận hủy trên trình duyệt làm công cụ điều khiển bị kẹt (CDP timeout, không đọc được dialog). Đã đóng tab thử bị kẹt, hủy bằng API thật của fixture và xác nhận kết quả trên ví. Vì vậy không đánh dấu thao tác bấm xác nhận hủy hoàn tất qua trình duyệt. Gửi hàng/thu COD/giao lỗi/nhận hoàn trong kịch bản này thực hiện qua API, không phải toàn bộ thao tác UI. Tranh mua và ba đơn đồng thời kiểm bằng SQL/service thực trong database riêng.

Các lỗi tải phần dashboard/return không được đưa vào nghiệm thu vì fixture chỉ mở tập controller phục vụ B5; không suy ra đó là lỗi của ứng dụng đầy đủ.

Không thêm migration B5. Fixture được dừng và database dùng một lần được dọn sau đối chiếu. Chưa nghiệm thu PayOS bằng chuyển khoản thật hoặc đối soát hãng vận chuyển. Điểm chốt thành công vẫn dựa vào xác nhận COD của người bán theo B4; PASS chưa dùng ví phí.

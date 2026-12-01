# B5 — Phần tích hợp vận chuyển chung (07/11/2026)

Theo lựa chọn của chủ dự án, chưa chọn hãng. Bước này chuẩn bị nền tảng đồng bộ vận đơn; chưa kết nối GHN/GHTK hoặc gọi tạo đơn giao hàng thật.

## Luồng hoạt động

- Shop tiếp tục nhập hãng và mã vận đơn qua luồng gửi hàng hiện có. Không thay phí vận chuyển, báo giá hoặc công thức ví.
- `IShippingGateway` là hợp đồng cho bộ kết nối hãng: Supports, Mode, Enabled và TrackAsync. Adapter phải xác thực phản hồi/quyền sở hữu merchant, chuẩn hóa UTC, mã sự kiện ổn định, kiểm tra phản hồi thuộc đúng vận đơn. API không nhận URL, trạng thái giao hàng hay thời điểm giao từ FE.
- DI hiện dùng `UnconfiguredShippingGateway`: luôn tắt. Không có cấu hình bật gateway giả trong ứng dụng; chưa có token hãng nào được đọc hoặc ghi.
- Worker mỗi 60 giây tìm đơn đang giao. Đồng bộ tối đa 20 đơn được hãng hỗ trợ mỗi lượt. Mỗi vận đơn cách tối thiểu 5 phút; lỗi tăng thời gian chờ tới 60 phút. Network timeout 20 giây; lease DB 2 phút chống đồng bộ đồng thời.
- Không giữ transaction trong khi gọi hãng. Kết quả phải giữ cùng lease và đơn vẫn đang giao, đúng hãng/mã. Mỗi OrderId + ProviderEventId duy nhất; sự kiện cũ không lùi trạng thái. Mã sự kiện trùng nhưng nội dung thay đổi chuyển REVIEW_REQUIRED.
- Chỉ kết quả LIVE DELIVERED của đơn PAYOS đang giao với escrow HOLDING khớp tiền mới ghi DeliveredAt. Mốc bắt đầu là lúc hệ thống xác nhận, để buyer có đủ 24 giờ khiếu nại dù hãng cập nhật trễ. Retry không thay mốc. Không giải phóng escrow ngay lúc giao thành công.
- TEST được lưu nhãn MÔ PHỎNG và không ghi DeliveredAt. Không đổi vận đơn đã đồng bộ từ TEST sang LIVE.
- DELIVERY_FAILED/RETURNING/RETURNED/CANCELLED/REVIEW_REQUIRED chặn tự hoàn tất 72 giờ. Không tự hoàn tiền, đánh dấu bán lại sản phẩm hoặc suy đoán kết quả xử lý hàng hoàn. Buyer vẫn có luồng kiểm tra/chấp nhận hàng hiện có.
- Kết quả hãng không xác nhận ngân hàng đã thu/đối soát tiền COD: COD không tự chuyển sang đã thanh toán hoặc hoàn tất.

## FE và API

- Chi tiết đơn có mục Hành trình vận chuyển khi đã có mã vận đơn; nhãn chưa kết nối hiển thị rõ. Đọc lại thông tin vẫn hoạt động khi chưa có hãng.
- `GET /api/Orders/{orderId}/shipment`: trạng thái, chế độ, lần kiểm tra và tối đa 50 sự kiện gần nhất.
- `POST /api/Orders/{orderId}/shipment/sync`: yêu cầu đồng bộ, có cùng thời gian chờ/lease như worker.
- Chỉ buyer/seller của đơn và Admin hiện tại trong DB được đọc hoặc yêu cầu đồng bộ. Tài khoản Banned bị chặn. Response không chứa khóa, raw response hãng hoặc dữ liệu người nhận bổ sung.
- Chưa có webhook hãng: chỉ thêm sau khi đã biết cơ chế xác thực của hãng được chọn. Chưa có tạo/hủy vận đơn, báo giá theo địa chỉ/cân nặng, chọn dịch vụ hoặc mua nhãn giao hàng.

## Schema và kiểm chứng

- Migration `20261107081608_AddShipmentTracking`: thêm `order.ShipmentTracking` và `order.ShipmentTrackingEvents`, khóa ngoại restrict và index chống trùng; không đổi dữ liệu thu/chi cũ.
- 17 kiểm tra SQL với fake adapter trong DB `DoosiiShipmentTest_GUID` tự xóa: quyền, disabled, TEST/LIVE, delivered không release, deadline, trùng/cũ, sai vận đơn, timeout, hàng hoàn chặn auto release, COD và đồng bộ đồng thời.
- 69 kiểm tra thanh toán + 44 kiểm tra hoàn tiền/chi trả hồi quy đạt. Không gọi hãng hay chuyển tiền thật.
- FE 154 tests, lint và build đạt; build vẫn có cảnh báo bundle lớn hiện có. Chưa kiểm thử tương tác trình duyệt hoặc hãng thật.
- BE build 0 warning/error. Model khớp migration được kiểm trong DB thử.

Chạy từ BE:

```powershell
dotnet build tests/Doosii.ShipmentChecks --no-restore -p:OutputPath=D:/Summer26/EXE101/CheckPoint3MVP/BE/.build-part7/b5-checks/
dotnet .build-part7/b5-checks/Doosii.ShipmentChecks.dll
```

## Để nối hãng sau này

Chọn hãng/môi trường và tài khoản merchant, bổ sung adapter bằng tài liệu chính thức, lưu token tại BE user-secrets/environment. Thử trước bằng vận đơn thuộc tài khoản thử nghiệm; xác nhận mapping delivered, giao lại, hủy và hoàn. Tạo vận đơn tự động cần thêm địa chỉ hành chính chuẩn, địa chỉ lấy hàng, trọng lượng/kích thước và chính sách cước; chưa tự suy ra từ địa chỉ tự do hiện tại.

## Bản local đã cập nhật

- Backup COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY thành công; đường dẫn được ghi tại `BE/.build-part7/backups/latest-b5-backup.txt`.
- BE chạy từ `.build-part7/b5-live`, HTTPS 7117, kênh chi tiếp tục bị ép tắt bằng environment của tiến trình. Migration đã áp dụng; Swagger có hai route shipment, gọi không đăng nhập trả 401.
- DoosiiDb vẫn có 5 đơn, 0 BankTransfers, 0 ShipmentTracking: không thêm đơn thanh toán hoặc hành trình giả vào DB ứng dụng.
- FE local chạy cổng 5173, proxy tới BE local. PID/log nằm trong `FE/.codex-tmp/b5`; BE có PID/log trong `BE/.build-part7/b5-live`.

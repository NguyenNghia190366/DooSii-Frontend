# B2 — Cấu hình cọc và chốt thỏa thuận giữ đồ

Cập nhật: [B3 đã mở thu cọc PayOS](pickup-b3.md). Phần giới hạn chưa thu cọc bên dưới ghi lại trạng thái tại thời điểm hoàn thành B2.

## Đã triển khai

- Quản lý shop có công tắc yêu cầu cọc. Thiếu cấu hình được hiểu là tắt; chỉ chủ shop hiện tại với vai trò Shopper được đọc/sửa. Lưu bằng version, hai trình sửa đồng thời chỉ một bên thành công.
- Cọc cố định 20% giá web (đã gồm hoa hồng 2,5%), làm tròn lên đồng. Phần trả tại shop = giá web trừ cọc; phí ship bằng 0. Ví dụ giá gốc 100.000đ → giá web 102.500đ → cọc 20.500đ, trả tại shop 82.000đ. Giá web có phần lẻ đồng bị từ chối trong chế độ cọc.
- Khách xem báo giá BE trước khi gửi, bao gồm địa chỉ nhận và chính sách hoàn toàn bộ cọc khi hủy/không đến. Client gửi mã báo giá; BE tự tính lại dưới cùng giao dịch khóa món. Thay đổi giá, nơi nhận hoặc phiên bản cấu hình sẽ yêu cầu khách xem và xác nhận lại.
- Mỗi lượt lưu riêng giá web, hoa hồng, yêu cầu cọc, tiền cọc, tiền tại quầy, chính sách REFUND_ALL_V1, mã báo giá, nơi nhận và lịch hẹn. Chính sách cọc V1 luôn là 20%; thay đổi cấu hình không sửa lượt cũ. Gửi lại cùng yêu cầu trả về lượt cũ kể cả khi cấu hình đã đổi.
- Lượt có cọc vẫn giữ món độc quyền khi PENDING nhưng không giữ/trừ ví phí. Hủy, từ chối, hết hạn giải phóng món; không ghi hoàn tiền khi chưa thu tiền. Lượt không cọc và lịch sử trước B2 tiếp tục cơ chế B1.

## Ranh giới với B3

B2 chưa tạo thanh toán PayOS cho cọc, chưa nhận webhook cọc và chưa ghi nhận đã thu cọc. `depositCollectionAvailable=false` được trả rõ trong API. Lượt có cọc chỉ lưu được yêu cầu PENDING: BE chặn duyệt, xem mã và hoàn tất bằng lỗi DEPOSIT_NOT_AVAILABLE; FE ẩn các thao tác tương ứng và cảnh báo ở cấu hình, báo giá, xác nhận và chi tiết.

Giữ công tắc tắt nếu shop cần tiếp tục nhận và hoàn tất khách đến lấy ngay. Bật cọc chỉ áp dụng cho lượt mới; tắt lại không biến một lượt có cọc cũ thành lượt không cọc. Có thể hủy yêu cầu đó rồi tạo yêu cầu mới theo chính sách hiện tại.

B3 sẽ nối PayOS sau shop duyệt, thời hạn thanh toán 15 phút, webhook hợp lệ/chống trùng/tiền muộn và xử lý hoàn cọc. Việc trừ hoa hồng từ cọc và ghi nhận tiền bán hàng chỉ được mở khi vòng đời thanh toán được nối đầy đủ; không dùng xác nhận tại quầy để giả lập đã thanh toán online.

## API và dữ liệu

- GET/PUT `/api/pickup-reservations/settings/me`: cấu hình của shop hiện tại.
- GET `/api/pickup-reservations/quote/{productId}`: báo giá riêng cho khách đăng nhập.
- POST tạo lượt nhận thêm `quoteVersion`; FE luôn gửi trường này. Client cũ không có báo giá chỉ được tiếp tục tạo lượt không cọc, không được bỏ qua yêu cầu cọc.
- Migration `20261110050937_AddPickupDepositAgreements`: bảng store.StorePickupSettings và snapshot nullable cho lịch sử cũ. Có ràng buộc tổng tiền/cọc/chính sách tại SQL; Down chặn khi đã có cấu hình hoặc thỏa thuận B2 để tránh mất lịch sử.

Đã áp dụng vào DoosiiDb local sau COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY. Bản sao đã xác minh: `C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\DoosiiDb_before_PickupDeposits_20261110_91CC9507C55941E6BF6A0491C6AEF9FE.bak`. Sau cập nhật: 1 lượt lịch sử được giữ nguyên, 0 thỏa thuận B2, 0 shop đã cấu hình; không tạo tiền hoặc giao dịch thử trong DB thật. Khởi động lại BE nếu đang chạy bản cũ.

## Nghiệm thu

| Bộ kiểm tra | Kết quả |
| --- | ---: |
| PickupFeeChecks: B1/B2 SQL, HTTP/JWT, phí, mã nhận, expiry và 8 tranh mua pickup–COD–online | 131 đạt |
| Trong đó: cấu hình, CAS, báo giá, snapshot, từ chối/hủy/hết hạn cọc và tách ví phí | 29 đạt |
| PickupSchemaChecks: model, DTO, ràng buộc, migrations Up/Down và lịch sử cũ | 35 đạt |
| FE unit/API | 176 đạt |

BE build 0 warnings/errors; FE lint/build qua, còn cảnh báo kích thước bundle đã có từ trước. SSR kiểm tra số tiền cọc/phần tại quầy, cảnh báo chưa thu cọc, quyền theo vai trò và lịch sử không cọc. Các fixture SQL tự tạo và dọn DB tạm; đã xác minh không còn DB tạm pickup sau nghiệm thu. Chưa phải nghiệm thu thanh toán cọc PayOS thực tế hoặc thao tác toàn luồng trên trình duyệt.

# B3 — Giữ phí khi đặt COD

Ngày 09/11/2026. Phạm vi hiện tại: **đơn COD mới của shop** (Shopper), cùng phạm vi ví phí B1/B2. Chưa mở ví phí cho người bán PASS.

## Hành vi

- BE tính phí từ giá gốc người bán nhập bằng SalePricing.Fee (2,5%, làm tròn đến đồng), không nhận phí/số dư từ FE. Ship không bị tính hoa hồng.
- Tạo đơn + khóa món + ghi HOLD trong cùng transaction. Phí được chuyển từ khả dụng sang đang giữ, không ghi CHARGE. Ví dụ giá gốc 100.000đ: giữ 2.500đ; giá web vẫn 102.500đ, tổng khách cộng thêm ship như báo giá, không cộng phí lần nữa.
- Thiếu khả dụng hoặc sổ ví có số dư đang giữ âm: rollback toàn bộ đơn/khóa món/ledger, API trả 409 với lời nhắc shop cần nạp hoặc đối soát. Người mua không được hướng dẫn nạp vào ví shop.
- Sau rollback, tạo thông báo riêng cho người bán, liên kết `/cod-fee-wallet`; chống lặp thông báo chưa đọc trong 24 giờ. Nếu realtime lỗi, thông báo đã lưu vẫn đọc được qua API. Không hiển thị số dư riêng của shop cho người mua.
- Retry cùng yêu cầu đã thành công trả lại đơn cũ và không giữ phí thêm. Nhiều khách mua các món khác nhau của cùng shop không được giữ vượt số dư.
- Đơn online không dùng số dư ví phí COD. PASS COD chưa áp dụng B3. Đơn cũ không có HOLD không được tự sinh RELEASE.

## Kết thúc khoản giữ trong B3

Để không treo tiền khi đơn chưa thành công, B3 giải phóng về khả dụng khi hủy COD hợp lệ trước gửi hoặc khi shop xác nhận đã nhận lại hàng trong luồng giao thất bại. Chỉ ghi nhận giao thất bại/đang hoàn chưa đủ để giải phóng. RELEASE dùng đúng số tiền HOLD của đơn; retry không giải phóng lần hai, không giải phóng khoản đã CHARGE.

**Chưa bật B4:** xác nhận COD hoàn tất hiện vẫn theo nghiệp vụ cũ của đơn; khoản phí mới vẫn đang giữ cho tới khi triển khai chốt thu ở B4. Chưa tự thu phí từ lời xác nhận hoàn tất hiện có. Luồng trả hàng sau giao thành công/khiếu nại và căn cứ chốt phí tiếp tục cần hoàn thiện ở B4.

## Khóa và tính nguyên tử

Đơn shop COD xác định người bán từ DB rồi khóa row người mua/người bán theo thứ tự ID tăng dần trước khóa sản phẩm/đơn. Kiểm tra lại người bán sau khi khóa và chốt báo giá. Cùng row chủ ví được dùng bởi nạp PayOS, tạo HOLD và RELEASE; không chỉ khóa từng sản phẩm vì hai món khác nhau cùng dùng một số dư.

Hủy/giao lỗi khóa chủ ví trước OrderLifecycle.LockAsync và thay đổi sản phẩm. Tổng số dư được tính trên toàn bộ ledger trong transaction. Thông báo thiếu số dư chạy sau khi transaction đơn đã rollback, xóa change tracker của các đối tượng đã rollback để không vô tình lưu lại đơn lỗi.

Không thêm entity/migration; sử dụng ledger B1. Không cộng số dư thử vào DoosiiDb.

## Xác minh

- Build API/project checks 0 lỗi, 0 cảnh báo.
- 22 SQL/controller checks: ví thiếu không có đơn/khóa/HOLD, thông báo dedupe, đủ đúng phí, idempotency, hai món tranh khoản phí cuối, khách/shop hủy, lỗi khi ghi ledger rollback toàn bộ, giao lỗi/hoàn về, online không giữ phí, legacy không sinh tiền và B3 chưa CHARGE.
- SQL nguồn đơn/PASS COD: 44 checks đạt.
- FE: 168 test đạt; lint/build và SSR ví phí đạt. Build còn cảnh báo bundle lớn hiện có.
- Hồi quy giữ đồ tại shop: 247 HTTP/SQL checks đạt; online: 89 checks (gồm 39 HTTP) đạt. Lỗi SQL 51011 trong log là ca có chủ ý xác minh guard không xóa outbox đang chờ.
- Tiền/gateway đều mô phỏng; database nghiệm thu có tên riêng và tự dọn. Không nghiệm thu UI đặt COD trong trình duyệt ở B3; kiểm tra controller và hồi quy HTTP dùng fixture.

Sau khi chạy lại BE bản mới, đơn COD shop thiếu phí sẽ bị từ chối như thiết kế; shop nạp qua B2 trước khi nhận đơn mới.

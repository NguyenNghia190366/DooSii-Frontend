# B4 — Chốt hoặc giải phóng phí COD

Ngày 09/11/2026. Áp dụng cho khoản HOLD của đơn COD shop đã tạo ở B3. Không tự tạo phí cho đơn cũ/PASS không có HOLD; không lấy phí COD từ số dư tiền bán online.

## Chuyển trạng thái

| Kết quả đơn | Ledger phí |
|---|---|
| Người bán xác nhận giao thành công và thu đủ COD | CHARGE đúng số tiền HOLD gốc, giảm đang giữ, tăng phí đã thu; không trừ khả dụng lần nữa |
| Hủy hợp lệ trước gửi | RELEASE đúng HOLD, tăng khả dụng, giảm đang giữ |
| Giao thất bại nhưng hàng chưa hoàn về | Tiếp tục giữ phí |
| Shop xác nhận nhận lại hàng trong luồng giao lỗi | RELEASE đúng HOLD |

CHARGE nằm trong cùng transaction với hoàn tất đơn và đánh dấu món đã bán. RELEASE nằm trong cùng transaction với hủy/mở lại món hoặc nhận hàng hoàn. Lỗi ghi ledger phải rollback cả thay đổi trạng thái đơn/món. Không chuyển khoản ngân hàng khi giải phóng phí; đây là trả khoản tạm giữ về khả dụng của ví phí.

## Chống thu/trả trùng

Mọi nhánh khóa row chủ ví trước row đơn, cùng thứ tự B3/B2. Sau đó đọc HOLD và trạng thái chốt của đúng đơn. Retry cùng hướng không ghi thêm ledger; đã CHARGE thì không RELEASE và ngược lại. Kiểm tra chủ ví, số tiền và số dòng trạng thái kết thúc; dữ liệu mâu thuẫn bị từ chối để đối soát, không tự tạo số dư.

Retry xác nhận hoàn tất dùng phiên bản cũ sau lần thành công vẫn trả kết quả đã hoàn tất mà không thu lần hai. Hai lần hủy/hoàn tất đồng thời được tuần tự hóa bằng khóa. Retry xác nhận nhận hàng hoàn trả trạng thái RETURNED hiện có và không thêm dòng RELEASE/event trùng.

Đơn đã COD_COMPLETED từ B3 nhưng có HOLD chưa chốt sẽ chốt khi thao tác CollectCod được gọi lại. Không chạy backfill hàng loạt hoặc thu phí hồi tố cho đơn không có HOLD.

## Điều kiện thành công hiện có

Điểm chốt vẫn là xác nhận của người bán qua CollectCod: đã giao và đã nhận đủ tiền COD. Đây chưa phải đối soát tự động với hãng vận chuyển hoặc xác nhận độc lập từ khách. Đơn đang FAILED/RETURNING bị chặn hoàn tất và không được thu phí. Giao diện đã thông báo xác nhận hoàn tất sẽ chốt khoản phí đang giữ nếu có.

Trả hàng sau khi đã giao thành công là quy trình khác (ReturnService, 48 giờ hiện có); B4 này không tự đảo khoản hoa hồng đã CHARGE khi khách tạo yêu cầu trả hàng sau hoàn tất. Chưa thêm chính sách hoàn hoa hồng sau bán thành công hoặc hoàn số dư phí về ngân hàng.

## Xác minh

- 37 SQL/controller checks giữ/chốt/trả phí đạt: đủ/thiếu số dư, tranh phí, retry, xác nhận sai người, chặn thu phí khi giao lỗi, CHARGE/RELEASE đồng thời, không có cả hai hướng cho một đơn, lỗi ghi charge/release rollback, khoản giữ vẫn còn khi lỗi, legacy không bị thu hồi tố.
- Nguồn đơn/PASS COD: 44 checks đạt; giữ đồ/tranh mua: 247 HTTP/SQL checks; online: 89 checks gồm 39 HTTP, tất cả dùng SQL riêng/gateway giả.
- FE: 168 tests, lint/build đạt; SSR ví phí kiểm tra thêm lịch sử CHARGE. Build có cảnh báo bundle lớn hiện có.
- Build API và các project checks: 0 lỗi, 0 cảnh báo. Không thay entity/migration, không gọi ngân hàng và không tạo tiền giả trong DoosiiDb. Database thử tự dọn.
- Chưa kiểm thử thao tác xác nhận COD trên trình duyệt trong B4; kiểm tra mới qua SQL/controller và hồi quy HTTP.

Chạy lại BE bản mới để áp dụng chốt phí. Phạm vi B1/B2/B3/B4 hiện vẫn dành cho shop; PASS chưa có ví phí COD.

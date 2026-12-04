> [!NOTE]
> **Superseded by Unified Wallet:** Route /cod-fee-wallet hiện redirect sang /wallet#cod-fee-top-up (CodFeeWallet.jsx). Xem [unified-wallet-b5.md](./unified-wallet-b5.md) và [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# Ví phí COD — bước 1

Ngày: 09/11/2026. Phạm vi: sổ giao dịch riêng, API đọc số dư/lịch sử, giao diện shop. Chưa triển khai nạp tiền PayOS, giữ phí khi tạo đơn, tự thu phí, tự hoàn số dư hay chuyển tiền giữa hai ví.

## Sử dụng

Shop đăng nhập → menu **Ví phí COD** hoặc liên kết từ **Ví DooSii** → `/cod-fee-wallet`. Ví mới hiển thị 0đ và lịch sử trống, không cần tạo bản ghi ví rỗng. Tài khoản cá nhân/Admin không có quyền đọc ví phí; BE kiểm tra role hiện tại trong database, không tin role từ JWT hoặc userId từ query.

`GET /api/seller/cod-fee-wallet?page=1`, cần JWT, trả envelope API hiện có và `Cache-Control: no-store`. Một trang 20 giao dịch, thứ tự CreatedAt DESC rồi Id DESC. Không có endpoint POST/PATCH/DELETE để tự cộng tiền.

## Sổ giao dịch

Bảng `[order].[CodFeeEntries]`: UserId, Type, Amount VND nguyên, OperationId, OrderId tùy loại, Description, CreatedAt UTC. Có FK người dùng/đơn, unique (UserId, OperationId), index lịch sử theo người dùng, constraint số tiền dương/loại hợp lệ/OperationId không rỗng. HOLD/RELEASE/CHARGE phải tham chiếu đơn; TOP_UP/REFUND không có đơn. Không đổi số dư tiền bán hàng hoặc dữ liệu đơn COD cũ.

Các loại là giao dịch đã ghi nhận:

| Loại | Ý nghĩa |
|---|---|
| TOP_UP | Tiền nạp đã xác nhận thành công |
| HOLD | Chuyển khả dụng sang đang giữ cho đơn |
| RELEASE | Trả tiền đang giữ về khả dụng |
| CHARGE | Thu phí từ khoản đang giữ |
| REFUND | Hoàn số dư chưa sử dụng |

Khả dụng = TOP_UP − HOLD + RELEASE − REFUND.

Đang giữ = HOLD − RELEASE − CHARGE.

Phí đã thu = CHARGE. Thu phí không giảm khả dụng lần thứ hai. Tổng số liệu và trang lịch sử được đọc trong cùng transaction Serializable. Số dư âm được trả nguyên và bật RequiresReconciliation, không che lỗi bằng cách ép về 0.

Đây mới là cấu trúc đọc ledger, chưa phải bộ ghi giao dịch hoàn chỉnh. Bước sau phải khóa chủ ví, kiểm tra số dư và nguồn tiền/trạng thái đơn, liên kết khoản giữ gốc, chống release/charge vượt khoản giữ, kiểm tra owner đơn và ghi ledger nguyên tử cùng nguồn nghiệp vụ. Tiền PayOS đang chờ không được ghi TOP_UP; không dùng việc tồn tại bảng để suy ra đã tích hợp thanh toán.

## Migration và triển khai

Migration `20261109122547_AddCodFeeEntries` chỉ thêm bảng/index/constraint. Đã kiểm thử trên database dùng một lần, sau đó áp dụng DoosiiDb sau backup COPY_ONLY có CHECKSUM và RESTORE VERIFYONLY. Rollback từ chối xóa bảng khi có lịch sử tài chính (SQL error 51030). Bảng thật có 0 giao dịch sau triển khai; không seed tiền thử. Cần chạy lại BE từ bản build mới để có endpoint; FE dev sẽ nhận mã giao diện mới.

## Xác minh

- Build API và project checks: 0 lỗi, 0 cảnh báo.
- 25 SQL/HTTP checks đạt: ví trống không sinh tiền, giữ/thu/giải phóng/hoàn, phân trang, cách ly người dùng, số âm/đối soát, unique operation, constraint âm, UTC, JWT/role DB mới nhất, chặn POST, no-store và guard downgrade.
- 165 test FE đạt; lint/build đạt (cảnh báo bundle lớn hiện có).
- SSR: quyền shop/cá nhân, ví trống, khoản đang giữ, số âm, lịch sử escape HTML, nút phân trang và thông báo chưa mở nạp tiền.
- Database thử đã được dọn; không gọi gateway hay chuyển tiền thật. Chưa thực hiện nghiệm thu đăng nhập và thao tác trang ví bằng trình duyệt trong bước này.

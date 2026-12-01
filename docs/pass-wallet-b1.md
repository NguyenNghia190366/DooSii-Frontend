# B1 — Ví cho người bán PASS đã xác minh

Hoàn tất ngày 09/11/2026 trên FE và BE local.

## Phạm vi

- CasualUser có hồ sơ PASS APPROVED được xem ví bán hàng, lịch sử rút và ví phí COD, tạo thanh toán nạp PayOS. Giữ nguyên tài khoản cá nhân, không tạo shop.
- BE lấy quyền từ DB hiện tại, không tin role trong JWT. Người chưa duyệt, bị từ chối hoặc bị khóa không được dùng ví. FE chờ quyền từ BE trước khi tải nội dung ví cá nhân.
- Nạp ví phí chỉ cộng sau webhook hợp lệ; xử lý lại webhook không cộng trùng. Ví phí và tiền bán hàng tách riêng.
- Rút tối thiểu 50.000đ, cần số dư bán hàng đã đủ điều kiện. Nạp phí không làm tăng số dư có thể rút.

## Ngân hàng và CCCD

Ngân hàng được kiểm tra riêng **cho từng yêu cầu rút**, chưa có hồ sơ ngân hàng lưu dùng lại hay API tự xác minh chủ tài khoản. Cần BIN 6 số, số tài khoản và tên chủ tài khoản trùng tên CCCD đã duyệt (chấp nhận không dấu, khác hoa/thường và khoảng trắng).

Yêu cầu lưu phiên bản hồ sơ CCCD. Admin phải xác nhận riêng việc kiểm tra BIN, tài khoản và chủ tài khoản trước khi duyệt; hệ thống lưu người kiểm tra và thời điểm. Checkbox là ghi nhận kết quả kiểm tra thủ công, không thay thế việc đối chiếu ngân hàng thực tế. Duyệt CCCD không tự xác minh ngân hàng.

Trước khi gửi lệnh chi, BE kiểm tra lại quyền hiện tại, phiên bản CCCD và dấu xác nhận ngân hàng. CCCD bị thu hồi hoặc thay phiên bản thì yêu cầu cũ bị chặn chi; cần admin xử lý và tạo lại yêu cầu phù hợp. Lệnh đã gửi vẫn được đối soát để tránh gửi tiền hai lần.

## Nghiệm thu

- Build BE: 0 warnings, 0 errors.
- 36 kiểm tra PASS wallet SQL/HTTP/JWT/SDK: quyền, không nâng role/tạo shop, tên/BIN, idempotency, giữ số dư khi rút, xác nhận ngân hàng, thay/thu hồi CCCD, webhook trùng và tách ví.
- Hồi quy: 43 kiểm tra nạp phí; 50 chuyển tiền/hoàn tiền + 13 HTTP/JWT + 4 SDK, toàn bộ gateway giả lập.
- FE: lint, production build, kiểm tra SSR ví phí và ví PASS; bộ unit/API 169 tests.
- Trình duyệt: PASS xem 100.000đ giả lập; gửi yêu cầu rút 50.000đ, còn 50.000đ khả dụng; ví phí vẫn 0đ. Admin bị chặn nếu chưa xác nhận ngân hàng, sau đó duyệt được và thấy lệnh chờ cổng chi.
- Không chuyển tiền thật. Fixture chạy riêng trên loopback 5262/5180, DB tạm đã dọn sau nghiệm thu.

## Cơ sở dữ liệu và chạy ứng dụng

Đã backup COPY_ONLY + CHECKSUM, RESTORE VERIFYONLY thành công trước khi áp dụng migration `20261109161412_AddPersonalWithdrawalBankReview` vào DoosiiDb. Thêm 4 cột audit, giữ dữ liệu cũ; Down chặn xóa khi có audit. DB thật có 0 yêu cầu rút PASS mô phỏng.

Cần khởi động lại BE bằng code mới để sử dụng API mới. Không tự bật kênh chi tiền thật.

## Bước tiếp theo

B1 chỉ mở ví và quyền cá nhân. Chưa bật thanh toán online PASS hoặc giữ/thu phí COD cho đơn PASS; đây là phần tích hợp luồng đơn tiếp theo. Ví bán hàng thực tế có thể bằng 0 vì chưa có tiền đơn PASS online đủ điều kiện giải ngân.

Cập nhật sau B1: giữ/thu/trả phí PASS COD đã hoàn tất ở [B2](pass-cod-b2.md); PASS online vẫn chưa bật.

Ảnh: `pass-wallet-b1-bank-review-20261109.jpg` (admin duyệt ngân hàng trên dữ liệu mô phỏng).

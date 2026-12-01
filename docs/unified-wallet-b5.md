# B5 — Giao diện Ví DooSii

Hoàn thành ngày 18/11/2026.

## Kết quả

- Shop và người bán PASS đã xác minh thao tác tại `/wallet`: xem số dư, nạp PayOS, yêu cầu rút và xem lịch sử.
- `/cod-fee-wallet` chuyển hướng bằng replace sang `/wallet`, giữ query và hash; mặc định mở khu vực nạp tiền. Liên kết cũ và đường quay lại từ PayOS tiếp tục hoạt động.
- Hiển thị riêng số tiền có thể rút, có thể trả phí, tiền nạp còn lại, khoản giữ phí, rút đang xử lý và tiền chờ giải phóng. Hai số dư chính có phần tiền bán hàng dùng chung, không được cộng lại.
- Lịch sử ghi nguồn tiền nạp, tiền bán hàng hoặc cả hai; khoản thu/trả phí hiển thị phân bổ của HOLD gốc. Dữ liệu thiếu nguồn được đánh dấu cần đối soát, không tự đoán. Bản ghi cũ hợp lệ được nhận diện riêng.
- Giữ QR/nạp PayOS, trạng thái webhook, xét duyệt tài khoản ngân hàng cá nhân, xác nhận rút và tiến độ chi. Nạp tiền chỉ cập nhật số dư sau khi BE ghi nhận thanh toán.

## API và kiểm soát

`GET /api/seller/wallet/transactions?page=1&filter=ALL` trả lịch sử hợp nhất, 20 dòng/trang. Bộ lọc: `ALL`, `SALES`, `FEES`, `TOP_UPS`, `WITHDRAWALS`. Hợp nhất và sắp xếp ổn định trước khi phân trang.

API lấy người dùng từ danh tính đăng nhập, kiểm tra lại quyền/CCCD trong DB và trả no-store. GET không ghi sổ tiền. FE hủy request cũ và dùng phiên truy cập để tránh hiển thị dữ liệu phiên trước. Số dư và phân bổ lấy từ BE; FE không cộng lịch sử để tính tiền.

Rút tiền kiểm tra lại số dư/quyền tại bước xác nhận; khóa khi đối soát hoặc đang có yêu cầu chờ. Trường hợp kết quả gửi chưa rõ vẫn dùng lại cùng yêu cầu/idempotency key để tránh tạo yêu cầu rút mới.

## Kiểm chứng

- BE: **65 kiểm tra đạt**, gồm migration/lịch sử cũ, số dư, phân bổ hỗn hợp, bộ lọc/phân trang toàn bộ, quyền sở hữu, CCCD bị thu hồi, dữ liệu nguồn lỗi và GET không thay đổi sổ. DB kiểm thử riêng đã được dọn.
- FE: **190 kiểm tra đạt**; lint, production build và kiểm tra SSR ví đạt. Build còn cảnh báo kích thước bundle trên 500 kB hiện có.
- Trình duyệt với PASS giả lập: tiền bán hàng 100.000đ; nạp giả 50.000đ qua webhook làm số có thể trả phí thành 150.000đ nhưng số có thể rút vẫn 100.000đ; yêu cầu rút giả 50.000đ đưa số có thể rút về 50.000đ và hiển thị khoản chờ. Không chuyển tiền ngân hàng thật.
- Xác nhận chuyển hướng URL cũ giữ query, lọc lịch sử và giao diện desktop/mobile. Mobile không tràn ngang trang.
- Giao diện Shop được kiểm tra bằng SSR; quyền và cách ly người dùng qua SQL/HTTP và kiểm tra phiên FE. Chưa nghiệm thu đổi qua lại tài khoản Shop/PASS trên trình duyệt trong lượt này.

```powershell
# Tại BE
dotnet build tests/Doosii.UnifiedWalletChecks --artifacts-path .build-part7/unified-b2-checks
dotnet .build-part7/unified-b2-checks/bin/Doosii.UnifiedWalletChecks/debug/Doosii.UnifiedWalletChecks.dll
# Tại FE
npm test
npm run lint
npm run build
node scripts/cod-fee-wallet-render-check.mjs
```

## Phạm vi và vận hành

B5 không thêm migration, không thay đổi số dư thật hoặc cấu hình kết nối. Cần chạy BE đã build mới để có API lịch sử và FE mới. Các bộ nghiệm thu tranh chấp số dư/thu-trả phí B3/B4 không chạy lại trong lượt B5.

Lịch sử hiện ghép tập dữ liệu bán hàng hiện có và sổ phí của người dùng trong bộ nhớ rồi phân trang; chưa tối ưu thành truy vấn phân trang SQL và chưa thử tải dữ liệu lớn.

Ảnh sử dụng dữ liệu mô phỏng:

![Ví PASS desktop](unified-wallet-b5-pass.jpg)

![Ví PASS mobile](unified-wallet-b5-mobile.jpg)

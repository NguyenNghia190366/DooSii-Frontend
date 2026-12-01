# B3–B4 — UI xét duyệt hồ sơ và tài chính

Hoàn thành ngày 23/11/2026 trên nền B1–B2.

## B3 — Hồ sơ

- Mở shop: tách thông tin đăng ký, vị trí/bản đồ, media shop, giấy tờ và quyết định.
  Header có trạng thái, mã hồ sơ, ngày gửi và link quay lại. Giữ kiểm tra tọa độ,
  xác nhận ghim và lý do từ chối trước khi gọi API.
- Đổi địa chỉ: trình bày riêng vị trí lúc gửi và vị trí đề xuất, thông tin người
  gửi, kết quả xét duyệt và form quyết định. Giữ chặn duyệt từ API, bước xem lại,
  requestId khi thử lại và xử lý hồ sơ đã thay đổi.
- Xác thực PASS: danh sách dạng bảng có trạng thái/ngày gửi, vùng chi tiết và hai
  ảnh riêng tư; quyết định nằm sau bằng chứng. Không mở nút duyệt khi ảnh lỗi/chưa
  mở đủ hai mặt; vẫn yêu cầu giải trình, xác nhận và version của hồ sơ.
- Hai danh sách mở shop/đổi địa chỉ đã nhận bộ UI chung từ B1–B2 được giữ lại.

## B4 — Tài chính

- Rút tiền: tách số tiền, trạng thái duyệt nội bộ, ngân hàng nhận và kết quả chi
  trả; giữ checkbox kiểm tra ngân hàng riêng cho người PASS, bước xem lại và khóa
  thao tác khi gửi. Duyệt nội bộ không được hiển thị như đã chuyển tiền.
- Lệnh chi/hoàn tiền: số tiền và trạng thái ở đầu card; BIN, tài khoản, người nhận,
  mã cổng/ngân hàng trong khối đối chiếu; lịch sử xử lý có thể mở rộng. Chế độ TEST,
  kênh chi tắt và hướng dẫn tra cứu lại cùng mã luôn được phân biệt.
- Đối soát online: tách dữ liệu giao dịch khỏi form ghi nhận hoàn; hồ sơ đã ghi
  nhận hiển thị người xử lý, mã hoàn và giải trình, không còn form ghi mới.
- Cọc nhận tại shop: đồng bộ khối đối soát/khiếu nại nhúng trong trang thanh toán;
  giữ đối chiếu khoản thu, link lệnh hoàn theo lượt giữ, xác nhận trả hàng/phần tiền
  tại quầy và version khi ra quyết định.
- Đối soát nạp phí COD: bảng so sánh tiền yêu cầu/tiền nhận, tham chiếu ngân hàng,
  thời gian nhận, phân trang; tiếp tục chỉ đọc.

`AdminPanel` hỗ trợ article; bổ sung `AdminDataList` và `AdminNotice`. CSS dùng
scope admin, form tự co giãn, media tự xếp cột và mã tham chiếu dài được ngắt dòng.
Không thêm endpoint, thay quyền, thay số tiền, trạng thái nghiệp vụ hay cấu hình BE.

## Nghiệm thu

- 22/22 kiểm tra Node đạt: điều hướng, CCCD, đổi địa chỉ, lệnh chi, rút tiền,
  thanh toán, nạp phí và cọc.
- Các script render đạt: `pass-verification-render-check`, `bank-transfer-render-check`,
  `personal-wallet-render-check`, `payment-review-render-check`, `admin-ui-render-check`.
- `admin-review-render-check.mjs`: 14 trạng thái hồ sơ/tài chính, kênh chi tắt,
  duyệt nội bộ khác chuyển tiền, hồ sơ resolved chỉ đọc, ảnh riêng tư và giữ số 0 đầu.
- Browser dùng UI thật với adapter giả: mở shop chặn ghim chưa xác nhận/lý do trống;
  PASS ảnh lỗi chặn duyệt, hủy xác nhận không ghi, đồng ý gửi đúng version;
  đổi địa chỉ hai bước và thử lại cùng requestId; lệnh lỗi tra cứu cùng mã;
  rút tiền kiểm tra ngân hàng riêng và phục hồi lỗi ghi; online giữ mã hoàn;
  cọc giữ xác nhận trả hàng/tiền tại quầy và version; nạp COD không tạo lần ghi.
- Bảy màn được mở bằng dữ liệu đầy đủ trên laptop/mobile, gồm kiểm tra chiều rộng
  thực tế 1366 và 390 px: không tràn ngang toàn trang. Có thêm các quan sát rộng hơn
  trong JSON; dùng kích thước thực tế đã ghi, không suy ra từ kích thước yêu cầu.
- Lint sạch, production build đạt. Còn cảnh báo bundle trên 500 kB và thời gian
  plugin Vite như trước; tối ưu bundle không thuộc B3–B4.

Fixture ở `.build-part7/admin-review-preview.html`; mọi API đều dừng ở Axios
adapter giả, giấy tờ/tài khoản là dữ liệu tổng hợp, không gọi BE/ngân hàng.
Hộp `window.confirm` native làm công cụ browser bị kẹt trong lần thử đầu; sau khi
người dùng đóng hộp này, nghiệm thu tiếp bằng confirm stub có log và checkbox chỉ
trong fixture. Xác nhận của ứng dụng thật được giữ nguyên.

Bằng chứng: `admin-ui-b3-b4-browser-results.json`, `admin-ui-b3-pass-desktop.jpg`,
`admin-ui-b4-finance-desktop.jpg`, `admin-ui-b4-finance-mobile.jpg`.

```powershell
node --test src/lib/adminNavigation.test.js src/lib/shopRelocationRequest.test.js src/lib/passVerification.test.js src/lib/bankTransfer.test.js src/lib/withdrawal.test.js src/lib/paymentReviewIntegration.test.js src/lib/codFeeWallet.test.js src/lib/pickupDeposit.test.js
node scripts/admin-review-render-check.mjs
node scripts/pass-verification-render-check.mjs
node scripts/bank-transfer-render-check.mjs
node scripts/personal-wallet-render-check.mjs
node scripts/payment-review-render-check.mjs
node scripts/admin-ui-render-check.mjs
npm run lint
npm run build
```

# B5 — UI vận hành và cộng đồng Admin

Ngày hoàn thành: 23/11/2026.

## Phạm vi

- Thống kê: chia nhóm tài chính/vận hành, giữ nguyên giá trị và cách diễn giải chỉ số từ API; phân bố trạng thái có nhãn số lượng/tỷ lệ, trạng thái chưa có đơn; nhóm liên kết quản trị lấy từ cấu hình điều hướng chung.
- Khiếu nại: bộ lọc, phân trang, thẻ hồ sơ và chi tiết dùng bộ UI admin; tách đơn hàng, bằng chứng và phán quyết. Giữ bước xem lại, giải trình bắt buộc, khóa gửi và kiểm tra phiên hiện có. Hồ sơ đã xử lý hiển thị giải trình và thời điểm, không còn form phán quyết.
- Trả hàng: danh sách yêu cầu, lý do, thời điểm và liên kết đơn. Bổ sung chặn role FE trước khi mount/tải danh sách: khách về đăng nhập, role khác về dashboard; không thay quyền BE.
- Báo cáo cộng đồng: bộ lọc, hồ sơ, bài gốc, ảnh/video, bằng chứng, ghi chú và quyết định theo UI admin. Bổ sung nút quay lại ở bước xác nhận; giữ điều kiện 404 chỉ được bỏ qua báo cáo, lỗi tải khác không được xử lý khi chưa đọc được bài.
- CSS trong phạm vi admin; bỏ khung lồng dư ở bằng chứng khiếu nại, bố trí dữ liệu và form linh hoạt theo màn hình.

Không thay endpoint, cách tính tiền, nghiệp vụ phân xử hay kiểm duyệt ở BE. Trang chi tiết đơn dùng lại luồng hiện có.

## Kiểm tra tự động

- `npm run lint`: đạt, không cảnh báo sau khi bỏ tham số thừa trong script render mới.
- `npm run build`: đạt. Còn cảnh báo kích thước chunk > 500 kB của bundle hiện có.
- 27/27 kiểm tra Node: `adminAnalytics`, `adminNavigation`, `dispute`, `returnProgress`, `communityIntegration`, `communityWrite`.
- `node scripts/admin-operations-render-check.mjs`: đạt; kiểm tra chặn role, loading không bị coi là trống, mã đơn không hợp lệ, các trạng thái hồ sơ, ghi chú người duyệt, liên kết công khai, giá trị tài chính/0 và trạng thái đơn chưa biết.
- `node scripts/admin-ui-render-check.mjs`: đạt; hồi quy cấu trúc 14 route admin.
- `node scripts/community-part7-render-check.mjs`: đạt; hồi quy cộng đồng.

## Kiểm tra trình duyệt

Fixture `.build-part7/admin-operations-preview.html` dùng component thật và Axios adapter mô phỏng; toàn bộ đọc/ghi được chặn ở adapter, không gọi BE, không dùng tài khoản thật, không phân xử hồ sơ hay chuyển tiền thật.

| Tình huống | Kết quả |
| --- | --- |
| Khiếu nại: phân trang và đổi bộ lọc | Đạt; đổi bộ lọc về trang 1 |
| Phán quyết: xem lại, quay lại, lỗi ghi và thử lại | Đạt; bước xem lại chưa ghi; lỗi giữ bản nháp; xử lý xong ẩn form |
| Báo cáo: mở bài, đổi ảnh, bằng chứng | Đạt; dùng ảnh local và liên kết bằng chứng tổng hợp |
| Ẩn bài qua quyết định báo cáo, lỗi ghi và thử lại | Đạt; bước đầu chưa ghi; lưu ghi chú/người duyệt; hồ sơ xử lý xong không còn form hoặc liên kết bài công khai |
| Bài gốc trả 404 | Chỉ cho bỏ qua; thử bỏ qua thành công bằng đúng một PUT mô phỏng |
| Bài gốc trả 500 | Chặn cả bỏ qua và ẩn bài |
| Trả hàng: mở đơn rồi quay lại | Đạt; đích `/orders/601` được xác nhận qua trang đích giả trong fixture |
| Loading, lỗi, trống, thử lại | Hiển thị riêng; khôi phục được dữ liệu |
| Thống kê toàn số 0 | Hiển thị 0 và chưa có đơn; không có tỷ lệ NaN |
| 5 màn hình ở laptop/mobile | Kiểm tra 1366×900 và 390×844; không tràn ngang tài liệu |

Kích thước DOM thực đo, tình huống và giới hạn fixture được lưu trong `admin-ui-b5-browser-results.json`. `scrollWidth` nhỏ hơn hoặc bằng `innerWidth` trên các màn đã kiểm tra. Thử lại lỗi ghi gồm một lần yêu cầu thất bại và một lần thành công có chủ ý; không coi đó là hai thao tác thành công.

Phần kiểm thử này xác nhận UI và payload/điều hướng bằng dữ liệu mô phỏng. Không thay thế kiểm thử tích hợp phân xử, trả hàng, chuyển tiền hoặc đối soát với BE thật; không thử nút ẩn/mở bài trực tiếp của component dùng chung trong đợt B5 này.

## Ảnh nghiệm thu

- `admin-ui-b5-analytics-desktop.jpg`: thống kê laptop.
- `admin-ui-b5-moderation-desktop.jpg`: báo cáo đã xử lý và bài gốc trong khu vực kiểm duyệt.
- `admin-ui-b5-mobile.jpg`: danh sách khiếu nại mobile.

Máy chủ Vite phụ cho nghiệm thu được dừng sau khi kiểm tra; không thay máy chủ FE/BE đang dùng.

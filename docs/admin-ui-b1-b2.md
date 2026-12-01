# B1–B2 — Khung quản trị và thành phần UI dùng chung

Hoàn thành ngày 23/11/2026.

## B1: layout và điều hướng

- `MainLayout` đưa toàn bộ `/admin/*` của role Admin vào khung denim hiện có.
- Menu gồm 4 nhóm, 12 mục; thêm xác thực PASS, lệnh chi/hoàn tiền và đối soát
  thanh toán online. Bổ sung cấu hình điều hướng trong `src/lib/adminNavigation.js`.
- Ba trang chi tiết mở shop, đổi địa chỉ và khiếu nại giữ mục cha được chọn;
  breadcrumb có link quay lại nhóm cùng tiêu đề chi tiết/mã hồ sơ.
- Desktop giữ sidebar có vùng cuộn riêng; mobile dùng nút mở/đóng menu.
  Có `aria-expanded`, `aria-controls`, Escape đóng và trả focus về nút menu.
- Menu Admin chỉ xuất hiện cho role Admin. Các API và kiểm tra quyền nghiệp vụ
  trên từng trang được giữ nguyên; đổi layout không cấp thêm quyền truy cập.

## B2: thành phần và quy ước dùng chung

`src/components/admin/AdminUI.jsx` cùng `admin-ui.css` cung cấp:

| Thành phần | Sử dụng |
| --- | --- |
| `AdminPageHeader` | Tiêu đề, mô tả, nhãn nhóm, link quay lại và vùng nút; có level 2 cho dashboard nhúng. |
| `AdminToolbar` | Bộ lọc tự xuống hàng, nút tải lại và thao tác danh sách. |
| `AdminButton`, `AdminLink` | Nút chính/phụ/nguy hiểm; button mặc định `type="button"`, hỗ trợ busy/disabled. |
| `AdminPanel` | Khối thông tin với tiêu đề và vùng thao tác. |
| `AdminStatusBadge` | Nhãn có chữ, màu thể hiện success/warning/danger/info/neutral. Trang gọi tự cung cấp nhãn và ý nghĩa, không suy đoán trạng thái nghiệp vụ. |
| `AdminResourceState` | Tách đang tải, lỗi/không tìm thấy và rỗng; ưu tiên loading/error, hỗ trợ thử lại. |
| `AdminTable` | Bảng native có caption; vùng cuộn riêng có nhãn, focus và cuộn bằng bàn phím. |
| `AdminPagination` | Trang trước/sau, số trang, về đầu, khóa khi tải hoặc chạm biên. |

Màu xanh navy, nền kem và trạng thái xanh lá/đỏ/vàng dịu dùng trong scope
`.admin-workspace`. Font tiêu đề Noto Serif, nội dung Inter; giảm trang trí ở
đầu trang để dành chỗ cho dữ liệu. Không áp CSS admin vào role khác.

Áp dụng thực tế trước vào danh sách mở shop, danh sách đổi địa chỉ, tiêu đề
thống kê cùng các nút và trạng thái tải/lỗi của thống kê. Các trang còn lại đã
nhận khung chung; việc bố trí lại nội dung chi tiết thuộc B3–B5 tiếp theo.

## Kiểm tra

- 9 kiểm tra Node đạt: điều hướng, thống kê và yêu cầu đổi địa chỉ.
- `node scripts/admin-ui-render-check.mjs`: 14 route admin, breadcrumb/mục cha,
  dashboard có hash, menu tách theo role, ưu tiên trạng thái, bảng và phân trang.
- `node scripts/pass-verification-b2-render-check.mjs`: hồi quy 6 trạng thái xác
  thực, sidebar và quyền PASS. Cập nhật assertion breadcrumb để nhận `aria-current`.
- `node scripts/community-part7-render-check.mjs`: hồi quy form PASS/OTHER,
  media và quyền role.
- Browser: bộ lọc mở shop; mở chi tiết/quay lại; tải chậm, lỗi, thử lại và rỗng;
  phân trang đổi địa chỉ và đổi bộ lọc về trang 1; ba mục menu mới; menu mobile,
  Escape/focus và tự đóng khi chọn trang; bảng cuộn bằng phím mũi tên.
- Responsive 360, 390, 768, 1366, 1920 px: không tràn ngang toàn trang. Bảng
  nhiều cột cuộn trong vùng riêng ở màn hình hẹp.
- Lint và production build đạt. Còn cảnh báo bundle trên 500 kB và thời gian
  plugin Vite vốn có; tối ưu bundle không thuộc B1–B2.

Browser dùng `.build-part7/admin-ui-preview.html` trên origin thử riêng,
Axios adapter giả chỉ cho đọc, dữ liệu tổng hợp. Không gọi BE thật, không duyệt
hồ sơ hay chuyển tiền. JSON kết quả và ảnh ở `docs/admin-ui-b1-b2-*`.

Chạy lại:

```powershell
node --test src/lib/adminNavigation.test.js src/lib/adminAnalytics.test.js src/lib/shopRelocationRequest.test.js
node scripts/admin-ui-render-check.mjs
node scripts/pass-verification-b2-render-check.mjs
node scripts/community-part7-render-check.mjs
npm run lint
npm run build
```

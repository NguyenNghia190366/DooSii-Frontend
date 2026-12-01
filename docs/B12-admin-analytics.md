# B12 — Thống kê admin

## FE

- Dashboard Admin dùng thống kê thật thay GMV +15.500.000, ký quỹ 8.200.000 và doanh thu tự tính 3%.
- Trang riêng `/admin/analytics`, mở từ Dashboard. Cùng component dùng chung tại dashboard để định nghĩa chỉ số thống nhất; mỗi màn hình chỉ gửi một GET khi mở hoặc tải lại.
- Axios private GET `/api/admin/analytics`, auth/refresh chung và AbortSignal. Guest chuyển đăng nhập, role khác chuyển dashboard; key user/epoch bỏ dữ liệu phiên cũ.
- Hiển thị nhóm tài chính, vận hành/tài khoản và biểu đồ thanh phân bố trạng thái đơn (số lượng, tỷ lệ, nhãn cho trình đọc màn hình). Giữ trạng thái chưa biết từ BE, hiển thị 0 cho nhóm trạng thái hiện không có đơn. Khi tổng đơn 0 có thông báo chưa có đơn.
- Loading/error/retry và nút tải lại; timestamp từ server hiển thị theo giờ thiết bị. Không lấy dữ liệu localStorage hoặc tạo số mẫu khi API lỗi. Response thiếu trường/không hợp lệ sẽ báo lỗi để tránh hiển thị số 0 giả.
- Các link tác vụ admin hiện có vẫn truy cập được: rút tiền, khiếu nại, hồ sơ mở shop, báo cáo cộng đồng và đổi địa chỉ. Bỏ các nút quản lý người dùng/đơn/shop chưa có thao tác ở dashboard prototype.

## Định nghĩa API

Tổng quan toàn bộ dữ liệu hiện có; chưa có lọc thời gian, tăng trưởng, biểu đồ theo ngày hay export.

| Trường | Cách tính |
|---|---|
| totalGmv | Tổng ProductPrice của đơn ESCROW_HOLDING, IN_TRANSIT, COMPLETED_RELEASED, DISPUTED |
| totalPaidAmount | Tổng TotalAmount của cùng nhóm đơn trên, có vận chuyển và phí ký quỹ |
| platformEscrowRevenue | Tổng EscrowFee đã lưu của đơn COMPLETED_RELEASED, không tự nhân tỷ lệ phí |
| escrowHoldingBalance | Tổng Amount của bản ghi EscrowTransaction trạng thái HOLDING |
| totalOrders | Tổng đơn mọi trạng thái |
| completedOrders | Đơn COMPLETED_RELEASED |
| disputedOrders | Đơn hiện DISPUTED hoặc có bản ghi Dispute, gồm đã phân xử, mỗi đơn tính một lần |
| pendingDisputes | Số Dispute PENDING_REVIEW |
| pendingWithdrawalCount/Amount | Số lượng/tổng tiền WithdrawalRequest PENDING |
| totalVerifiedSellers | User hiện role Shopper và MerchantProfile APPROVED |
| totalActiveStores | Store active, chủ hiện role Shopper và MerchantProfile APPROVED |
| totalCustomers | User hiện CasualUser hoặc role User cũ |
| orderStatusCounts | Group theo trạng thái đơn, thứ tự ổn định |
| generatedAt | UTC khi hoàn tất lấy số liệu |

`totalGmv` trước bước này cộng TotalAmount; nay tách giá hàng hóa và tổng giá trị đơn để không gọi phí vận chuyển/ký quỹ là GMV hàng hóa. Đơn chưa thanh toán/đã hủy/đã hoàn tiền không vào hai tổng tiền này. Đây là tổng theo trạng thái hiện tại, không phải tổng dòng tiền từng nhận từ cổng thanh toán.

Ký quỹ HOLDING được đọc từ bảng escrow; có thể khác tổng payout chờ rút của từng ví. Phí ký quỹ từ đơn hoàn tất là một nguồn thu, không gồm phí khui kiện hoặc mọi nguồn doanh thu nền tảng. Số liệu chưa đại diện đối soát ngân hàng.

## BE

- `[Authorize(Roles="Admin")]` và kiểm tra Admin hiện tại trong DB, chặn JWT còn role Admin sau khi tài khoản đã đổi role/Banned.
- Response envelope thống nhất; lỗi không lộ exception nội bộ; `Cache-Control: no-store` khi trả thống kê.
- Group/aggregate ở SQL, AsNoTracking; không tải toàn bộ order/user để đếm trên FE hoặc thêm dữ liệu mẫu.
- Tổng đơn và biểu đồ trạng thái dùng cùng một truy vấn nhóm. Các tổng bảng khác đọc tuần tự; không có snapshot transaction xuyên bảng hoặc cơ chế realtime, nên dữ liệu cập nhật đồng thời có thể khác thời điểm một chút.
- Chỉ thay DTO/service/controller; không sửa entity/schema. Build BE 0 warning/error, EF xác nhận không có pending model changes, không cần migration mới.

## Kiểm thử 2026-10-15

- FE 103/103 tests qua, build thành công; lint 8 cảnh báo cũ ở prototype.
- SSR: giá trị report, chart/tỷ lệ, empty, Admin/loading, tích hợp dashboard bỏ số mẫu, role/guest gate.
- `scripts/analytics-api-smoke`: 16 nhóm HTTP qua Vite proxy thành công. Bao gồm guest/non-admin/stale JWT; 8 đơn thuộc đủ trạng thái; tách GMV và tổng thanh toán; phí/holding chính xác; lịch sử khiếu nại khác số pending; chỉ tính yêu cầu rút pending; KYC/shop đủ điều kiện; status counts tổng bằng totalOrders và UTC timestamp.
- Dữ liệu giả lập tạo theo mã phiên riêng và dọn trong finally; không gọi chuyển khoản, upload hay gửi notification.
- Browser: tài khoản admin giả lập vào Dashboard và trang `/admin/analytics`, tải lại timestamp, xem chỉ số và biểu đồ 8 đơn với hoàn tất 25%, các trạng thái còn lại 12,5%. Lưu ảnh `.codex-tmp/admin-analytics.png` và `.codex-tmp/admin-analytics-chart.png`. Dữ liệu/tài khoản fixture đã dọn và phiên thử được đưa về guest.

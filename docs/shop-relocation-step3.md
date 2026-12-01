# Admin duyệt đổi vị trí shop — Bước 3

## Sử dụng

Admin mở `/admin/shop-relocations` từ mục **Đổi địa chỉ shop** trong dashboard/thống kê. Danh sách tải từ BE, mặc định lọc PENDING; có lọc APPROVED, REJECTED, CANCELLED hoặc tất cả và phân trang. Chi tiết `/admin/shop-relocations/{id}` hiển thị shop, chủ shop, lý do chuyển, địa chỉ/tọa độ cũ lúc gửi, vị trí đề xuất trên cùng bản đồ (ghim xanh dương và chấm xanh lá).

Admin chọn duyệt hoặc từ chối, nhập lý do bắt buộc (tối đa 1000 ký tự), xem lại rồi xác nhận. Duyệt áp dụng ngay đúng địa chỉ/tọa độ shop đề xuất. Nếu chưa phù hợp, từ chối kèm lý do để shop gửi lại; không chỉnh tọa độ âm thầm trong thao tác duyệt. Chủ shop thấy người duyệt/thời điểm/lý do trong lịch sử và nhận thông báo liên kết đến `/shop-management/address-change`.

## API

JWT bắt buộc; BE kiểm tra role Admin hiện tại trong DB cho cả đọc và ghi, không chỉ tin role trong JWT.

- `GET /api/admin/shop-relocations?status=PENDING&page=1&pageSize=10`: trả items, totalCount, pendingCount, page, pageSize. Bỏ status để xem tất cả; page 1–100000, pageSize 1–50.
- `GET /api/admin/shop-relocations/{requestId}`: trả request cùng thông tin shop/chủ hiện tại, vị trí hiện tại và canApprove/approvalBlockReason.
- `POST /api/admin/shop-relocations/{requestId}/review`: `{ decision: "APPROVE" | "REJECT", reason, clientRequestId: UUID }`. DTO không nhận tọa độ, adminId hoặc trạng thái từ client.

Chủ shop vẫn dùng API bước 2; response bổ sung reviewedByUserId, reviewedByName, reviewedAt, reviewReason.

## Lưu trữ và transaction

Migration `20261015173437_AddShopRelocationReview` bổ sung các trường lịch sử xét duyệt và ReviewRequestId, unique filtered index cho ReviewRequestId khác null. Lưu snapshot tên admin kèm ID để tra cứu sau khi thông tin tài khoản thay đổi. Các trường nullable giữ tương thích dữ liệu cũ.

Duyệt/từ chối khóa hàng Store bằng UPDLOCK/HOLDLOCK giống create/cancel bước 2. Chỉ PENDING mới chuyển trạng thái. Duyệt còn yêu cầu shop active, owner hiện tại có role Shopper và KYC APPROVED, owner trùng người gửi, vị trí hiện tại trùng snapshot khi gửi; nếu lệch trả 409 và chỉ có thể xem lại hoặc từ chối.

Trong một transaction:

1. Ghi APPROVED/REJECTED, lý do, admin ID/tên và thời điểm UTC.
2. Nếu duyệt, cập nhật Store.Address/Latitude/Longitude/UpdatedAt và tất cả StoreLocation của shop; giữ ID hiện có hoặc tạo một dòng nếu chưa có. Các dòng StoreLocation trong MVP là dữ liệu phản chiếu cùng vị trí bản đồ shop, chưa phải quản lý chi nhánh độc lập.
3. Lưu một Notification cho chủ shop, type SHOP_RELOCATION. Lý do đầy đủ lưu tại yêu cầu; thông báo giới hạn trích tối đa 800 ký tự.

Chỉ commit khi tất cả thành công. Sau commit mới gửi SignalR; lỗi push được log, không làm mất thông báo DB hoặc đổi kết quả xét duyệt. Chuông FE hiện lấy dữ liệu bằng cơ chế polling hiện có. Nhấn liên kết thông báo khi đang ở trang đổi vị trí cũng tải lại dữ liệu theo navigation key.

Cùng UUID/admin/decision/reason gửi lại trả kết quả đã lưu, không cập nhật lại vị trí hoặc tạo trùng thông báo. UUID khác trên yêu cầu đã xử lý, UUID dùng lại ở yêu cầu khác, hoặc thay đổi quyết định/lý do với UUID cũ trả 409. FE giữ nguyên payload/UUID khi lỗi mạng/5xx để retry; 409 yêu cầu tải lại trạng thái. Hủy và xét duyệt đồng thời chỉ một bên thắng.

## Kiểm chứng

- FE: production build pass, lint các file thay đổi pass, 107/107 tests.
- BE: build 0 warning/error; migration đã áp dụng local; không có model change chưa migrate.
- `dotnet run --project scripts/shop-relocation-review-smoke/ShopRelocationReviewSmoke.csproj`: mặc định BE local cổng 5241; có thể đặt RELOCATION_REVIEW_TEST_URL nếu dùng cổng khác. 69 kiểm tra HTTP/DB gồm quyền/stale role, filter/detail, validation, audit, đồng bộ mọi nguồn tọa độ, map cũ/mới, thông báo, retry, hai admin xử lý đồng thời, duyệt vs hủy, snapshot bị đổi, shop inactive, tạo map row còn thiếu. Fault injection sau khi SQL ghi thành công xác nhận rollback cả quyết định/vị trí/thông báo. Push giả lập lỗi xác nhận thông báo DB vẫn còn. Retry quyết định cũ sau lần chuyển tiếp theo không đưa shop về vị trí cũ. Fixture dọn trong finally.
- Bộ kiểm tra bước 2 chạy lại: 51 kiểm tra pass trên BE mới.
- Trình duyệt: admin đăng nhập fixture, xem danh sách PENDING, mở bản đồ cũ/mới, chọn quyết định và lý do, xem lại, xác nhận; reload vẫn có trạng thái và audit. Ảnh `.codex-tmp/shop-relocation-reviewed.png` dùng shop tạm.

BE local ở cổng 5241 đã được khởi động lại bản mới; không thay đổi connection string. Hai màn hình admin prototype đã chuyển sang API, không đọc hoặc duyệt yêu cầu local cũ.

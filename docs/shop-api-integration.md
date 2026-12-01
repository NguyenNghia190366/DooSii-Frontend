# Luồng shop qua Axios

## Phạm vi đã nối

| Màn hình | API |
| --- | --- |
| Admin: danh sách hồ sơ, lọc trạng thái | `GET /api/admin/kyc-requests?status=PENDING/APPROVED/REJECTED` |
| Admin: chi tiết hồ sơ | `GET /api/admin/kyc-requests/{id}` |
| Duyệt hồ sơ | `PUT /api/admin/kyc-requests/{id}/approve` |
| Từ chối hồ sơ | `PUT /api/admin/kyc-requests/{id}/reject` |
| Quản lý shop của tôi | `GET /api/stores/me` (Bearer token) |
| Trang shop công khai | `GET /api/stores/{id}` |
| Bản đồ: danh sách có phân trang | `GET /api/stores?page=1&pageSize=20` |
| Bản đồ: shop gần tôi | `GET /api/map/nearby-stores?lat=...&lng=...&radiusKm=5&page=1&pageSize=20` |

`shopApi.js` và `adminApi.js` dùng Axios client chung. Các màn hình mới tải từ API khi mở trang; không lấy shop/hồ sơ từ localStorage hoặc fallback về shop mẫu. Request bị hủy khi đổi trang, đổi bộ lọc hoặc đổi người đăng nhập; lỗi có nút thử lại. Không persist KYC/giấy tờ.

## Quy tắc duyệt ở BE

Approve nhận `{ latitude, longitude, locationConfirmed: true }`. Cả hai tọa độ phải có giá trị hợp lệ. FE yêu cầu tick xác nhận vị trí cho cả tọa độ nhập tay, ghim trên bản đồ và kết quả geocoding; thay tọa độ sẽ bỏ tick.

BE dùng transaction Serializable và khóa cập nhật hồ sơ SQL Server. Lưu đồng thời `APPROVED`, role `Shopper`, `Store` và `StoreLocation`; lỗi sẽ rollback toàn bộ. Gửi duyệt lại hồ sơ đã approved và đã có shop trả kết quả cũ, không tạo shop mới. POST verdict cũ cũng dùng cùng logic và cần tọa độ/xác nhận khi duyệt. POST tạo shop cũ kiểm tra chủ shop đã có cửa hàng.

Reject bắt buộc có lý do, không tạo shop, không đổi role. Đã approved/rejected không được xét lại tùy ý (409); hồ sơ rejected phải được người dùng sửa/nộp lại trước.

Danh sách, nearby và chi tiết công khai chỉ trả shop active, chủ có role Shopper và KYC APPROVED. `stores/me` lấy owner từ token và vẫn cho chủ xem shop inactive. StoreDto bổ sung tọa độ, ảnh/avatar và thông tin kinh doanh đã lưu; không trả ảnh CCCD. Không thay schema, không có migration mới cho luồng này.

## Thử từ giao diện

1. Chạy BE với profile `https`, FE với `npm run dev` (cấu hình proxy ở tài liệu auth).
2. Tài khoản CasualUser gửi hồ sơ tại `/open-shop` với ảnh đã upload.
3. Admin mở `/admin/shop-applications`, lọc Chờ duyệt, chọn hồ sơ, kiểm tra ảnh/CCCD.
4. Nhập tọa độ hoặc chọn ghim; tick xác nhận rồi duyệt. Nếu từ chối, nhập lý do.
5. Người đăng ký mở `/open-shop` hoặc nhấn **Kiểm tra trạng thái mới nhất**. Khi approved, FE gọi `/Auth/me` để cập nhật role và hiển thị link quản lý shop.
6. Mở `/shop-management`; tải lại trang vẫn thấy shop. Link bản đồ lấy shop theo ID để focus đúng ghim ngay cả khi shop không ở trang danh sách đầu tiên.
7. Bản đồ hỗ trợ phân trang và bán kính 1/3/5/10 km. Truy vấn gần tôi lấy vị trí hiện tại khi nhấn nút; không gọi API liên tục theo từng cập nhật GPS. Shop thiếu/sai tọa độ không được render thành marker ở (0,0).

## Phần tiếp theo

- Quản lý shop hiện chỉ xem. Luồng xin đổi địa chỉ vẫn chưa có API và không được hiển thị như thao tác đã kết nối trên màn hình này.
- Đã nối API đọc danh sách/chi tiết sản phẩm và danh mục; xem [product-api-integration.md](./product-api-integration.md). Đăng/sửa sản phẩm, giữ đồ, thông báo và đơn hàng chưa nối trong luồng shop này.
- Hồ sơ đã approved từ trước nhưng chưa có Store không tự backfill khi đọc; `/stores/me` trả 404. Cần tạo shop qua endpoint hiện có hoặc xử lý backfill riêng theo dữ liệu thực tế.
- Upload Cloudinary, geocoding và tiles/routing vẫn phụ thuộc cấu hình/dịch vụ ngoài; HTTP smoke chỉ dùng URL ảnh test, không upload giấy tờ thật.

## Xác minh

- `npm test`: 48 tests qua, gồm chuẩn hóa shop/tọa độ và refresh role sau approval, logout khi refresh đang chạy.
- FE build thành công; lint không có lỗi (còn warnings ở các màn hình cũ). BE build 0 lỗi/0 warnings.
- HTTP/DB smoke qua proxy FE: quyền admin/owner, thiếu/sai/chưa xác nhận tọa độ không ghi DB, duyệt đồng thời không tạo trùng, StoreLocation/role được lưu, dữ liệu còn sau reload, danh sách/nearby, rejection và chủ bị Banned. Dữ liệu test tạm được dọn sau kiểm tra.

Đã qua 23 kiểm tra HTTP/DB. Có thể chạy lại khi FE/BE local đang hoạt động: từ folder FE chạy `dotnet run --project scripts/shop-api-smoke/ShopSmoke.csproj`. Script dùng DB cấu hình trong BE, tạo ba tài khoản test riêng và xóa các bản ghi do nó tạo trong `finally`. Chạy trong môi trường local/test.

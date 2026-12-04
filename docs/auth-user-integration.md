> [!NOTE]
> **Historical Milestone:** Toàn bộ Catalog/Order/Chat và trang Quên mật khẩu (/forgot-password) hiện đã tích hợp API đầy đủ. Xem [00-CONTEXT-INDEX.md](./00-CONTEXT-INDEX.md) và [password-recovery.md](./password-recovery.md).

# Auth và User qua Axios

Đã triển khai login/register/me/refresh, cập nhật profile, GET/POST/PUT/DELETE hồ sơ shop và luồng duyệt/tạo/xem shop qua Axios. Chi tiết luồng shop xem [shop-api-integration.md](./shop-api-integration.md). Catalog/order/chat và các chức năng admin khác vẫn dùng luồng hiện tại.

## Chạy local

1. BE: `dotnet run --project Doosii.API --launch-profile https` từ folder BE. Backend áp dụng migration khi khởi động.
2. FE: `npm install`, `npm run dev`. Mặc định `/api` được Vite chuyển tới `https://localhost:7117`. Dùng HTTPS tránh redirect từ cổng HTTP ra ngoài proxy và lỗi CORS trong trình duyệt.
3. Nếu thay host/port, tạo `.env.local` theo `.env.example`; `BACKEND_PROXY_TARGET` là địa chỉ BE, `VITE_API_BASE_URL` mặc định `/api`.
4. Production cần reverse proxy `/api` hoặc URL API riêng với CORS cấu hình ở BE. Proxy Vite chỉ có khi chạy dev.

Nếu BE chỉ chạy profile `http`, đặt `BACKEND_PROXY_TARGET=http://localhost:5241` trong `.env.local`. Nếu BE bật cả HTTP/HTTPS thì dùng cổng HTTPS. Vite tự khởi động lại khi sửa config; khi thay `.env.local` cần khởi động lại FE.

## Phiên đăng nhập

- Axios gắn Bearer token cho request cần đăng nhập. Token và refresh token được lưu riêng ở `doosii-auth-session`; không persist currentUser hoặc hồ sơ KYC trong Zustand.
- Khởi động gọi `/Auth/me`; UI chờ trước khi redirect. Không sử dụng tài khoản mock để đăng nhập. Login tester cũ đã bỏ.
- Nhiều request 401 dùng chung một lần refresh, thử lại tối đa một lần. Login/register không tự refresh. Refresh bị từ chối thì xóa phiên; lỗi mạng/5xx giữ token để thử lại.
- Logout xóa phiên local vì BE chưa có endpoint revoke/logout. Refresh đang chạy không khôi phục phiên đã logout.
- Google login và quên mật khẩu chưa thêm UI trong phạm vi này.

## Profile và role

- Role BE/FE thống nhất `CasualUser`, `Shopper`, `Admin`; không mapping từ Customer/Seller ở FE.
- Migration `20261013160000_RenameUserRoles` chuyển role cũ Customer→CasualUser và Seller→Shopper. Đã cập nhật default, đăng ký thường/Google, KYC approval, kiểm tra quyền shop/product và analytics.
- Profile sửa `fullName`, `avatarUrl`; email chỉ xem, không có phone/deliveryAddress. UserDto trả avatarUrl và status ở login/me/refresh/update.
- Cột DeliveryAddress cũ trên User được giữ để không xóa dữ liệu; không còn được nhận/cập nhật qua DTO profile. Địa chỉ kinh doanh vẫn thuộc hồ sơ shop; địa chỉ giao hàng thuộc đơn.

## Hồ sơ shop

- Tải hồ sơ của tôi từ BE; 404 nghĩa là chưa có hồ sơ, lỗi mạng/5xx hiển thị nút thử lại.
- Ảnh JPG/PNG/WebP ≤5MB; tối đa 8 ảnh shop. Upload từng ảnh qua `/uploads/image?folder=stores` và giấy tờ qua folder `kyc`; sau đó gửi URL trong JSON hồ sơ.
- Giữ URL upload trong lúc form mở để thử gửi lại không upload trùng. Các file upload không gắn vào hồ sơ do bỏ form cần cơ chế dọn file orphan riêng ở BE.
- Pending có thể sửa/hủy; rejected có thể sửa/nộp lại; approved chỉ xem. Admin duyệt với tọa độ đã xác nhận sẽ tự tạo shop và đổi role sang Shopper trong cùng transaction.
- BE lưu địa chỉ dạng chuỗi. Khi sửa, FE hiển thị địa chỉ đầy đủ, không tự đoán cách tách lại quận/phường.
- Cloudinary cần cấu hình hợp lệ ở BE. Chưa kiểm thử upload file thật tới Cloudinary; lỗi dịch vụ hiển thị trên form.

## Xác minh

- FE: unit tests cho refresh đồng thời, refresh thất bại, logout khi request đang chạy, DTO profile/application và lỗi API; cùng các tests nghiệp vụ hiện có.
- BE: build thành công 0 lỗi/0 warning; EF sinh SQL và áp dụng migration đổi role thành công trên DB local.
- HTTP/DB: 12 kiểm tra register/email trùng/login sai, me/profile/avatar, bỏ deliveryAddress, refresh rotation, tạo/xem/sửa/hủy hồ sơ. Tài khoản test tạm đã được xóa sau kiểm tra.

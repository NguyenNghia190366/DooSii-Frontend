# Đối chiếu Backend API và Frontend Doosii

Ngày kiểm tra: 12/10/2026. Nguồn: controller, DTO và service trong `../BE`; component, page và Zustand store trong `src`. Đây là kiểm tra source code, chưa chạy server hoặc kiểm thử HTTP/DB. Không thay đổi code nghiệp vụ.

## Kết luận

FE chưa gọi API nghiệp vụ BE; dữ liệu đang lấy từ mockData và Zustand persist. Fetch trong Map phục vụ tìm địa chỉ qua Photon. Có thể nối auth, KYC mở shop, map, shop, sản phẩm shop, đơn escrow, payOS, thông báo. Cần adapter DTO và thay action đồng bộ bằng async. Chat, pass đồ, giữ đồ có cọc, bài đăng gộp, chuyển địa chỉ có xét duyệt và cộng đồng chưa có API tương ứng.

## Vị trí nối theo nhóm

| Nhóm | FE và action hiện tại | Khả năng nối |
|---|---|---|
| Auth | Login.jsx → login; Register.jsx → register; App.jsx/MainLayout.jsx → khôi phục phiên, logout | Login/register/me/refresh dùng được sau đổi async; Google và khôi phục mật khẩu cần thêm UI. Không thấy endpoint logout/revoke. |
| Profile | UserProfile.jsx → updateProfile | PUT profile chỉ nhận fullName, avatarUrl, deliveryAddress; FE đang cho sửa email/phone nhưng BE chưa nhận. UserDto chưa trả avatar/phone/deliveryAddress/status. |
| KYC mở shop | ShopApplicationForm.jsx → submitShopApplication; AdminShopApplications.jsx, AdminShopApplicationDetail.jsx → reviewShopApplication | Map shopName→storeName, fullname→contactName, email→contactEmail, media→shopMediaUrls, cccdFront/Back→idCardFront/BackUrl, lat/lng→latitude/longitude. Địa chỉ object FE cần thống nhất với string BE. GET/PUT/DELETE hồ sơ của tôi có thể dùng cho xem/sửa/hủy hồ sơ. |
| Shop | Map.jsx, ShopDetail.jsx, ShopManagement.jsx | GET danh sách/detail/map dùng được; POST store cần bước tạo shop riêng. BE duyệt KYC chỉ đổi trạng thái và role Seller, chưa tự tạo Store như FE. Chưa có GET shop của tôi riêng. |
| Product | ShopDetail.jsx, ProductDetail.jsx, ShopProductDetail.jsx, ProductListingForm.jsx, CreateShopProduct.jsx | GET/POST/PUT/DELETE dùng cho sản phẩm shop cơ bản; thiếu nhiều trường FE và API danh sách sản phẩm toàn hệ thống cho Home.jsx. Danh sách theo store chỉ trả AVAILABLE, chưa đủ quản lý hàng LOCKED/SOLD. |
| Upload | ShopMediaPicker.jsx, ProductListingForm.jsx, ShopApplicationForm.jsx, ProductReviews.jsx, UserProfile.jsx; src/lib/shopApplicationMedia.js | Upload file thật trước, sau đó gửi URL trong DTO. BE ảnh jpg/jpeg/png/webp ≤5MB; nhiều ảnh tối đa 5/request. FE cho GIF/video và ảnh 10MB/video 30MB; phải thống nhất. |
| Order | Checkout.jsx → createOrder; Orders.jsx → updateOrderStatus/confirmOrderReceived; Dashboard.jsx | create-escrow, my-purchases, my-sales, detail, ship, confirm-received, dispute có thể nối. Không có API đổi status tùy ý như mock FE. DTO đặt đơn hiện cho một sản phẩm; cần lấy receiverName/receiverPhone/shippingAddress từ form. |
| Payment | Checkout.jsx | Thêm bước payos-qr sau tạo đơn; hiển thị checkoutUrl/qrCodeUrl, lấy trạng thái qua API. BE hiện payOS, chưa có endpoint riêng VNPAY/Visa/Napas/COD/cọc một phần như UI. Webhook là payOS→BE, FE không gọi. |
| Notification | components/layout/MainLayout.jsx → notifications/markNotificationRead | GET, unread-count, read, read-all nối được. SignalR /hubs/notifications có ReceiveNotification và ReceiveBroadcast; chưa có chat hub. |
| Store review | ShopDetail.jsx có thể thêm khu vực review shop | BE CRUD đánh giá SHOP; ProductReviews.jsx của FE đánh giá theo PRODUCT, có loại sai sót, vote, reply. Không thay thế trực tiếp. |
| Wallet | Dashboard.jsx có link /wallet | BE wallet/withdraw/withdrawals đã có, FE chưa có page/route Wallet. |
| Announcements | Có thể thêm ShopManagement.jsx và Home.jsx/Map.jsx | Thông báo sự kiện khui kiện, không phải ShopBatch gồm nhiều sản phẩm và không phải community post. Chưa có UI chuyên biệt. |
| Admin bổ sung | Có thể thêm trang quản trị | Disputes/arbitrate, withdrawals/process, analytics có API, FE chưa có màn hình tương ứng. Dashboard hiện thống kê theo người dùng, không nên dùng admin analytics cho mọi role. |

## Các khác biệt cần giải quyết

1. Role BE: Customer/Seller/Admin; FE: CasualUser/CasualSeller/Shopper/Admin. Customer→CasualUser, Seller→Shopper là mapping tạm cho chủ shop; CasualSeller chưa có tương đương riêng. Không dùng KYC shop thay cho xác thực pass đồ.
2. ID BE là int; ID mock FE có SHOP_01, SHOP_PRODUCT_..., APP_...; dùng ID server làm chuẩn. JSON fullName khác fullname; productId khác id; title khác name; storeId khác shopId. Các response phân trang cần lấy items bên trong data.
3. Product BE có categoryId/title/description/price/size/conditionPercent/styleTags/imageUrls. Thiếu quantity, brand, origin, material, colors, measurements, defects, sizeGuide, batchId, pass seller. Chưa có API categories; không đoán ID từ label FE.
4. KYC approval không nhận tọa độ admin xác nhận và không tạo Store. Cần thống nhất bước duyệt→refresh user/token→tạo Store; JWT cũ có thể còn role cũ.
5. FE tính commission 3%; OrderService tính escrowFee 2.5%, cộng vào tổng tiền. WalletService còn trừ escrowFee khi tính payout người bán. Cần thống nhất chính sách phí trước tích hợp.
6. OrderService hiện lấy giá, tên, sellerId từ request mà chưa đối chiếu Product thật. MockProductLockService vẫn trả true khi product không tồn tại. Cần sửa BE kiểm tra sản phẩm/người bán/giá và khóa an toàn trước dùng checkout thực tế.
7. FE dùng nhãn trạng thái tiếng Việt; BE dùng mã như PENDING_PAYMENT, ESCROW_HOLDING, IN_TRANSIT, COMPLETED_RELEASED. Giữ mã BE, dịch khi hiển thị; các nút mock giao/trả hàng không có API tương ứng đầy đủ.
8. Program.cs chưa có AddCors/UseCors; vite.config.js chỉ proxy Photon. Muốn gọi BE từ FE khác origin cần CORS hoặc dev proxy /api và /hubs. launchSettings: HTTP localhost:5241; HTTPS localhost:7117 theo profile. Swagger chỉ bật Development.
9. UserDto thiếu dữ liệu profile mà FE cần; không mặc định dữ liệu thiếu là dữ liệu thật. Không lưu users/password mock trong phiên backend.

## FE chưa có API tương ứng

- Chat.jsx: conversation, message, shopTags, conversationTags, quickReplies, depositRequests.
- PassItem.jsx, AdminSellerVerifications.jsx: KYC cá nhân pass đồ và đăng sản phẩm cá nhân.
- HoldItemModal.jsx, HoldManagement.jsx: đặt giữ có thời hạn và tiền cọc. Khóa sản phẩm 15 phút của escrow không tương đương luồng này.
- CreateShopBatch.jsx, EditShopBatch.jsx, ShopBatchDetail.jsx: bài đăng gộp và cập nhật nhiều sản phẩm.
- ShopAddressChangeForm.jsx, AdminShopRelocations.jsx, AdminShopRelocationDetail.jsx: hồ sơ đổi địa chỉ, duyệt và thời điểm hiệu lực. PUT store là đổi trực tiếp, không đáp ứng luồng này.
- Community.jsx, CommunityPostForm.jsx: post/comment/reply/like/report/moderation/solved comment.
- ProductReviews.jsx: review sản phẩm, vote, phản hồi shop.
- Home.jsx: API catalog sản phẩm toàn hệ thống, tìm kiếm/lọc/phân trang sản phẩm.

## Thứ tự triển khai

1. API client chung, biến VITE_API_BASE_URL/proxy, xử lý response success/message/data/errors, token/refresh, DTO adapters, loading/error; cập nhật caller để await action.
2. Auth và profile; khôi phục phiên bằng auth/me.
3. KYC mở shop + admin duyệt + bước tạo Store, map và shop detail.
4. Upload và sản phẩm shop; thống nhất schema đầy đủ và categories/catalog/owner inventory.
5. Sửa validation/locking và phí trong BE, rồi nối orders + payOS + ship/confirm/dispute.
6. Notifications; bổ sung wallet/admin pages/announcements nếu thuộc phạm vi MVP.
7. Bổ sung BE cho các luồng còn thiếu, sau đó nối FE tương ứng.

## Danh sách endpoint từ controller

Danh sách dưới đây được trích từ toàn bộ controller hiện có. JWT/Admin là quyền khai báo ở controller/action; service còn kiểm tra ownership/KYC và điều kiện nghiệp vụ.

| Controller | Method | Endpoint | Quyền khai báo |
|---|---|---|---|
| AdminController | GET | `/api/Admin/kyc-requests` | Admin |
| AdminController | GET | `/api/Admin/kyc-requests/pending` | Admin |
| AdminController | GET | `/api/Admin/kyc-requests/{id:int}` | Admin |
| AdminController | PUT | `/api/Admin/kyc-requests/{id:int}/approve` | Admin |
| AdminController | PUT | `/api/Admin/kyc-requests/{id:int}/reject` | Admin |
| AdminController | POST | `/api/Admin/kyc-requests/{id:int}/verdict` | Admin |
| AdminController | GET | `/api/Admin/disputes` | Admin |
| AdminController | POST | `/api/Admin/disputes/{id:int}/arbitrate` | Admin |
| AdminController | GET | `/api/Admin/withdrawals` | Admin |
| AdminController | POST | `/api/Admin/withdrawals/{id:int}/process` | Admin |
| AdminController | GET | `/api/Admin/analytics` | Admin |
| AnnouncementsController | POST | `/api/seller/announcements` | JWT |
| AnnouncementsController | GET | `/api/seller/announcements` | JWT |
| AnnouncementsController | GET | `/api/announcements/upcoming` | Public |
| AuthController | POST | `/api/Auth/register` | Public |
| AuthController | POST | `/api/Auth/login` | Public |
| AuthController | POST | `/api/Auth/google` | Public |
| AuthController | POST | `/api/Auth/refresh` | Public |
| AuthController | POST | `/api/Auth/forgot-password` | Public |
| AuthController | POST | `/api/Auth/verify-otp` | Public |
| AuthController | POST | `/api/Auth/reset-password` | Public |
| AuthController | GET | `/api/Auth/me` | JWT |
| MapController | GET | `/api/map/nearby-stores` | Public |
| NotificationsController | GET | `/api/Notifications` | JWT |
| NotificationsController | GET | `/api/Notifications/unread-count` | JWT |
| NotificationsController | PUT | `/api/Notifications/{id:int}/read` | JWT |
| NotificationsController | PUT | `/api/Notifications/read-all` | JWT |
| OrdersController | POST | `/api/Orders/create-escrow` | JWT |
| OrdersController | GET | `/api/Orders/{id:int}` | JWT |
| OrdersController | GET | `/api/Orders/my-purchases` | JWT |
| OrdersController | GET | `/api/Orders/my-sales` | JWT |
| OrdersController | POST | `/api/Orders/{id:int}/ship` | JWT |
| OrdersController | POST | `/api/Orders/{id:int}/confirm-received` | JWT |
| OrdersController | POST | `/api/Orders/{id:int}/dispute` | JWT |
| OrdersController | GET | `/api/Orders/{id:int}/dispute` | JWT |
| PaymentsController | POST | `/api/Payments/payos-qr` | JWT |
| PaymentsController | GET | `/api/Payments/order/{orderId:int}/status` | JWT |
| PaymentsController | POST | `/api/Payments/webhook` | Public |
| ProductsController | GET | `/api/products/{productId:int}` | Public |
| ProductsController | PUT | `/api/products/{productId:int}` | JWT |
| ProductsController | DELETE | `/api/products/{productId:int}` | JWT |
| SellerWalletController | GET | `/api/seller/wallet` | JWT |
| SellerWalletController | POST | `/api/seller/wallet/withdraw` | JWT |
| SellerWalletController | GET | `/api/seller/wallet/withdrawals` | JWT |
| StoreReviewsController | POST | `/api/stores/{storeId:int}/reviews` | JWT |
| StoreReviewsController | PUT | `/api/stores/{storeId:int}/reviews/{reviewId:int}` | JWT |
| StoreReviewsController | GET | `/api/stores/{storeId:int}/reviews` | Public |
| StoreReviewsController | DELETE | `/api/stores/{storeId:int}/reviews/{reviewId:int}` | JWT |
| StoresController | GET | `/api/stores` | Public |
| StoresController | POST | `/api/stores` | JWT |
| StoresController | PUT | `/api/stores/{storeId:int}` | JWT |
| StoresController | GET | `/api/stores/{storeId:int}` | Public |
| StoresController | GET | `/api/stores/{storeId:int}/products` | Public |
| StoresController | POST | `/api/stores/{storeId:int}/products` | JWT |
| UploadsController | POST | `/api/uploads/image` | JWT |
| UploadsController | POST | `/api/uploads/images` | JWT |
| UploadsController | DELETE | `/api/uploads/{*publicId}` | JWT |
| UsersController | PUT | `/api/users/profile` | JWT |
| UsersController | POST | `/api/users/seller-application` | JWT |
| UsersController | GET | `/api/users/seller-application/me` | JWT |
| UsersController | PUT | `/api/users/seller-application/me` | JWT |
| UsersController | DELETE | `/api/users/seller-application/me` | JWT |

# Ánh xạ Backend API ↔ Frontend (`DooSii-Frontend` ↔ `DooSii-Backend`)

*Đồng bộ trực tiếp từ source code thực tế (`src/api/*.js` ↔ `DooSii-Backend/Doosii.API/Controllers/`). Thay thế hoàn toàn bản snapshot cũ ngày 12/10/2026.*

## 1. Tổng quan Tích hợp
- **Trạng thái đối chiếu:** **26 REST API modules (~127 endpoint calls)** + **2 SignalR hubs** trên FE khớp **100%** với route & HTTP method trên `DooSii-Backend` (0 broken endpoints).
- **Nguồn dữ liệu:** `mockData.js` đã bị xóa hoàn toàn; mọi luồng nghiệp vụ chạy qua `axiosClient.js` (JWT Bearer + single-flight refresh) và `realtimeClient.js` (`@microsoft/signalr` `10.0.11`).
- **Roles đồng bộ:** `CasualUser`, `Shopper`, `Admin`, `Banned`.

## 2. Bảng Ánh xạ 26 REST API Modules & 2 SignalR Hubs

| FE API Module (`src/api/`) | BE Controller (`Doosii.API/Controllers/`) | Prefix / Hubs chính | Mức khớp |
| :--- | :--- | :--- | :---: |
| `authApi.js` + `axiosClient.js` | `AuthController.cs` | `/api/Auth/*` (register, login, refresh, forgot/verify/reset-password, me) | ✅ 7/7 |
| `userApi.js` | `UsersController.cs` | `/api/users/profile`, `/api/users/seller-application(/me)` | ✅ 5/5 |
| `passVerificationApi.js` | `PassVerificationController.cs` | `/api/pass-verification/*` (me, images, admin review) | ✅ 6/6 |
| `shopApi.js` | `StoresController.cs`, `MapController.cs` | `/api/stores/*`, `/api/map/nearby-stores` | ✅ 5/5 |
| `shopRelocationApi.js` | `ShopRelocationsController.cs`, `AdminShopRelocationsController.cs` | `/api/stores/{storeId}/relocation-requests/*`, `/api/admin/shop-relocations/*` | ✅ 6/6 |
| `productApi.js` | `ProductsController.cs`, `StoresController.cs` | `/api/products/*`, `/api/stores/{storeId}/products` | ✅ 9/9 |
| `productGroupApi.js` | `ProductGroupsController.cs` | `/api/product-groups/*`, `/api/stores/{storeId}/product-groups` | ✅ 6/6 |
| `storeReviewApi.js` | `StoreReviewsController.cs` | `/api/stores/{storeId}/reviews/*`, `/api/orders/{orderId}/review-context` | ✅ 6/6 |
| `announcementApi.js` | `AnnouncementsController.cs` | `/api/seller/announcements/*`, `/api/announcements/upcoming` | ✅ 4/4 |
| `uploadApi.js` | `UploadsController.cs` | `/api/uploads/image|images|resolve|{*publicId}` | ✅ 4/4 |
| `orderApi.js` | `OrdersController.cs`, `PaymentsController.cs` | `/api/Orders/*` (shop + pass, escrow + cod), `/api/Payments/payos-qr`, `order/{id}/status` | ✅ 16/16 |
| `shippingSettingsApi.js` | `StoreShippingController.cs` | `/api/shipping/provinces`, `/api/shipping/stores/{storeId}` | ✅ 3/3 |
| `shipmentApi.js` | `ShipmentTrackingController.cs` | `/api/Orders/{orderId}/shipment(/sync)` | ✅ 2/2 |
| `deliveryIssueApi.js` | `DeliveryIssuesController.cs` | `/api/orders/{orderId}/delivery-issue(/*)` | ✅ 2/2 |
| `returnApi.js` | `ReturnsController.cs` | `/api/returns/{orderId}(/{actionName})`, `/api/returns/admin/pending` | ✅ 4/4 |
| `disputeApi.js` | `OrdersController.cs`, `AdminController.cs` | `/api/Orders/{id}/dispute`, `/api/Admin/disputes/*` | ✅ 4/4 |
| `bankTransferApi.js` | `BankTransfersController.cs` | `/api/Orders/{id}/refund-transfer`, `/api/admin/bank-transfers/*` | ✅ 6/6 |
| `paymentReviewApi.js` | `PaymentReviewsController.cs` | `/api/admin/payment-reviews(/*)` | ✅ 2/2 |
| `pickupApi.js` | `PickupReservationsController.cs` | `/api/pickup-reservations/*` (settings, quote, mine, shop, accept/reject/cancel, pickup-code, verify-code, complete) | ✅ 13/13 |
| `pickupDepositApi.js` | `PickupDepositsController.cs` | `/api/pickup-deposits/*` (qr, refund, dispute, reviews, resolve) | ✅ 7/7 |
| `walletApi.js` | `SellerWalletController.cs`, `AdminController.cs` | `/api/seller/wallet/*` (get, transactions, access, withdrawals, withdraw), `/api/Admin/withdrawals/*` | ✅ 7/7 |
| `codFeeWalletApi.js` | `CodFeeWalletController.cs`, `CodFeeTopUpsController.cs` | `/api/seller/cod-fee-wallet(/*)`, `/api/admin/cod-fee-top-ups/reviews` | ✅ 5/5 |
| `communityApi.js` | `CommunityController.cs` | `/api/community/posts/*`, `/api/community/moderation/reports/*` | ✅ 15/15 |
| `chatApi.js` | `ChatController.cs` | `/api/chat/conversations/*` | ✅ 7/7 |
| `notificationApi.js` | `NotificationsController.cs` | `/api/Notifications/*` | ✅ 4/4 |
| `adminApi.js` | `AdminController.cs` | `/api/Admin/analytics`, `/api/Admin/kyc-requests/*` | ✅ 5/5 |
| `realtimeClient.js` | `Program.cs` (`ChatHub`, `NotificationHub`) | `/hubs/chat`, `/hubs/notifications` | ✅ 2/2 |

## 3. Ghi chú về Endpoints Legacy / Không gọi từ FE
- **Đã khóa 503 trên BE (`[LegacyCommunityUnavailable]`):** `ForumController` (`/api/forum/*`) và `SpotSharingController` (`/api/forum/posts/spot`, `/api/stores/{id}/spot-posts`) — FE đã ngừng gọi hoàn toàn và chuyển sang `communityApi.js` (`/api/community/*`).
- **Endpoints BE còn mở nhưng FE hiện không gọi:** `POST /api/Auth/google`, `POST /api/stores`, `DELETE /api/products/{id}`, `CommunityInteractionsController` (`/api/forum/interaction-summaries` & `posts/{postType}/{postId}/*`), và một số route Admin trùng lặp cũ (`/api/Admin/kyc-requests/pending`, `verdict`, `/api/Admin/reports`).

# 03 — Client State, Storage & Data Contracts (Frontend)

*(Tài liệu này mô tả tầng trạng thái client, localStorage, SignalR session và các bộ chuyển đổi dữ liệu DTO của `DooSii-Frontend`, ánh xạ với Database Schema tại `DooSii-Backend/documents/03-DATABASE-AND-ENTITIES.md`).*

## 1. Client State & Persistence (`src/store/` & `src/api/`)

| Thành phần | Storage Key / Location | Vai trò & Vòng đời |
| :--- | :--- | :--- |
| **Auth Token Storage** | `localStorage['doosii-auth-session']`<br>[tokenStorage.js](../src/api/tokenStorage.js) | Lưu `accessToken`, `refreshToken`, `expiresAt`; lắng nghe `window.addEventListener('storage')` để đồng bộ login/logout giữa nhiều tab. |
| **Single-Flight Refresh** | [sessionRefresh.js](../src/api/sessionRefresh.js) | Dùng chung giữa `axiosClient.js` và `realtimeClient.js` (SignalR `accessTokenFactory`), đảm bảo nhiều request 401 đồng thời chỉ gọi `POST /Auth/refresh` đúng 1 lần và chống race bằng `sessionEpoch`. |
| **Zustand Store** | [useStore.js](../src/store/useStore.js)<br>[authUserActions.js](../src/store/authUserActions.js) | Quản lý `currentUser`, `authReady`, `shopApplication`, các action `login`, `register`, `logout`, `restoreSession` (`/Auth/me`), `updateProfile`, `load/submit/deleteShopApplication`. |
| **Legacy Migration** | [localDataMigration.js](../src/lib/localDataMigration.js) | Dọn toàn bộ dữ liệu mock prototype cũ (`doosii-storage` từ bản tháng 7) sang `legacyArchive`, chặn khôi phục `currentUser`/tokens giả từ trình duyệt. |
| **SignalR Session** | [realtimeSession.js](../src/lib/realtimeSession.js) | Quản lý 2 kết nối `HubConnection`: `/hubs/chat` (`ReceiveMessage`, `ReceiveProductCard`, `MessagesRead`, `ConversationChanged`, `UserTyping`, `ChatError`) và `/hubs/notifications` (`ReceiveNotification`, `ReceiveBroadcast`, `NotificationsChanged`). |

## 2. Static Reference Data (`src/data/`)

| File | Mục đích | Trạng thái |
| :--- | :--- | :---: |
| [hoChiMinhLocations.js](../src/data/hoChiMinhLocations.js) | Danh sách khu vực/quận huyện TP.HCM hỗ trợ chọn địa chỉ cửa hàng | ✅ Active |
| [productOptions.js](../src/data/productOptions.js) | Danh mục gợi ý style/size/condition khi đăng sản phẩm & bài PASS | ✅ Active |

*(Ghi chú: File prototype cũ `legacyVerificationUsers.js` và action `reviewSellerVerification` đã bị xóa trong đợt Security Hardening; `useStore.js` chỉ giữ mảng rỗng `users: []` và `sellerVerifications: []` để tương thích migration `localDataMigration.js`).*

## 3. Quy ước Contract giữa FE Adapters (`src/lib/*`) & Backend DTOs
- **API Envelope:** `axiosClient.js` tự động bóc `response.data.data` khi `success === true`, và chuẩn hóa thông điệp lỗi từ `response.data.message` / `errors`.
- **Optimistic Concurrency:** Mọi mutation trên Đơn hàng, Trả hàng, Sự cố giao hàng, Chuyển địa chỉ, Bài cộng đồng, Pickup Reservation và Bank Transfer đều truyền lại trường `version` (chuỗi Base64 `RowVersion` từ server).
- **Idempotency (`clientRequestId`):** Các thao tác ghi quan trọng (Chat, Community post/comment, Withdrawal, Announcement, Relocation, Pickup) giữ `clientRequestId` (UUID) khi retry để Backend chống tạo trùng.
- **PayOS QR & Return Flow:** [OrderPayment.jsx](../src/components/OrderPayment.jsx) gọi `POST /Payments/payos-qr`, render QR bằng thư viện `qrcode`, chỉ mở `checkoutUrl` thuộc HTTPS PayOS, và polling `GET /Payments/order/{id}/status` mỗi 5 giây; [PaymentReturn.jsx](../src/pages/PaymentReturn.jsx) nhận `/payment/success` & `/payment/cancel` rồi điều hướng về `/orders/:id`.

# 04 — Features, Routes & API Integration Matrix (Frontend)

*Tất cả **26 REST API modules (~127 endpoint calls)** + **2 SignalR hubs** đã được kiểm chứng khớp **100%** với `DooSii-Backend`.*

## 1. Bản đồ Toàn bộ Routes & API Modules (`src/App.jsx` & `src/api/`)

| Module / Nhóm tính năng | FE Routes (`src/App.jsx`) | Status | API Module (`src/api/`) | Ghi chú |
| :--- | :--- | :---: | :--- | :--- |
| **Auth & Password Recovery** | `/login`, `/register`, `/forgot-password` | ✅ Done | `authApi.js`, `axiosClient.js` | JWT + Refresh rotation, OTP quên mật khẩu |
| **Profile, Shop KYC & PASS KYC** | `/user-profile`, `/open-shop`, `/pass-verification` | ✅ Done | `userApi.js`, `passVerificationApi.js`, `uploadApi.js` | Upload ảnh Cloudinary; ảnh CCCD gửi multipart bảo vệ riêng |
| **Home, Catalog, Map & Events** | `/`, `/discover`, `/map`, `/product/:id`, `/shop/:shopId`, `/events` | ✅ Done | `productApi.js`, `shopApi.js`, `storeReviewApi.js`, `announcementApi.js` | Leaflet + GPS + OSRM routing + Nominatim geocoding |
| **Shop Management & Batches** | `/shop-management`, `/shop-management/events`, `/shop-management/products/new`, `/shop-management/products/batch`, `/shop-management/products/:id`, `/shop-batches/:id`, `/shop-batches/:id/edit`, `/shop-management/address-change` | ✅ Done | `productApi.js`, `productGroupApi.js`, `shopApi.js`, `shopRelocationApi.js`, `shippingSettingsApi.js`, `announcementApi.js` | Đăng món lẻ, bài gộp batch, lịch khui kiện, đổi địa chỉ có duyệt bản đồ, cài đặt ship |
| **Checkout, Orders & PayOS** | `/checkout/:productId`, `/checkout/pass/:postId`, `/payment/success`, `/payment/cancel`, `/orders`, `/orders/:id` | ✅ Done | `orderApi.js`, `shipmentApi.js`, `deliveryIssueApi.js`, `returnApi.js`, `disputeApi.js`, `bankTransferApi.js` | Hỗ trợ cả Shop Product & PASS Post, Online PayOS QR + COD, vận đơn, trả hàng, khiếu nại, hoàn tiền |
| **Retired Legacy Checkout** | `/checkout` | ⚠️ Retired | *(None — `RetiredCommerceNotice`)* | Giữ màn hình thông báo cho bookmark cũ |
| **Pickup Reservation & Deposit** | `/holds`, `/holds/new/:productId`, `/holds/:id` | ✅ Done | `pickupApi.js`, `pickupDepositApi.js` | Đặt lịch, duyệt/từ chối, cọc 20% PayOS QR, mã PIN 6 số (`/pickup-code`, `/verify-code`), hoàn tất tại quầy |
| **Unified Wallet & COD Fee** | `/wallet`, `/cod-fee-wallet` *(redirect `/wallet`)* | ✅ Done | `walletApi.js`, `codFeeWalletApi.js`, `bankTransferApi.js` | Xem số dư, lịch sử giao dịch hợp nhất, nạp ví phí COD, tạo lệnh rút tiền |
| **Community (Unified PASS/OTHER)** | `/community`, `/community/new`, `/pass` *(redirect)*, `/community/posts/:id`, `/community/posts/:postType/:id`, `/community/posts/:id/edit` | ✅ Done | `communityApi.js` | Hợp nhất `/api/community/posts`, reaction, comment, report (không còn gọi `/api/forum/*`) |
| **Chat & Notifications Realtime** | `/chat`, Bell dropdown trên `MainLayout` | ✅ Done | `chatApi.js`, `notificationApi.js`, `realtimeClient.js` | SignalR `/hubs/chat` + `/hubs/notifications`, typing indicator, read receipt, product card |
| **Dashboard & Admin Portal (13 routes)** | `/dashboard`, `/admin/analytics`, `/admin/bank-transfers`, `/admin/payment-reviews`, `/admin/cod-fee-top-ups`, `/admin/withdrawals`, `/admin/disputes`, `/admin/disputes/:orderId`, `/admin/returns`, `/admin/community-reports`, `/admin/shop-applications`, `/admin/shop-applications/:id`, `/admin/shop-relocations`, `/admin/shop-relocations/:id`, `/admin/seller-verifications` | ✅ Done | `adminApi.js`, `bankTransferApi.js`, `paymentReviewApi.js`, `codFeeWalletApi.js`, `walletApi.js`, `disputeApi.js`, `returnApi.js`, `communityApi.js`, `shopRelocationApi.js`, `passVerificationApi.js` | Toàn bộ 13 routes Admin đã nối API thật (`AdminSellerVerifications` map tới `ApiAdminPassVerifications.jsx`) |

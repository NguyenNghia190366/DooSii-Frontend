# DooSii Frontend (React 19 + Vite 8)

Giao diện Web SPA chính thức của nền tảng **DooSii** (mua bán đồ 2nd-hand / thrift O2O), tích hợp trực tiếp với `DooSii-Backend` (ASP.NET Core 10 REST API + SignalR Realtime).

> **Dành cho Dev & AI Agent:** Đọc [docs/00-CONTEXT-INDEX.md](./docs/00-CONTEXT-INDEX.md) trước để nắm toàn bộ kiến trúc, 55 routes, 26 API modules và trạng thái triển khai mới nhất.

---

## 1. Tech Stack

- **Core:** React `19.2.7`, React Router DOM `7.18.7`, Vite `8.4.0`, Tailwind CSS `4.3.2`, Lucide React `1.24.0`
- **State & Networking:** Zustand `5.0.14`, Axios `1.20.0` (single-flight JWT refresh + `sessionEpoch` guard), `@microsoft/signalr` `10.0.11`
- **Map, Routing & Payments:** Leaflet `1.9.4`, React Leaflet `5.0.0`, OSRM / Nominatim, `qrcode` `1.5.4` (PayOS VietQR)
- **Tooling & Testing:** `oxlint` `1.71.0`, `node --test` (**46 test files / 202 tests**), `npm audit` (**0 vulnerabilities**)

---

## 2. Tính năng đã Tích hợp với Backend API

1. **Auth, Profile & KYC:** Đăng nhập/đăng ký JWT + Refresh Token rotation (`AuthBootstrap`), Quên mật khẩu qua OTP (`/forgot-password`), Cập nhật hồ sơ (`/user-profile`), Đăng ký mở Shop (`/open-shop`), và Xác minh CCCD bán PASS (`/pass-verification`).
2. **Khám phá, Bản đồ & Sự kiện:** Trang chủ, Danh mục lọc nâng cao (`/discover`), Bản đồ cửa hàng + GPS + chỉ đường OSRM (`/map`), Chi tiết sản phẩm & Shop + đánh giá (`/product/:id`, `/shop/:shopId`), Lịch khui kiện (`/events`).
3. **Quản lý Cửa hàng (Shopper):** Đăng sản phẩm lẻ & bài gộp batch (`/shop-management/*`, `/shop-batches/*`), Lịch khui kiện (`/shop-management/events`), Đổi địa chỉ có duyệt bản đồ (`/shop-management/address-change`), Cài đặt phí ship & Pickup.
4. **Checkout, Đơn hàng 2 Nguồn & Hậu mãi:** Mua sản phẩm Shop (`/checkout/:productId`) & bài PASS (`/checkout/pass/:postId`) qua PayOS QR hoặc COD, theo dõi đơn (`/orders`, `/orders/:id`), return/hoàn tiền, sự cố giao hàng, khiếu nại tranh chấp & chuyển khoản hoàn tiền.
5. **Pickup Reservation & Deposit (O2O Giữ đồ tại shop):** Tạo lịch giữ đồ (`/holds/new/:productId`), quản lý giữ đồ (`/holds`, `/holds/:id`), đặt cọc PayOS QR 20%, sinh & xác minh mã PIN 6 số tại quầy.
6. **Cộng đồng Hợp nhất (`/community`):** Đăng & sửa bài `PASS` / `OTHER` qua `/api/community/posts`, tương tác reaction/comment/report (thay thế hoàn toàn `/api/forum/*` cũ).
7. **Ví Thống nhất & Phí COD:** `/wallet` (chuyển hướng từ `/cod-fee-wallet`) quản lý số dư, lịch sử giao dịch hợp nhất, nạp ví phí COD và tạo lệnh rút tiền.
8. **Chat & Thông báo Realtime:** SignalR `/hubs/chat` (`/chat`) và `/hubs/notifications` (`RealtimeBootstrap`).
9. **Admin Portal (13 routes):** Analytics, Duyệt Shop KYC, Duyệt Đổi địa chỉ Shop, Duyệt PASS KYC, Trọng tài Tranh chấp, Trả hàng, Báo cáo Cộng đồng, Rút tiền, Chuyển khoản Ngân hàng, Đối soát Thanh toán, Duyệt Nạp phí COD.

---

## 3. Cấu hình Môi trường & Chạy Local

Tạo file `.env` từ [.env.example](./.env.example):

```env
VITE_API_BASE_URL=/api
VITE_SIGNALR_BASE_URL=/hubs
BACKEND_PROXY_TARGET=https://localhost:7117
VITE_GEOCODING_URL=
VITE_OSRM_URL=
```

> **Lưu ý bảo mật (`src/lib/publicEnv.js`):** Không bao giờ đặt secret server (DB, JWT, PayOS, Cloudinary, SMTP) vào biến `VITE_*`. Khi chạy `npm run build`, Vite sẽ tự động kiểm tra và từ chối mọi URL không phải HTTPS hợp lệ (ngoại trừ `/api` và `/hubs` dùng chung origin).

### Lệnh phát triển & kiểm thử
```powershell
npm install
npm run dev       # Chạy Vite dev server + proxy /api, /hubs (WS), /photon/api
npm run lint      # Chạy oxlint (0 warnings / 0 errors)
npm test          # Chạy 202 unit tests trong src/lib/*.test.js
npm run build     # Build Production ra dist/
npm run preview   # Xem trước bản build Production
```

---

## 4. Deploy lên Vercel

Repo đã cấu hình sẵn [vercel.json](./vercel.json) (SPA rewrite `/(.*) -> /index.html` và bộ Security Headers: `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) cho React Router. Khi deploy tách origin trên Vercel, thiết lập 4 biến môi trường Production:

- `VITE_API_BASE_URL` = `https://<api-domain>/api`
- `VITE_SIGNALR_BASE_URL` = `https://<api-domain>/hubs`
- `VITE_GEOCODING_URL` = `https://nominatim.openstreetmap.org/search`
- `VITE_OSRM_URL` = `https://router.project-osrm.org`

---

## 5. Tài liệu Dự án (`docs/`)

- [00-CONTEXT-INDEX.md](./docs/00-CONTEXT-INDEX.md) — Chỉ mục đọc trước & Tech Stack
- [01-REQUIREMENTS-AND-RULES.md](./docs/01-REQUIREMENTS-AND-RULES.md) — Quy tắc RBAC, Env Guard & Conventions
- [02-ARCHITECTURE-AND-MAP.md](./docs/02-ARCHITECTURE-AND-MAP.md) — Kiến trúc SPA & Bản đồ thư mục
- [03-DATABASE-AND-ENTITIES.md](./docs/03-DATABASE-AND-ENTITIES.md) — Client State, Token & DTO Contracts
- [04-FEATURES-AND-APIS.md](./docs/04-FEATURES-AND-APIS.md) — Ma trận 55 Routes & 26 API Modules
- [05-ACTIVE-PROGRESS.md](./docs/05-ACTIVE-PROGRESS.md) — Trạng thái Deploy Live & Tech Debt
- [backend-api-fe-mapping.md](./docs/backend-api-fe-mapping.md) — Ánh xạ chi tiết FE `src/api/*` $\leftrightarrow$ BE Controllers

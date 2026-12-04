# DooSii Frontend — Context Index (Read First)

## Project Overview
- **Domain:** Web SPA cho nền tảng đồ 2nd-hand / thrift O2O (**DooSii**), kết nối trực tiếp ASP.NET Core 10 REST API & SignalR realtime (không còn dùng `mockData.js`).
- **Quy mô hiện hành:** 46 page components (`src/pages/`), 72 components (`src/components/`), 55 routes + catch-all fallback (`src/App.jsx`, bọc `ErrorBoundary`), 26 REST API modules + 2 SignalR hubs (`src/api/`), 46 unit test files (**202/202 pass**).
- **Source of Truth:** Bộ `00`–`05` này được đồng bộ trực tiếp từ codebase hiện tại trên nhánh `wee/security-hardening` (Deploy Setup + Full Security Hardening Gói 1–3) và thay thế các snapshot cũ từ giai đoạn MVP/B8.

## Tech Stack Matrix

| Layer | Technology & Version | Root Path |
| :--- | :--- | :--- |
| **UI Framework** | React `19.2.7`, React Router DOM `7.18.7`, Tailwind CSS `4.3.2`, Lucide React `1.24.0` | `src/pages/`, `src/components/` |
| **State & Session** | Zustand `5.0.14` (`useStore.js` + `authUserActions.js`), multi-tab token sync | `src/store/`, `src/api/tokenStorage.js` |
| **HTTP & Realtime** | Axios `1.20.0` (single-flight JWT refresh), `@microsoft/signalr` `10.0.11` | `src/api/`, `src/lib/realtimeSession.js` |
| **Map, Routing & QR** | Leaflet `1.9.4`, React Leaflet `5.0.0`, OSRM / Nominatim, `qrcode` `1.5.4` | `src/pages/Map.jsx`, `src/components/OrderPayment.jsx` |
| **Build & Tooling** | Vite `8.4.0`, `oxlint` `1.71.0`, `node --test`, Vercel SPA (`vercel.json`) | `vite.config.js`, `vercel.json` |

## Golden Rules & Guardrails
- **Public Env Only (`VITE_*`):** `vite.config.js` chạy `assertPublicEnv` & `assertProductionPublicEnv` (`src/lib/publicEnv.js`) — tuyệt đối cấm biến bí mật (DB/JWT/PayOS/Cloudinary/SMTP) dùng prefix `VITE_*`, và Production bắt buộc HTTPS domain thật (hoặc `/api`, `/hubs` cùng origin).
- **Server Authority:** Mọi tính toán tiền hàng, phí nền tảng 2.5%, số dư ví, quyền truy cập và trạng thái đơn/pickup lấy từ Backend API; không tự suy diễn/cache mock state.
- **Session Epoch & Input/URL Guard:** Mọi tác vụ bất đồng bộ sau logout/đổi user đều bị chặn qua `sessionEpoch` trong `axiosClient.js` và `authUserActions.js`; mọi liên kết bằng chứng/ảnh ngoài bắt buộc qua `safeHttpsUrl()` và route `:id` kiểm tra `isPositiveIntId()` + `encodeURIComponent()` (`src/lib/safeUrl.js`); `vercel.json` áp bộ Security Headers (`CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`).
- **Branch Protection:** Không sửa trực tiếp `main`; toàn bộ deploy/hardening/docs tập trung trên nhánh `wee/security-hardening` để leader review và merge vào `main`.

## Context Routing Map

| Nhiệm vụ của Agent / Dev | Đọc file này trước |
| :--- | :--- |
| Hiểu quy tắc env, RBAC UI, URL/ID hardening & conventions | [01-REQUIREMENTS-AND-RULES.md](./01-REQUIREMENTS-AND-RULES.md) |
| Hiểu cấu trúc `src/`, Bootstrap Auth/SignalR, Vite proxy & lệnh build/test | [02-ARCHITECTURE-AND-MAP.md](./02-ARCHITECTURE-AND-MAP.md) |
| Hiểu Zustand store, localStorage keys, token refresh & DTO adapters | [03-DATABASE-AND-ENTITIES.md](./03-DATABASE-AND-ENTITIES.md) |
| Tra cứu 55 Routes, 26 API modules $\leftrightarrow$ BE Controllers & SignalR events | [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md) |
| Xem trạng thái Deploy Vercel live, kiểm thử 202/202 & Security Hardening | [05-ACTIVE-PROGRESS.md](./05-ACTIVE-PROGRESS.md) |
| Bảng ánh xạ nhanh FE API $\leftrightarrow$ BE Controllers | [backend-api-fe-mapping.md](./backend-api-fe-mapping.md) |

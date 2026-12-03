# 01 — Requirements, UI Rules & Conventions (Frontend)

## 1. Quy tắc Phân quyền Giao diện (RBAC & Layout)
- **Roles đồng bộ từ Backend:** `CasualUser`, `Shopper`, `Admin`, và khách vãng lai (`Guest`).
- **Điều hướng theo vai trò:** [MainLayout.jsx](../src/components/layout/MainLayout.jsx) và [ShopperDashboardLayout.jsx](../src/components/layout/ShopperDashboardLayout.jsx) render sidebar/header theo `currentUser.role`; menu quản trị 4 nhóm định nghĩa tại [adminNavigation.js](../src/lib/adminNavigation.js).
- **Bảo mật phiên đăng nhập:**
  - Token lưu trong `localStorage['doosii-auth-session']` (`src/api/tokenStorage.js`), tự đồng bộ giữa các tab qua sự kiện `storage`.
  - Khi gặp `401` (trừ request đánh dấu `publicRequest: true`), `axiosClient.js` gọi `sessionRefresh.js` theo cơ chế single-flight (chỉ refresh 1 lần cho nhiều request đồng thời) và kiểm tra `sessionEpoch` để không ghi đè phiên mới sau khi logout.

## 2. Quy tắc Môi trường & Build Production (`src/lib/publicEnv.js`)
- **Chặn rò rỉ Secret:** `assertPublicEnv()` từ chối build ngay nếu phát hiện tên biến `VITE_*` chứa `SECRET`, `PASSWORD`, `CHECKSUM`, `PRIVATE_KEY`, `CONNECTION_STRING`, `API_KEY`, `ACCESS_TOKEN`, `REFRESH_TOKEN`, `CODE_PEPPER`, `JWT_SIGNING_KEY`, `PAYOS`.
- **Chặn URL không an toàn ở Production (`vite build`):** `assertProductionPublicEnv()` kiểm tra 4 biến `VITE_API_BASE_URL`, `VITE_SIGNALR_BASE_URL`, `VITE_GEOCODING_URL`, `VITE_OSRM_URL` — chỉ chấp nhận HTTPS domain công khai hợp lệ (không `localhost`, không IP, không `.invalid`/`.example`, không chứa credentials/fragment) hoặc đường dẫn tương đối chính xác `/api`, `/hubs`.
- **Bản đồ & Tìm đường ở Production:** `src/pages/Map.jsx` và `src/lib/shopApplicationLocation.js` chỉ dùng fallback mặc định ở môi trường `DEV`. Khi deploy tách origin (Vercel), bắt buộc truyền `VITE_GEOCODING_URL` (chuẩn Nominatim `format=jsonv2`) và `VITE_OSRM_URL`.

## 3. Coding Conventions & Verification
- **API Abstraction:** Mọi gọi REST đi qua `src/api/*.js` (dùng `axiosClient` tự unwrap `{ success: true, data }`), không gọi `fetch` trực tiếp vào BE ngoài geocoding/routing công cộng.
- **Data Hooks:** Tải dữ liệu bất đồng bộ chuẩn dùng `useApiResource` kèm `AbortController` signal để hủy request khi unmount/đổi filter.
- **Bảo mật URL, Route ID & Form:**
  - Dùng `safeHttpsUrl()` (`src/lib/safeUrl.js`) cho toàn bộ URL bằng chứng/ảnh từ người dùng (chặn `javascript:`, `data:`, `http://`, credentials, >500 ký tự) và luôn kèm `rel="noopener noreferrer"`.
  - Kiểm tra `isPositiveIntId()` trước khi gọi API chi tiết ở các trang `:id` và bọc `encodeURIComponent()` trên path segment ở `shopApi`, `orderApi`, `adminApi`, `shopRelocationApi`.
  - Form đăng ký (`Register.jsx`) và đặt lại mật khẩu (`ForgotPassword.jsx`) đồng bộ độ dài mật khẩu `8–72` ký tự với Backend.
- **Bắt buộc verify trước khi báo hoàn tất:**
  1. `npm run lint` (`oxlint` — 0 warning / 0 error).
  2. `npm test` (`node --test src/lib/*.test.js` — **202/202 pass**).
  3. `npm audit` (**0 vulnerabilities**).
  4. `npm run build` (`vite build` với bộ biến Production HTTPS).

## 4. Phân vùng Mã nguồn

| Phạm vi | Đường dẫn | Ghi chú |
| :--- | :--- | :--- |
| **API & Realtime Layer** | `src/api/`, `src/lib/realtimeSession.js` | Khớp 100% với 32 BE controllers & 2 SignalR hubs; path IDs được `encodeURIComponent`. |
| **Business Helpers & Unit Tests** | `src/lib/*.js`, `src/lib/*.test.js` | 46 file unit test (gồm `safeUrl.test.js`) chạy trực tiếp bằng `node --test`. |
| **Pages & Components** | `src/pages/`, `src/components/` | 46 page `.jsx` + 72 components (gồm `ErrorBoundary.jsx`); đã dọn sạch 4 dead prototype files. |
| **Deploy Config** | `vercel.json`, `vite.config.js`, `.env.example` | `vercel.json` xử lý SPA rewrite `/(.*) -> /index.html` + Security Headers (`CSP`, `X-Frame-Options`, `nosniff`, `Permissions-Policy`, `Referrer-Policy`). |

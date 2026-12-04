# 05 — Active Progress & Live Deployment Status (Frontend)

*Cập nhật lần cuối: 03/12/2026 (nhánh `wee/security-hardening`, sẵn sàng PR merge vào `main`).*

## 1. Completed Milestones
- **Full API & Realtime Integration:** Loại bỏ hoàn toàn `mockData.js`; đấu nối xong 26 REST API modules (~127 endpoint calls) + 2 SignalR hubs (`/hubs/chat`, `/hubs/notifications`) khớp 100% với `DooSii-Backend`.
- **Full Security Hardening (Gói 1 + 2 + 3):**
  - Bổ sung bộ Security Headers trên Vercel ([vercel.json](../vercel.json)): `CSP`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`.
  - Vá lỗ hổng dependency `ws` qua `npm audit fix` (**0 vulnerabilities**); xóa ảnh dư `public/Screenshot 2026-07-27 151337.png`.
  - Tạo [safeUrl.js](../src/lib/safeUrl.js) + [safeUrl.test.js](../src/lib/safeUrl.test.js), áp `safeHttpsUrl()` + `rel="noopener noreferrer"` cho toàn bộ liên kết bằng chứng/ảnh và `isPositiveIntId()` + `encodeURIComponent()` cho các route `:id`.
  - Đồng bộ form [Register.jsx](../src/pages/Register.jsx) với rule mật khẩu `8–72` ký tự của Backend; cập nhật `<title>DooSii — Sàn Đồ Si An Toàn</title>` trong [index.html](../index.html).
  - Bổ sung [ErrorBoundary.jsx](../src/components/ErrorBoundary.jsx) và catch-all `<Route path="*" />` trong [App.jsx](../src/App.jsx); xóa sạch 4 dead prototype files (`AdminSellerVerifications.jsx`, `CommunityActionDialog.jsx`, `App.css`, `legacyVerificationUsers.js`) cùng `reviewSellerVerification` trong `useStore.js`.
- **Verification Suite:** `oxlint` 0 warning / 0 error; `npm test` đạt **202/202 tests** (46 test files); `npm audit` **0 vulnerabilities**; `vite build` Production thành công; `check-secrets.mjs` **0 findings**.
- **Cloud Deployment trên Vercel:**
  - Domain live: `https://doo-sii-frontend.vercel.app`, trỏ API & SignalR về Backend SmarterASP `https://yewehehe-001-site1.gtempurl.com`.
  - Mã nguồn đã push đầy đủ lên `origin` và fork Vercel `yewerighthere/DooSii-Frontend` trên nhánh `wee/security-hardening`.

## 2. Current Active Focus
- Hoàn tất đồng bộ `README.md` và `docs/` (`00`–`05`, `backend-api-fe-mapping.md`) lần cuối trên nhánh **`wee/security-hardening`** để leader review & merge Pull Request vào `main`.

## 3. Known Gaps & Tech Debt
- **🟡 P1 — Redeploy Vercel sau khi hoàn tất:** Chuyển Vercel Production Branch sang `wee/security-hardening` (hoặc `main` sau khi leader merge) và bấm **Redeploy** để kích hoạt bộ Security Headers + bản FE đã hardening.
- **🔵 P2 — Bundle size & Package name:** `package.json` vẫn giữ `"name": "checkpoint3mvp"`; một số ảnh hero và chunk JS > 500 kB (có thể code-split bằng `React.lazy` ở sprint tối ưu hiệu năng sau).

## 4. Next Steps
1. Leader review và merge Pull Request **`wee/security-hardening` → `main`**.
2. Redeploy dự án trên Vercel để áp dụng `vercel.json` Security Headers và bản FE hardened.
3. Nghiệm thu thực tế các luồng người dùng trên `https://doo-sii-frontend.vercel.app` (Login Admin, Register, Upload ảnh Cloudinary, PayOS QR, SignalR Chat).

# 02 — Architecture & Codebase Map (Frontend)

## 1. Kiến trúc Ứng dụng SPA

```mermaid
flowchart TD
    MAIN["main.jsx / App.jsx (ErrorBoundary + BrowserRouter - 55 Routes + Catch-All)"] --> AUTH["AuthBootstrap (/Auth/me)"]
    AUTH --> RT["RealtimeBootstrap (SignalR Manager)"]
    RT --> LAYOUT["MainLayout / ShopperDashboardLayout"]
    LAYOUT --> PAGES["46 Pages (Public, Buyer, Shopper, 13 Admin Routes)"]
    PAGES --> HOOKS["useApiResource + src/lib/* Adapters & Validators"]
    PAGES --> STORE["Zustand Store (useStore.js + authUserActions.js)"]
    HOOKS --> API["src/api/* (26 REST Modules + axiosClient)"]
    STORE --> API
    API <-->|"HTTPS /api/* + Bearer JWT"| BE["DooSii-Backend (.NET 10)"]
    RT <-->|"WSS /hubs/chat & /hubs/notifications"| BE
```

## 2. Cấu trúc Thư mục `DooSii-Frontend`

```text
DooSii-Frontend/
├── index.html
├── package.json                    # React 19, Vite 8, Axios, SignalR 10, Leaflet, QRCode, Zustand
├── vite.config.js                  # Env validation + dev proxy (/api, /hubs WS, /photon/api)
├── tailwind.config.js              # Theme doosii-primary (#6366f1), doosii-secondary (#ec4899)
├── vercel.json                     # SPA rewrite /(.*) -> /index.html + Security Headers cho Vercel Production
├── .env.example                    # Template VITE_API_BASE_URL, VITE_SIGNALR_BASE_URL, OSRM, Geocoding
├── src/
│   ├── App.jsx                     # Router toàn cục (55 Route entries + catch-all fallback, bọc ErrorBoundary)
│   ├── api/                        # 30 files: axiosClient, tokenStorage, sessionRefresh, realtimeClient + 26 REST modules
│   ├── store/                      # useStore.js, authUserActions.js
│   ├── components/                 # 72 components (ErrorBoundary, layout/, admin/, OrderPayment, ShopSpotPosts, ...)
│   ├── pages/                      # 46 .jsx pages + 3 .css
│   ├── lib/                        # 46 logic/adapter/realtime/safeUrl modules + 46 unit test files (.test.js)
│   └── data/                       # hoChiMinhLocations.js, productOptions.js
├── scripts/                        # 28 scripts .mjs/.ps1 (render checks, PayOS tunnel/webhook relay)
└── docs/                           # Context Hub (00-05) + 90+ tài liệu milestone & kết quả nghiệm thu
```

## 3. Key Entry Points & Lệnh Vận hành

### Cài đặt, Chạy Dev, Kiểm thử & Build Production
```powershell
npm install
npm run dev          # Chạy Vite dev server (proxy /api và /hubs sang BACKEND_PROXY_TARGET)
npm run lint         # Chạy oxlint (0 warning / 0 error)
npm test             # Chạy toàn bộ 46 unit test files (202/202 tests)
npm run build        # Chạy assertProductionPublicEnv + vite build -> dist/
```

### Biến Môi trường Production (Vercel — tách origin với Backend)
```text
VITE_API_BASE_URL=https://<api-domain>/api
VITE_SIGNALR_BASE_URL=https://<api-domain>/hubs
VITE_GEOCODING_URL=https://nominatim.openstreetmap.org/search
VITE_OSRM_URL=https://router.project-osrm.org
```
*(Khi host cùng origin qua Nginx reverse proxy, dùng `VITE_API_BASE_URL=/api` và `VITE_SIGNALR_BASE_URL=/hubs`).*

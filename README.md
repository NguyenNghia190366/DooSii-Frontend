# DooSii-Frontend

Đã nối [khôi phục mật khẩu](docs/password-recovery.md): `/forgot-password`, OTP, đặt lại mật khẩu qua Axios. Gửi mail thật cần cấu hình SMTP cho BE; môi trường Development chưa cấu hình sẽ ghi OTP ra console.

## SignalR — nền kết nối (5.1)

Đã có vòng đời hai hub chat/thông báo, shared refresh token với Axios, reconnect/rejoin, chặn callback phiên cũ và proxy WebSocket. Cấu hình và kiểm thử: [5.1](docs/realtime-step5-1.md).

Chuông đã nối realtime ở [5.2](docs/realtime-step5-2.md): thông báo mới và trạng thái đã đọc kích hoạt tải Axios, đồng bộ các tab, tải bù khi reconnect/focus và polling dự phòng khi kết nối lỗi. Chat/inbox đã nối ở [5.3](docs/realtime-step5-3.md), gồm read receipts, tải bù nhiều trang và retry gửi qua Axios.

## Đăng sản phẩm của shop (API)

Trang shop có [tab SPOT cộng đồng (5.4)](docs/shop-spot-step5-4.md), tải bài gắn đúng shop qua Axios, phân trang, mở chi tiết cộng đồng và đăng SPOT với shop điền sẵn từ API.

Shopper vào **Đăng Sản Phẩm Mới** hoặc form nhiều món. FE dùng Axios và upload API; mỗi sản phẩm là một món độc lập. Có tên, giá, danh mục, size, phần trăm tình trạng, mô tả, số đo, khuyết điểm và style-tag. Mỗi bộ ảnh sản phẩm/khuyết điểm tối đa 5 ảnh JPG/PNG/WebP, mỗi ảnh tối đa 5 MB; không còn tồn kho/video hoặc đăng sản phẩm local.

Dashboard, trang shop, chi tiết và đơn hàng tải dữ liệu từ BE. Bài nhiều món dùng ProductGroup API; xem [4.3.3](docs/product-groups-step4-3-3.md). Dọn prototype và lịch sử thiết bị: [4.4](docs/local-flows-step4-4.md).

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.

## GPS trên bản đồ

Trang `/map` dùng định vị của trình duyệt để hiển thị vị trí hiện tại trên Leaflet. Hãy cấp quyền vị trí khi trình duyệt hỏi; nút **Vị trí của tôi** sẽ đưa bản đồ về vị trí đang nhận được. Định vị chỉ hoạt động trên HTTPS hoặc `localhost`. Khi mở trang từ điện thoại qua địa chỉ IP nội bộ, hãy dùng HTTPS.

Nút **Xem đường đi** gọi OSRM để lấy đường đi theo mạng đường ô tô, quãng đường và thời gian ước tính. Khi chạy `npm run dev`, ứng dụng dùng máy chủ demo OSRM (chỉ phù hợp thử nghiệm, tối đa 1 yêu cầu/giây và không dành cho mục đích thương mại). Khi build để triển khai, cấu hình URL gốc của một dịch vụ OSRM riêng hoặc nhà cung cấp được phép sử dụng trong `.env.local`:

```dotenv
VITE_OSRM_URL=https://your-osrm-server.example
```

Khởi động lại Vite sau khi thay đổi biến môi trường. Máy chủ OSRM cần cho phép CORS từ website. Nếu dịch vụ định tuyến lỗi, trang sẽ báo lỗi thay vì hiển thị khoảng cách đường chim bay như thể đó là đường đi.

## Đăng ký mở shop và đổi vị trí (API)

Hồ sơ mở shop, danh sách/chi tiết, thông báo và bản đồ dùng API. Chủ shop sửa tên, mô tả, số điện thoại, giờ mở cửa riêng; địa chỉ/tọa độ phải gửi yêu cầu đổi vị trí. Admin xem vị trí cũ/mới, duyệt hoặc từ chối kèm lý do. BE lưu lịch sử duyệt, thông báo cho chủ shop và áp dụng vị trí mới đồng bộ khi duyệt. Trong lúc PENDING, FE tiếp tục dùng vị trí hiện tại.

Shop không có sản phẩm sẽ hiển thị trạng thái trống. Giữ hàng/đặt cọc local đã dừng; mua món đi qua checkout escrow API.

Khi chạy bằng Vite ở máy phát triển, trang admin dùng Photon công cộng để tìm vị trí sau khi admin nhấn **Tìm tọa độ từ địa chỉ**. Địa chỉ được gửi tới Photon qua proxy của Vite. Admin chọn một kết quả, kiểm tra ghim trên Leaflet và xác nhận vị trí trước khi duyệt; Photon có thể không xác định được số nhà chính xác.

Khi triển khai production, cấu hình endpoint geocode tương thích API tìm kiếm Nominatim do dự án quản lý trong `.env.local`:

```dotenv
VITE_GEOCODING_URL=https://your-geocoding-server.example/search
```

Endpoint production cần hỗ trợ CORS. Khi chưa cấu hình hoặc tìm địa chỉ không thành công, admin có thể nhập tọa độ hoặc nhấp lên bản đồ và kéo ghim để chọn vị trí trước khi duyệt. Kết quả tìm địa chỉ chỉ là gợi ý; cần kiểm tra điểm ghim trên bản đồ.

## Đánh giá shop sau nhận hàng (API)

Người mua có đơn hoàn tất đủ điều kiện vào chi tiết đơn hoặc tab đánh giá shop. BE cho một đánh giá mỗi user/shop, sửa/xóa được. Điểm và số đánh giá, phân trang và sắp xếp đều lấy từ StoreReview API. Trang món và bài nhiều món dẫn đến **Xem đánh giá shop**.

Đã bỏ đánh giá từng sản phẩm, vote và phản hồi shop local. Lịch sử cũ không nhập lên BE hoặc cộng vào rating. Trong **Hồ sơ cá nhân → Dữ liệu cũ trên thiết bị** có tải JSON lịch sử và dọn tệp không còn tham chiếu; giữ phiên đăng nhập và ảnh còn dùng. Chi tiết: [4.4](docs/local-flows-step4-4.md).

## Cộng đồng DooSii (API)

- Mở `/community`: feed PASS/SPOT từ BE bằng Axios, lọc mới nhất/phong cách/gần bạn và phân trang.
- `/community/new?type=pass` và `/community/new?type=spot`: đăng bài thật bằng FormData, 1–5 ảnh JPG/PNG/WebP, mỗi ảnh tối đa 5 MB; xem trước và chọn ảnh bìa. SPOT chọn shop công khai hoặc nhập tọa độ.
- Chi tiết dùng `/community/posts/pass/:id` hoặc `/community/posts/spot/:id`; không đoán loại bài từ ID.
- Thích/bỏ thích, bình luận/trả lời một cấp, xóa bình luận theo quyền và gửi báo cáo đều lưu trên BE. Khách xem được nội dung và số lượng tương tác.
- Admin xử lý báo cáo tại `/admin/community-reports`, có xem nội dung/ảnh rồi xác nhận bỏ qua hoặc ẩn bài.
- Cần migration `20261015092251_AddTypedCommunityInteractions` trên BE. Tương tác cũ chỉ có ID chưa xác định chắc chắn loại bài được giữ LEGACY và không gán nhầm vào PASS/SPOT.
- Chi tiết luồng đọc: [B8.1](docs/B8.1-community-read-integration.md); đăng bài/tương tác/kiểm duyệt và cách kiểm thử: [B8.2–B8.4](docs/B8.2-community-write-interactions.md).

## Đăng sản phẩm Pass đồ

`/pass` chuyển về form PASS cộng đồng thật. Luồng này kiểm tra quyền ở BE; hồ sơ xác minh local của prototype không cấp quyền cho API. PASS chưa nối Product/checkout/chat; lựa chọn bảo chứng chỉ được lưu trên bài.

## Trang quản lý sản phẩm cho chủ shop

Dashboard và trang chi tiết món dẫn tới `/shop-management/products/:id`. Đọc và sửa dùng Product API, kiểm quyền sở hữu trên BE, version chống ghi đè và URL ảnh remote. Chủ shop có thể ẩn/hiện món theo quy tắc API; món LOCKED/SOLD không được sửa như món AVAILABLE.

URL sản phẩm/bài gộp local cũ hiển thị thông báo, không fallback sang giao dịch hoặc đánh giá local. Nếu muốn đăng lại món cũ, chủ shop kiểm tra thông tin và dùng form API hiện tại.

## Khiếu nại đơn hàng (API)

Chi tiết đơn có form khiếu nại và bằng chứng; admin xem và xử lý tại /admin/disputes. Quy tắc, API và trạng thái kiểm thử: [B9 — Khiếu nại](docs/B9-order-disputes.md). Kết quả phân xử hiện cập nhật dữ liệu BE, chưa thực hiện chuyển tiền ngân hàng thật.

## Ví người bán (API)

Shopper mở **Dashboard → Ví DooSii** để xem số dư, giao dịch và lịch sử rút tiền từ BE. Chi tiết và giới hạn: [B10.1](docs/B10.1-wallet-read.md).

## Yêu cầu rút tiền (B10.2)

Shopper gửi yêu cầu tại `/wallet`; admin xem và xử lý tại `/admin/withdrawals`. Có mã chống gửi trùng, kiểm tra lại số dư và giữ tiền còn hạn khiếu nại. Duyệt hiện ghi nhận nội bộ, chưa chuyển khoản ngân hàng. Xem [B10.2](docs/B10.2-wallet-withdrawals.md).

## Sự kiện khui kiện (B11)

Shopper vào **Quản lý shop → Sự kiện khui kiện** để đăng/xem lịch sử; khách vào **Khui kiện** trên navbar hoặc tab sự kiện của shop. Phí 50.000 VND bằng ví, tối đa 2 lượt/ngày UTC, có xác nhận và chống trừ phí trùng. Chi tiết API/giới hạn/kiểm thử: [B11](docs/B11-shop-events.md).

## Thống kê admin (B12)

Dashboard Admin và `/admin/analytics` lấy thống kê thật bằng Axios: GMV hàng hóa, tổng giá trị đơn, phí ký quỹ, tiền đang giữ/chờ rút, đơn/khiếu nại/KYC và phân bố trạng thái đơn. Xem định nghĩa và kiểm thử tại [B12](docs/B12-admin-analytics.md).

## Backend bài gộp (4.3.2)

BE đã có API tạo/sửa/xem bài nhiều món, transaction, version và chống gửi trùng; từng món vẫn là Product độc lập để mua escrow. Xem [API và kiểm thử 4.3.2](docs/product-groups-step4-3-2.md).

FE đã nối bằng Axios ở [4.3.3](docs/product-groups-step4-3-3.md): Dashboard có danh sách bài riêng, form đăng/sửa nhiều món, tab bài nhiều món ở trang shop và liên kết giữa bài/món. Yêu cầu đang gửi được giữ nguyên để retry sau mất kết nối; không tạo bài mới vào state local.

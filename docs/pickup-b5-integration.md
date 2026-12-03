> [!NOTE]
> **Historical Milestone (Pickup B5):** Luồng Pickup hiện đã bao gồm đặt cọc PayOS 20% (pickupDepositApi.js). Xem [pickup-b6.md](./pickup-b6.md) và [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# B5 — Giao diện giữ đồ rồi nhận tại shop

Triển khai ngày 28/10/2026, theo hợp đồng `BE/documents/pickup-reservation-contract.md`.

## Phạm vi

- Sản phẩm API đang công khai, còn khả dụng có lối vào giữ đồ. Khách chưa đăng nhập được đưa về đúng biểu mẫu sau đăng nhập; chủ shop không giữ món của mình.
- `/holds/new/:productId`: nhập liên hệ, ghi chú và giờ hẹn Việt Nam; xem lại trước khi gửi. Giá, phiên bản sản phẩm và đồng hồ lấy từ server. Gửi lại khi mất mạng giữ cùng clientRequestId và nội dung.
- `/holds`: danh sách cá nhân; Shopper có thêm danh sách của shop, lọc trạng thái, phân trang. `/holds?reservationId=...` tương thích thông báo; `/holds/:id` mở trực tiếp chi tiết.
- Chi tiết hiển thị snapshot sản phẩm, giá, địa chỉ nhận, thời hạn và lý do kết thúc. Không đưa lượt giữ cũ từ localStorage vào luồng API.
- Khách hủy hoặc chủ động mở mã nhận riêng. Mã không nằm trong DTO thường, không lưu vào storage; ẩn khi chuyển cửa sổ, rời trang hoặc sau 60 giây.
- Shop chấp nhận, từ chối, hủy, xác nhận giao đúng món và nhận đủ tiền tại quầy bằng mã sáu chữ số. Mỗi thao tác có bước xem lại và dùng version hiện tại.
- Sai mã cập nhật version từ lỗi server. HTTP 429 khóa nhập mã và đếm thời gian thử lại. Khi tải lại trang, thời gian khóa được lấy lại ở lần thử tiếp theo; server luôn thực thi khóa.
- Xung đột/thu hồi quyền buộc tải phiên bản mới trước khi ghi tiếp. Request cũ không cập nhật màn hình sau khi đổi phiên đăng nhập.
- Đổi địa điểm nhận hiện cảnh báo và chặn chỉ đường/mã/xác nhận theo hợp đồng hiện tại. Không thu cọc, không tạo thanh toán online.

## Kiểm chứng

- `npm test`: 140 kiểm tra qua, gồm adapter, quyền, mốc thời gian, payload và API pickup.
- Chạy lại fixture backend sau thay đổi harness: 198 kiểm tra HTTP/SQL/hành vi qua; DB tạm được tự xóa.
- `npm run lint`, `npm run build`.
- `node scripts/local-commerce-render-check.mjs` và `node scripts/pickup-render-check.mjs`: kiểm tra SSR, quyền hiển thị, trạng thái kết thúc, địa điểm và mã riêng.
- `scripts/pickup-api-smoke.mjs` gọi Axios FE thật tới fixture: tạo/retry/chấp nhận/đọc mã riêng/sai mã/khóa 429 và version.
- Kiểm tra trình duyệt trên DB tạm: đăng nhập quay lại biểu mẫu, tạo, shop chấp nhận, khách mở/ẩn mã, shop sai mã rồi đúng mã hoàn tất, khóa 429 vô hiệu hóa nhập, hủy có lý do. Màn hình 390px không tràn ngang. Thông báo realtime tăng sau thay đổi trạng thái, bấm thông báo mở đúng chi tiết lượt giữ.
- Ảnh minh họa: `.codex-tmp/pickup-b5-mobile.jpg`, chỉ chứa dữ liệu giả lập.

## Fixture và giới hạn bàn giao

`BE/tests/Doosii.PickupChecks` có chế độ `--ui`, mở cổng loopback 5258 với DB SQL Server dùng một lần. Tài khoản giả lập `pickup0`/`pickup1` (CasualUser), `pickup20`/`pickup21` (Shopper), `pickup22` (Admin), `pickup23` (Banned), hậu tố `@example.invalid`, mật khẩu chỉ trong fixture `pickup-ui-test`. Không có các endpoint đăng nhập giả lập này trong API production.

Đặt `BACKEND_PROXY_TARGET=http://127.0.0.1:5258` khi chạy Vite để QA. Tạo `BE/.build-part7/pickup-ui.stop` để host dừng và tự xóa DB tạm. Script smoke dành riêng fixture, không chạy trên dữ liệu thật.

Chưa áp dụng migration vào DB ứng dụng, chưa cấu hình pepper/key ring production và chưa push. B6 đã kiểm tra restart/key persistence, hết hạn/đổi địa điểm và xung đột qua giao diện trên host tích hợp riêng; xem `pickup-b6-verification.md`. Smoke trên máy triển khai thật vẫn cần trước phát hành.

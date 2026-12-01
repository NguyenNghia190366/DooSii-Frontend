# B2 — Webhook HTTPS/tunnel (05/11/2026)

Đã đăng ký và nhận xác nhận thành công từ API chính thức PayOS `confirm-webhook`.

Webhook hiện tại:

```text
https://allowing-horse-claimed-boats.trycloudflare.com/api/Payments/webhook
```

Luồng: PayOS → Cloudflare Quick Tunnel → relay `127.0.0.1:5191` → BE `https://localhost:7117/api/Payments/webhook`.

## Phạm vi được mở

- Chỉ POST chính xác `/api/Payments/webhook` với JSON, tối đa 256 KiB, timeout 15 giây và tối đa 16 request đang xử lý.
- `/swagger`, `/api/Orders`, các đường khác trả 404; GET webhook trả 405; webhook không chữ ký bị BE từ chối 400.
- Không chuyển tiếp Cookie, Authorization hoặc các header khách cung cấp. Không ghi nội dung webhook/API key ra log. BE vẫn kiểm chữ ký trên dữ liệu gốc, relay không tự đánh dấu đã thanh toán.
- Relay chỉ bind loopback và chỉ chấp nhận upstream loopback. Chấp nhận chứng chỉ dev riêng ở hop HTTPS loopback, không tắt TLS validation cho request ra PayOS/Cloudflare.
- Đã kiểm tra các hạn chế trên qua URL công khai, và PayOS xác nhận webhook thành công. Không tạo đơn/link thanh toán, không có chuyển khoản thật trong bước này.

## Bật lại

Giữ BE chạy ở HTTPS 7117. Tại thư mục FE:

```powershell
pwsh -NoProfile -File scripts/start-payos-tunnel.ps1 -Register
```

Nếu máy chưa có executable trong `.codex-tmp/payos-tunnel`, thêm `-DownloadCloudflared`; script tải bản Windows amd64 chính thức của Cloudflare vào thư mục tạm, không cài service hệ thống.

`-Register` thay webhook của kênh PayOS đang cấu hình bằng URL tunnel vừa tạo. Script đọc ClientId/ApiKey từ biến môi trường PayOS__... hoặc appsettings BE, chỉ gửi chúng tới `https://api-merchant.payos.vn/confirm-webhook`, không in giá trị. Kiểm tra đúng kênh trước khi chạy nếu dùng nhiều môi trường.

Script tái sử dụng process do dự án quản lý nếu PID, executable và command line đều khớp. Không tự dừng/chỉnh process BE hoặc Vite.

## Tắt

```powershell
pwsh -NoProfile -File scripts/stop-payos-tunnel.ps1
```

Lệnh chỉ dừng hai helper đã kiểm tra đúng PID/path/command line, không dừng BE/FE. Sau khi tắt, URL PayOS đã lưu không còn hoạt động. Khi bật tunnel mới, cần chạy với `-Register` để cập nhật URL.

## Trạng thái và giới hạn

- Tiến trình relay/tunnel chạy nền cửa sổ ẩn. PID, log và bản xác nhận đăng ký nằm trong `.codex-tmp/payos-tunnel/`, được Git ignore; không chứa API key.
- Tunnel là tạm thời; mất hiệu lực khi process dừng/máy ngủ, URL đổi sau khi tạo tunnel mới. Dùng named tunnel/domain ổn định cho môi trường vận hành thật.
- FE và ReturnUrl/CancelUrl vẫn giữ localhost. Chưa thay DB ứng dụng, chưa áp dụng migration hoặc restart BE trong B2.
- Chưa thực hiện giao dịch tiền thật. Bước tiếp theo là chọn món/tài khoản thử và thống nhất số tiền trước khi thanh toán.

Kiểm thử relay: `node --test scripts/payos-webhook-relay.test.mjs`.

Nguồn: [Cloudflare Quick Tunnels](https://developers.cloudflare.com/tunnel/get-started/quick-tunnels/), [PayOS API xác nhận webhook](https://payos.vn/docs/api/).

# Khôi phục mật khẩu

## Luồng FE

- Nút **Quên mật khẩu?** trên trang đăng nhập mở `/forgot-password`.
- Ba bước: nhập email → xác minh OTP → mật khẩu mới/xác nhận → thông báo thành công và về đăng nhập.
- Axios gọi `POST /api/Auth/forgot-password`, `/verify-otp`, `/reset-password` với `publicRequest: true`. Các request này không gửi JWT, không chạy refresh token hoặc xóa phiên khi trả 401.
- OTP giữ dưới dạng chuỗi 6 số, có thể bắt đầu bằng 0. Mật khẩu không bị trim; kiểm tra tối thiểu 8 ký tự, tối đa 72 byte UTF-8 và xác nhận giống nhau.
- Gửi lại mã sau 60 giây; gửi lại thành công quay về bước OTP và xóa OTP/mật khẩu đang nhập. Có nút đổi email và nhập lại OTP khi reset bị từ chối.
- Khóa thao tác khi chờ, chặn submit lặp, hủy request khi rời trang. OTP/mật khẩu chỉ nằm trong React state; không lưu URL, localStorage hoặc store. Thành công xóa dữ liệu nhạy cảm.
- Thông báo gửi mã không tiết lộ tài khoản có tồn tại hay không. Có thông báo chờ khi 429; lỗi 5xx không hiển thị nội dung nội bộ server.

## Backend

- Sinh OTP bằng `RandomNumberGenerator`; hết hạn sau 5 phút. Verify chỉ kiểm tra, reset luôn kiểm tra lại OTP.
- Forgot chuẩn hóa email, khóa dòng user trong transaction để tuần tự hóa resend. Server giữ cooldown 60 giây kể cả gọi API trực tiếp. Gửi lại sau cooldown vô hiệu mã trước đó; lỗi gửi mail rollback dữ liệu OTP.
- Reset dùng conditional UPDATE để nhận quyền sử dụng OTP, rồi cập nhật password và thu hồi refresh token trong cùng transaction. Hai reset cùng mã chỉ một yêu cầu thành công.
- Verify giới hạn mục đích ForgotPassword; DTO xác nhận OTP chỉ gồm 6 chữ số. Reset kiểm tra giới hạn byte và confirm ở service.
- Ba endpoint dùng chung rate limit theo IP: 10 request/phút, không xếp hàng. Giới hạn hiện tại trong bộ nhớ mỗi process; khi triển khai nhiều instance cần rate limit dùng chung ở gateway/store và cấu hình proxy/IP phù hợp. Reverse proxy phải bảo vệ header IP khỏi giả mạo.
- Thu hồi refresh token chặn làm mới phiên cũ. JWT đã phát vẫn có hiệu lực tới hết hạn theo cơ chế hiện tại; chưa có danh sách thu hồi access token tức thì.
- Không đổi schema hoặc tạo migration.

## Gửi email thật

EmailService trước đây chỉ in OTP ra console. Hiện hỗ trợ SMTP qua cấu hình .NET; đặt các biến sau trên **process backend**, không đặt trong `VITE_*` hoặc commit mật khẩu:

```text
EmailSettings__DeliveryMode=Smtp
EmailSettings__Host=<máy chủ SMTP>
EmailSettings__Port=587
EmailSettings__EnableSsl=true
EmailSettings__FromAddress=<địa chỉ gửi đã được nhà cung cấp cho phép>
EmailSettings__FromName=DooSii
EmailSettings__Username=<tài khoản SMTP>
EmailSettings__Password=<mật khẩu SMTP hoặc app password>
```

SMTP hỗ trợ STARTTLS qua SmtpClient; dùng host/port do nhà cung cấp hướng dẫn. Restart BE sau khi đặt biến. Không có bước gửi email ra ngoài trong kiểm thử.

Ở Development, nếu chưa có Host và DeliveryMode, dịch vụ giữ chế độ mô phỏng: **OTP nằm trong console BE, email chưa được gửi thật**. Có thể chọn `DeliveryMode=Development` rõ ràng khi phát triển; chế độ này bị từ chối ở Production. Production không ghi OTP ra log và cần SMTP hợp lệ. Cấu hình SMTP thật chưa được cung cấp trong phiên này.

## Kiểm thử

- 116 test FE qua, có 4 test mới cho payload/OTP/password, 3 Axios endpoint public/cancel, 401 không refresh và che lỗi nội bộ.
- Lint và build FE qua; cảnh báo bundle lớn còn tồn tại.
- Build BE Recovery: 0 warning/error.
- `dotnet run --project scripts/password-recovery-smoke/RecoverySmoke.csproj -c Recovery`: 12 kiểm tra qua API/SQL/service và SMTP sink cục bộ. Bao gồm gửi ẩn thông tin tài khoản, cooldown, OTP format/verify, reset đồng thời, password cũ/mới, refresh token bị thu hồi, hết hạn, resend, mail failure rollback, rate limit và SMTP transport.
- Fixture đã xóa user/EmailOtps/RefreshTokens; không gửi thư ra ngoài. Chạy test tạo rate-limit window trên IP local, có thể cần chờ tối đa 1 phút trước thử tay.
- `node scripts/password-recovery-render-check.mjs` kiểm tra render link login/form email. Chưa kiểm thử tương tác đầy đủ bằng trình duyệt trong lượt này.

Chạy BE bản Recovery và Vite trước khi chạy smoke. SMTP thật và hộp thư nhận cần được kiểm tra sau khi cấu hình.

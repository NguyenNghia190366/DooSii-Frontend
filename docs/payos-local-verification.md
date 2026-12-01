# PayOS local — kiểm chứng 05/11/2026

## Môi trường đã xác nhận

- FE: `http://localhost:5173`, route `/payment/success` trả 200.
- BE: `https://localhost:7117`, payment status chưa đăng nhập trả 401, webhook rỗng không chữ ký trả 400.
- HTTP `http://localhost:5241` chuyển hướng 307 sang HTTPS 7117. Không dùng HTTP 5241 làm đích webhook công khai nếu proxy chưa xử lý HTTPS.
- Kiểm tra tĩnh cho thấy ClientId/ApiKey/ChecksumKey đã có; ReturnUrl/CancelUrl trùng route local. Không in hoặc thay khóa, không gọi API PayOS bên ngoài.
- Lỗi HTTPS trong sandbox là `No credentials are available in the security package`; chạy kiểm tra bằng quyền Windows bình thường thành công, không thay cấu hình chứng chỉ.

Chạy preflight trong PowerShell 7:

```powershell
pwsh -NoProfile -File scripts/payos-preflight.ps1 -Mode Local -FrontendUrl http://localhost:5173 -BackendUrl https://localhost:7117 -Probe
```

Script chỉ đọc cấu hình và kiểm tra kết nối; request webhook rỗng không xác nhận giao dịch. Không đăng ký/thay webhook trên tài khoản PayOS. Nó kiểm tra appsettings và biến môi trường của terminal; không xác nhận user-secrets hoặc cấu hình hiệu lực của process BE đang chạy.

## Bổ sung đối soát

- Admin chọn Cần đối soát / Đã ghi nhận hoàn tiền.
- Đóng hồ sơ yêu cầu mã chuyển khoản hoàn và giải trình, có bước xác nhận trước khi lưu.
- Chỉ xác nhận sau khi đã hoàn và đối chiếu số tiền thực tế. Chức năng ghi nhận quyết định của admin, không gửi lệnh hoàn tiền và không tự chứng minh giao dịch ngân hàng thành công.
- Lưu audit gồm admin, thời gian, mã chuyển khoản và giải trình. Không cho sửa kết quả, retry cùng nội dung trả kết quả cũ, thay nội dung trả 409.
- Không cho buyer/seller tự đóng hồ sơ của đơn; kiểm role Admin trực tiếp trong DB, giữ khóa tới commit. Đóng hồ sơ không mở lại đơn đã hủy hoặc tạo ký quỹ/số dư seller.
- Migration mới: `20261104164929_AddPaymentReviewResolutions`, thêm bảng `order.PaymentReviewResolutions` và unique index theo PaymentLogId. Chỉ đã áp dụng trên DB thử tự xóa, chưa áp dụng lên DB ứng dụng trong đợt này.
- BE hiện chạy trước bản build mới cần được khởi động lại khi sẵn sàng. Program hiện tự chạy migration khi khởi động; kiểm tra đúng DB mục tiêu và sao lưu trước cập nhật. FE/BE phải dùng cùng phiên bản, nếu không endpoint đóng hồ sơ mới chưa tồn tại.

## Kiểm thử

- 69 kiểm tra tổng cộng đạt trên SQL Server thật trong DB `DoosiiOnlineTest_GUID`, tự xóa sau chạy; gồm 29 kiểm tra HTTP/JWT/controller.
- HTTP dùng controller thật, authentication thật, request/response JSON thật và SDK PayOS với HttpClient giả lập. Kiểm tra đặt đơn, QR, webhook hợp lệ/trùng/sai chữ ký, gửi hàng, nhận hàng, version cũ, chấp nhận hàng, quyền admin và lưu audit đối soát.
- FE 149 tests đạt, build/lint đạt; build còn cảnh báo bundle khoảng 1 MB.
- Chưa kiểm thử tương tác trình duyệt: Computer Use và browser runtime đều lỗi `failed to write kernel assets` sau khi reset. Kiểm tra render SSR bổ sung không thay thế kiểm thử trình duyệt.
- Chưa chuyển khoản thật, chưa thực hiện hoàn tiền/chi trả shop tự động.

Build và chạy kiểm thử BE vào thư mục riêng để không ghi đè API đang chạy:

```powershell
# Tại BE, sau restore
dotnet build tests/Doosii.OnlinePaymentChecks --no-restore -p:OutputPath=D:/Summer26/EXE101/CheckPoint3MVP/BE/.build-part7/online-http/
dotnet .build-part7/online-http/Doosii.OnlinePaymentChecks.dll
```

## Bước cần cho PayOS thật

Localhost không được PayOS truy cập từ bên ngoài. Cần URL HTTPS công khai hoặc tunnel trỏ về endpoint `/api/Payments/webhook`, sau đó đăng ký và xác minh webhook trên PayOS. Chỉ mở đúng đường webhook, tránh công khai Swagger và các route quản trị qua tunnel nếu không cần.

Tài liệu chính thức: [xác nhận webhook](https://payos.vn/docs/api/) và [kiểm chữ ký](https://payos.vn/docs/tich-hop-webhook/kiem-tra-du-lieu-voi-signature/).

Chưa có tunnel CLI trong môi trường được kiểm tra. Chưa tự cài/chạy tunnel hoặc thay cấu hình tài khoản PayOS. Giao dịch tiền thật giá trị nhỏ sẽ thực hiện sau khi thống nhất số tiền và xác nhận URL webhook công khai.

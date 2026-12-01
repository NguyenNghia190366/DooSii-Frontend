# B6 — Kiểm thử tích hợp giữ đồ tại shop

Ngày kiểm tra: 28/10/2026. Kết quả: các ca tích hợp cục bộ đạt trên SQL Server thật, HTTP/JWT thật, FE Axios thật, worker và SignalR thật. Dữ liệu, tài khoản và key hoàn toàn thuộc fixture dùng một lần.

## Các ca đã kiểm chứng

| Ca | Kết quả |
|---|---|
| Khởi động lại tiến trình API | Dừng hẳn tiến trình, mở tiến trình mới với cùng DB/key ring/pepper. Mã đã phát trước restart đọc được và hoàn tất nhận hàng; sản phẩm SOLD, hai pointer giữ/order đều null. |
| Cấu hình Production | Host fixture chạy Production, dùng chung `AddPickupDataProtection` với Program ứng dụng. Thiếu persistent path hoặc path tương đối bị từ chối; key XML được DPAPI mã hóa trên Windows. Pepper/JWT thử nằm trong manifest được Data Protection bảo vệ. |
| Phân quyền | Người ngoài 404; Admin/Banned 403; seller không xem mã riêng của khách; Shopper được giữ món của shop khác. |
| Đổi địa điểm | Service relocation thật tạo và admin duyệt địa điểm mới. Snapshot địa chỉ cũ còn nguyên; DTO báo thay đổi; backend từ chối complete bằng STORE_LOCATION_CHANGED. Giao diện sau tải lại ẩn mã/chỉ đường và cho khách hủy có lý do. |
| Hết hạn PENDING | Tăng đồng hồ fixture, đợi worker thực tế xử lý trước khi gọi GET: EXPIRED / RESPONSE_TIMEOUT. Không nhận duyệt muộn. |
| Hết hạn ACCEPTED | Worker chuyển EXPIRED / PICKUP_TIMEOUT, giải phóng đúng khóa sản phẩm; mã riêng không còn dùng được. Giao diện hiển thị hết hạn, không còn thao tác nhận/hủy/mở mã. |
| Hai phiên thao tác | Shop đang mở bước xem lại duyệt; phiên khách khác hủy. Shop gửi duyệt bị 409, giao diện chặn ghi tiếp và yêu cầu tải mới. |
| Danh sách shop | Lọc EXPIRED trả đúng hai lượt hết hạn của shop, đúng trạng thái và thời gian. |
| Mã riêng trên trình duyệt | Chỉ mở khi khách bấm; tự ẩn sau thời gian chờ; đăng nhập và đọc chi tiết tiếp tục được sau restart. |
| Kiểm tra cuối SQL/worker | Mọi ca thử kết thúc, không pointer khóa bị treo, Orders/EscrowTransactions vẫn 0. Outbox được worker gửi hết, Notifications còn bền vững. |

Đợt chạy có **28 assert smoke qua FE Axios/fixture**, cùng kiểm tra trình duyệt nêu trên. Các kiểm tra cấu hình/key ring nằm trong fixture startup, không tính vào 28 assert này.

## Thay đổi từ kết quả kiểm thử

- Tách cấu hình key ring đang có thành `BE/Doosii.API/Configuration/PickupDataProtection.cs` để Program và host smoke thực thi cùng cấu hình. Kiểm tra đường dẫn/cấu hình diễn ra trước khi tạo thư mục key.
- Sửa hướng dẫn địa điểm ở lượt đã đóng: hiển thị địa chỉ lịch sử; không còn yêu cầu khách hủy một lượt đã hết hạn/hoàn tất. Lượt ACCEPTED vẫn hướng dẫn hủy/tạo lại khi shop di chuyển.
- Mở rộng fixture với chế độ Production, resume qua tiến trình mới, clock/relocation/report điều khiển bằng file cục bộ. Không thêm endpoint điều khiển thử vào API ứng dụng.
- File kết quả fixture được thay thế nguyên khối để tránh đọc JSON đang ghi. DB thử mới tắt Query Store để tránh lỗi flush lúc teardown; không đổi Query Store của DB ứng dụng.

## Chạy lại

Tại BE, build xong rồi mới mở host; không rebuild output khi host còn chạy:

```powershell
dotnet build tests/Doosii.PickupChecks --no-restore -p:OutputPath=D:/Summer26/EXE101/CheckPoint3MVP/BE/.build-part7/pickup-http/
dotnet .build-part7/pickup-http/Doosii.PickupChecks.dll --ui --b6
```

Tại FE, terminal khác:

```powershell
$env:BACKEND_PROXY_TARGET='http://127.0.0.1:5258'
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
```

Một terminal FE khác chạy `node scripts/pickup-b6-smoke.mjs prepare`. Tài khoản giả lập xem tài liệu B5. Script in ID từng ca; có thể đăng nhập khách/shop để kiểm tra giao diện. Không chạy prepare hai lần trên cùng session.

Để thử restart, tại BE tạo tín hiệu rồi chờ host thoát, sau đó mở tiến trình mới:

```powershell
Set-Content .build-part7/pickup-ui.stop restart
# Chờ host cũ thoát trước lệnh tiếp theo.
dotnet .build-part7/pickup-http/Doosii.PickupChecks.dll --ui --b6 --resume
```

Tại FE chạy lần lượt:

```powershell
node scripts/pickup-b6-smoke.mjs verify-restart
node scripts/pickup-b6-smoke.mjs relocate
# Trên trình duyệt: tải lại lượt relocation, kiểm tra cảnh báo, khách hủy.
node scripts/pickup-b6-smoke.mjs cancel-conflict
node scripts/pickup-b6-smoke.mjs expire
node scripts/pickup-b6-smoke.mjs prepare-conflict
# Trên trình duyệt: shop mở bước xem lại duyệt lượt mới vừa in ra.
node scripts/pickup-b6-smoke.mjs cancel-conflict
# Trên trình duyệt: shop xác nhận duyệt để kiểm tra lỗi xung đột.
node scripts/pickup-b6-smoke.mjs audit
```

Đăng xuất tài khoản thử, sau đó tại BE chạy `Set-Content .build-part7/pickup-ui.stop stop`. Chờ host báo xóa DB và thoát; session/key ring thử cũng được xóa. Dừng Vite sau cùng. Nếu đã dừng bằng restart, phải resume rồi stop để dọn; không xóa session khi DB đang được giữ chờ restart.

## Hồi quy và giới hạn

- FE: 140 kiểm tra, lint, production build và pickup SSR check đạt. Build vẫn có cảnh báo bundle lớn hiện có.
- Backend: build 0 warnings/0 errors; bộ 198 kiểm tra HTTP/SQL/hành vi pickup chạy lại sau thay đổi.
- Ảnh dữ liệu giả: `.codex-tmp/pickup-b6-expired.jpg` và `.codex-tmp/pickup-b6-relocation.jpg`.
- Chưa migrate DB ứng dụng, cấu hình secret thật, push hoặc deploy. Không gọi PayOS/Cloudinary/email thật.
- Đây là host tích hợp pickup cục bộ, không boot toàn bộ Program ứng dụng/seeders và các worker ngoài pickup. Trước phát hành vẫn cần smoke trên máy triển khai với tài khoản service, DB connection, HTTPS/reverse proxy và certificate/DPAPI thật. Nhánh Linux/certificate và nhiều máy chưa được kiểm tra ở đợt này.
- Pepper và key cũ phải được giữ qua restart/restore; chuyển máy/tài khoản không tự mang theo DPAPI. Không ghi pepper vào Git. Program ứng dụng vẫn có automatic migration lúc khởi động, vì vậy phải kiểm tra đúng connection/migration trước khi chạy trên môi trường thật.

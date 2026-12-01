# 5.2 — Thông báo realtime

## Hành vi

- `NotificationsBell` dùng kết nối notifications chung từ 5.1; đăng ký `ReceiveNotification`, `ReceiveBroadcast`, `NotificationsChanged`.
- Sự kiện kích hoạt Axios tải lại số chưa đọc, và tải danh sách nếu chuông đang mở. Payload không được dùng để tăng badge hay tạo bản ghi giả, đặc biệt broadcast không có ID cá nhân.
- Gom sự kiện trong 250 ms. Nếu Axios đang tải, ghi nhận thay đổi và tải bù sau khi request hoàn tất, tránh liên tục hủy request chậm. Khi tab ẩn, hoãn tải tới lúc người dùng quay lại.
- Tải REST khi mở chuông, đổi bộ lọc, focus, trở lại tab và khi hub kết nối/kết nối lại. Danh sách vẫn giới hạn 50 thông báo gần nhất.
- Poll 30 giây khi SignalR chưa kết nối hoặc REST đang có lỗi; kết nối khỏe không poll định kỳ. Có nút tải lại thủ công.
- Mỗi subscription được dọn khi đổi phiên/unmount. Dữ liệu REST được phân theo user ID và auth epoch; nền tảng 5.1 loại sự kiện của phiên cũ.
- Giữ thao tác đọc/đọc tất cả và điều hướng an toàn qua Axios hiện có.

## Backend

`BE/Doosii.BLL/Services/NotificationService.cs`:

- Sau khi lưu đọc một thông báo hoặc cập nhật đọc tất cả, phát `NotificationsChanged` tới `user_{userId}`. Tab thực hiện thao tác và các tab còn lại đều nhận được.
- Gửi sự kiện sau DB commit; lỗi SignalR được log, không làm thao tác đã lưu trả lỗi HTTP. Đọc lặp lại vẫn gửi sự kiện để các phiên tự đồng bộ.
- Không phát broadcast nếu lưu DB thất bại; giữ cơ chế ghi log và best effort hiện có.
- Không đổi schema hoặc thêm migration.

SignalR không lưu hàng đợi sự kiện. REST khi kết nối lại/focus là cơ chế tải bù. Không có cam kết giao sự kiện đúng một lần; việc tải lại có thể lặp nhưng không tạo thông báo trùng.

## Kiểm tra

- `npm test`: 103/103, gồm 5 test mới cho gom sự kiện, request chậm, tab ẩn/focus/reconnect, polling dự phòng và cleanup.
- `npm run lint`, `npm run build`: qua; build còn cảnh báo bundle lớn.
- Backend build: qua, không warning/error.
- Kiểm tra thực tế qua Vite proxy với hai WebSocket cùng tài khoản và một tài khoản khác: 5 nhóm kiểm tra qua (REST count/list, đọc đơn và bộ lọc, quyền truy cập, đọc tất cả/cách ly sự kiện, đọc lặp lại và tải sau kết nối lại).
- Script kiểm tra thực tế tập trung `NotificationsChanged`; receive/broadcast được kiểm tra ở lớp subscription và gom sự kiện FE.
- Fixture chỉ tạo user/conversation/notification tạm thời, tự xóa khi hoàn tất; không tạo đơn hàng hay thanh toán.

Chạy backend có bản 5.2 và Vite trước, sau đó từ FE chạy fixture và client ở hai terminal:

```powershell
dotnet run --project scripts/realtime-api-smoke/RealtimeSmoke.csproj -c Step52 --no-restore
# Chờ "SignalR fixture ready", rồi ở terminal khác:
node scripts/realtime-api-smoke/notifications.mjs
```

Client báo kết thúc qua `.codex-tmp/step51/fixture.done`, fixture xóa dữ liệu và token JSON. Nếu client không thể chạy, tạo file done để fixture dọn trước khi dừng; fixture có timeout 12 phút. Không commit thư mục `.codex-tmp`.

5.3 nối chat/inbox và 5.4 SPOT trang shop là các bước tiếp theo.

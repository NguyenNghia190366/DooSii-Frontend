# 5.3 — Chat/inbox realtime

## FE

- `ApiChat` dùng kết nối chat chung từ 5.1. Inbox đăng ký `ConversationChanged` theo user, không cần mở tất cả phòng.
- Màn chat đăng ký sự kiện trước khi gọi `watchConversation`. Thoát phòng/chuyển hội thoại hủy subscription và nhả phòng; reconnect tự join lại rồi tải bù.
- `ReceiveMessage`, `ReceiveProductCard`, `ConversationChanged` kích hoạt Axios tải metadata, các trang `afterId` và 30 tin gần nhất. Gom sự kiện 250 ms, chờ request đang chạy hoàn tất trước lượt kế tiếp. Sự kiện phòng khác bị bỏ qua.
- Tin nhắn/thẻ sản phẩm vẫn gửi bằng Axios và `clientRequestId`. Response gửi và các trang REST được gộp theo message ID; retry không tạo dòng trùng.
- Cursor tải bù chỉ tiến qua trang REST đã nhận, độc lập với response của tin vừa gửi. Có thể tải nhiều trang 100 tin, kể cả khi lịch sử ban đầu rỗng. Request của phòng/phiên cũ không được áp dụng.
- `MessagesRead` có người đọc và mốc tin. Chỉ đánh dấu tin mình gửi tới mốc đó; không dùng unreadCount của người khác để sửa badge. Trạng thái đã đọc không bị response REST cũ ghi đè thành chưa đọc.
- Metadata REST trả `readStatuses` để khôi phục read receipt cho cả tin cũ đã tải khi mất sự kiện trong lúc offline.
- Chỉ đánh dấu đọc khi tab hiển thị và màn chat ở gần cuối; mốc đọc không vượt cursor REST đã xác nhận. Giữ vị trí cuộn khi tải lịch sử, có nút xem tin mới khi đang cuộn lên.
- Kết nối khỏe dùng sự kiện. Khi hub lỗi hoặc HTTP lỗi: inbox polling dự phòng 10 giây, thread 5 giây. Phòng bị từ chối join cũng giữ REST fallback. Focus/hiện tab/reconnect tải bù; nút tải lại vẫn dùng được.
- Không bổ sung hiển thị trạng thái đang nhập trong bước này.

## BE

- `ChatController` phát `ConversationChanged` tới `user_{buyerId}` và `user_{sellerId}` sau tạo/lấy hội thoại, gửi tin, gửi thẻ và đọc tin. Các tab ở inbox nhận được mà không cần join phòng. Các event phòng cũ vẫn giữ.
- Các phương thức gửi/đọc của `ChatHub` cũng phát sự kiện inbox tương ứng; FE tiếp tục ghi bằng REST.
- `ReadStatusDto` bổ sung `ReaderId`, `UpToId`. Service xác định mốc tin của phía bên kia trước khi update, chỉ đánh dấu tới mốc đó. Tin đến sau mốc vẫn chưa đọc.
- `ConversationDto.ReadStatuses` trả hai mốc đã đọc để tải lại trạng thái. Không đổi schema, không migration.
- Kiểm quyền thành viên, tài khoản bị khóa, hội thoại đóng và quyền gửi thẻ sản phẩm vẫn qua service. Các group user lấy từ DB; request không chọn người nhận tùy ý.
- Push inbox lỗi không làm REST đã commit trả lỗi. SignalR không bảo đảm lưu sự kiện; focus/reconnect/REST phục hồi dữ liệu.

## Kiểm tra

- 108 test FE qua, gồm các test mới về mốc đọc, dữ liệu đến sai thứ tự, tải bù nhiều trang/ban đầu rỗng, hủy request cũ, lỗi cursor và subscription inbox.
- Lint và build FE qua; vẫn có cảnh báo bundle lớn. Backend build Step53: 0 warning/error.
- `scripts/realtime-api-smoke/chat.mjs`: 6 nhóm kiểm tra qua trên BE/SQL và SignalR qua Vite proxy: gửi tới phòng và inbox ngoài phòng; read receipt + REST khôi phục; retry idempotent; chặn người ngoài/hội thoại đóng; mất kết nối/tải bù hơn 100 tin với response gửi đến trước; đọc từng phần và cách ly tài khoản.
- Bộ kiểm tra smoke mới tập trung tin text/read/inbox. Thẻ sản phẩm dùng subscription cùng cơ chế tải REST, giữ API và kiểm quyền hiện có. Chưa kiểm thử thao tác trực tiếp trên trình duyệt trong lượt này.
- Fixture đã xóa user, conversation, notification và token JSON khi hoàn tất; không tạo đơn hàng/thanh toán/upload.

Chạy backend bản Step53 và Vite, sau đó mở hai terminal từ FE:

```powershell
dotnet run --project scripts/realtime-api-smoke/RealtimeSmoke.csproj -c Step53 --no-restore
# Chờ SignalR fixture ready, rồi terminal khác:
node scripts/realtime-api-smoke/chat.mjs
```

Nếu client không thể chạy, tạo `.codex-tmp/step51/fixture.done` để fixture dọn trước khi dừng. Fixture tự timeout 12 phút.

Tiếp theo: 5.4 thêm bài SPOT vào trang shop.

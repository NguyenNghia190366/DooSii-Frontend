# 5.1 — Nền SignalR cho chat và thông báo

## Đã triển khai

- Thêm `@microsoft/signalr` 9.x; `RealtimeBootstrap` nằm dưới AuthBootstrap. Sau khi xác minh user, mở một kết nối chat và một kết nối notifications cho phiên đó. Guest không mở hub; cập nhật hồ sơ hoặc chuyển trang không tạo kết nối mới.
- `realtimeClient.js` tạo SDK connections, `realtimeSession.js` quản lý vòng đời, trạng thái, subscription và phòng chat; `useRealtime()` nằm trong `lib/realtimeContext.js`.
- Hai hub dùng chung `axiosClient.sessionRefresh`. Token gần hết hạn (60 giây) được refresh trước negotiate/reconnect; refresh đồng thời với Axios 401 chỉ gửi một request trong cùng runtime. HTTP 401 lúc bắt đầu hub cũng đi qua coordinator. Mạng/503 không tự xóa phiên; refresh bị 400/401/403 sẽ xóa phiên theo cơ chế auth hiện có.
- Mỗi session giữ userId và auth epoch. Login/logout/đổi token từ tab khác làm session cũ ngừng nhận callback ngay, hủy retry và đóng hai socket. Refresh token của cùng phiên không đổi epoch. Khi storage thay đổi ở tab khác, AuthBootstrap xác minh lại `/Auth/me`; request của phiên trước không được khôi phục user cũ.
- SDK tự reconnect theo các mốc 0/2/10/30 giây; khi start đầu tiên thất bại hoặc SDK đã hết lượt reconnect, manager retry 1/2/5/10/30 giây (giới hạn khoảng chờ 30 giây). Online/focus có thể kích hoạt thử lại sớm. Không log token, URL hoặc nội dung sự kiện qua SDK logger.
- `watchConversation(id)` đếm số consumer; chỉ join một lần, consumer cuối cùng rời thì leave. Sau reconnect, rejoin các phòng còn theo dõi rồi phát callback `onResync`. Join bị BE từ chối phát `RoomError`, không coi là tham gia thành công. Các tác vụ join/leave được xếp thứ tự để tránh rời phòng trước khi join xong.
- Vite proxy `/hubs` chuyển cả negotiate HTTP và WebSocket upgrade tới BE. Thêm `VITE_SIGNALR_BASE_URL=/hubs` trong `.env.example`.

## Phạm vi BE

- ChatHub và NotificationHub xác minh user thực sự tồn tại và chưa Banned khi kết nối, không chỉ dựa vào claim của JWT.
- Join/leave kiểm tra thành viên; join thất bại trả HubException để `invoke()` reject. Typing kiểm tra thành viên và trạng thái đóng hội thoại. Gửi text/thẻ sản phẩm/đọc tiếp tục kiểm quyền qua ChatService; giữ tên phương thức và payload hiện có.
- Chỉ đọc `access_token` trên đường dẫn hai hub. Bật `CloseOnAuthenticationExpiration` cho cả hai endpoint để WebSocket không tiếp tục sống vô hạn sau hạn JWT. Thay đổi role/revoke token không phải cơ chế thu hồi tức thời mọi kết nối; quyền chat được kiểm lại khi gọi phương thức, và user được kiểm lại khi kết nối.
- SignalR tự gỡ connection khỏi các group khi disconnect. Không thay DB schema, không có migration mới.

## Cách nối ở 5.2 / 5.3

```jsx
const realtime = useRealtime();
useEffect(() => {
  if (!realtime) return;
  const unsubscribe = realtime.on('notifications', 'ReceiveNotification', refreshCount);
  const resync = realtime.onResync('notifications', refreshCount);
  return () => { unsubscribe(); resync(); };
}, [realtime, refreshCount]);
```

Chat dùng `realtime.watchConversation(conversationId)` và trả hàm cleanup khi chuyển phòng/unmount. Dùng `onResync('chat', ...)` để gọi Axios tải bù theo cursor; đây là tín hiệu yêu cầu consumer đồng bộ, manager không tự biết cursor/dữ liệu trang. Luôn tải dữ liệu ban đầu bằng REST khi consumer mount, không chỉ chờ sự kiện kết nối.

Sự kiện hiện có: ReceiveMessage, ReceiveProductCard, MessagesRead, ChatError, UserTyping, ReceiveNotification, ReceiveBroadcast. Manager có sẵn tên ConversationChanged/NotificationsChanged cho các bước sau, BE chưa phát hai sự kiện đó ở 5.1.

**Ở bước này chuông và trang chat vẫn dùng Axios/polling hiện tại.** Nối dữ liệu thông báo realtime ở 5.2 và chat/inbox ở 5.3; chưa thêm UI typing, toast, badge hay SPOT. Gửi tin/đọc vẫn qua Axios và request ID hiện có, không chuyển sang hub writes.

## Cấu hình chạy

- Chạy BE profile HTTPS (7117), Vite 5173. Khởi động lại BE sau thay đổi hub và Vite sau thay đổi cấu hình proxy.
- Production reverse proxy phải chuyển `/api`, `/hubs`, WebSocket upgrade tới BE, dùng HTTPS/WSS. `/hubs` không nằm dưới `/api`.
- Nếu FE/BE khác origin, cấu hình URL hub tuyệt đối và CORS/allowed origin cụ thể ở BE/reverse proxy; cấu hình mặc định hiện dùng cùng origin. Tránh ghi query `access_token` vào access log của proxy/server.
- Có thể có một cặp kết nối mỗi tab; coordinator refresh hiện chia sẻ trong cùng runtime/tab, không phải khóa refresh toàn trình duyệt.

## Kiểm tra

- `npm test`: bộ kiểm thử hiện có cùng kiểm tra shared refresh HTTP/SignalR, outage/logout, stale callbacks, retry ban đầu, retry sau SDK reconnect, room reference count/rejoin, rời phòng khi join đang chờ và restore phiên mới khi request cũ còn chạy.
- `npm run lint`; `npm run build`.
- `dotnet build ../BE/Doosii.API/Doosii.API.csproj -c Step51 --no-restore --tl:off`: build riêng, không ghi đè DLL Debug đang dùng.
- Kiểm thử thực: mở BE và Vite; terminal 1 chạy `dotnet run --project scripts/realtime-api-smoke/RealtimeSmoke.csproj -c Step51`; ngay khi báo fixture ready, terminal 2 chạy `node scripts/realtime-api-smoke/check.mjs`. Token thử ngắn hạn yêu cầu chạy client ngay sau khi fixture được tạo. Script tạo user/hội thoại tạm, không có đơn/tiền/upload; cuối client ghi fixture.done để .NET xóa record và token JSON trong finally.
- Các kiểm tra thực gồm anonymous/expired/banned/missing-user, WebSocket qua Vite, quyền sáu phương thức hub, typing ở phòng đóng, nhận tin từ REST, query-token như trình duyệt, đóng socket khi JWT hết hạn, chủ động ngắt WebSocket rồi reconnect/rejoin và ngừng callback sau đổi tài khoản.

Tham khảo chính thức: [SignalR JavaScript client và reconnect](https://learn.microsoft.com/en-us/aspnet/core/signalr/javascript-client?view=aspnetcore-9.0), [JWT và hết hạn kết nối](https://learn.microsoft.com/en-us/aspnet/core/signalr/authn-and-authz?view=aspnetcore-9.0).

Kết quả 16/10/2026: 98/98 test FE, lint và build qua; kiểm tra render route cũ qua. BE Step51 build không có warning/error. Smoke thực tế qua 10 kiểm tra, gồm expiry và reconnect; fixture cùng JSON chứa token tạm đã được xóa. Build FE còn cảnh báo bundle lớn hơn 500 kB.

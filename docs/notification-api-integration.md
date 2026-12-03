> [!NOTE]
> **Historical Milestone:** Route /wallet và kết nối SignalR /hubs/notifications hiện đã hoàn thiện. Xem [03-DATABASE-AND-ENTITIES.md](./03-DATABASE-AND-ENTITIES.md) và [realtime-step5-2.md](./realtime-step5-2.md).

# B6 — Chuông thông báo qua Axios

MainLayout hiển thị `NotificationsBell` theo key user ID, thay dữ liệu thông báo local ở navbar. API dùng axiosClient chung, JWT/refresh và session epoch; không gửi userId từ FE để chọn người nhận.

| API | Dữ liệu / thao tác |
| --- | --- |
| GET `/api/Notifications?unreadOnly=true` | Tối đa 50 mục gần nhất của người gọi, có thể lọc chưa đọc. |
| GET `/api/Notifications/unread-count` | Số chưa đọc trong toàn bộ dữ liệu, không giới hạn 50. |
| PUT `/api/Notifications/{id}/read` | Đọc một mục của chính mình; mục đã đọc vẫn thành công, sai user/missing trả 404. |
| PUT `/api/Notifications/read-all` | Đọc toàn bộ mục chưa đọc của người gọi, kể cả ngoài danh sách 50. |

Envelope success/message/data/errors tương thích unwrap. BE list AsNoTracking, CreatedAt DESC + Id DESC, ngày UTC có Z. Read-all dùng ExecuteUpdateAsync theo user, không tải toàn bộ entity. Controller không trả exception nội bộ cho client. Không đổi schema/entity nên không cần migration mới.

## FE

- Badge lấy count từ BE. Count được fetch lúc đăng nhập, mở chuông, tab hiện lại/focus và 30 giây sau mỗi request hoàn tất khi tab đang hiển thị. Khi tab ẩn, không polling; lúc hiện lại fetch mới.
- List tải khi mở dropdown, khi đổi bộ lọc chưa đọc, focus tab khi dropdown mở, sau ghi và khi nhấn tải lại. Count polling không tự tải lại danh sách đang mở; dùng focus/mở lại/tải lại để cập nhật list mới.
- Loading/error/retry, empty state, phân biệt đã đọc/chưa đọc, ngày giờ và giới hạn 50. Dropdown đóng khi click ngoài/Escape; Escape đưa focus về chuông.
- Click mục chưa đọc gửi PUT trước; thành công mới cập nhật dữ liệu và mở target. Lỗi ghi giữ nguyên dropdown, hiển thị lỗi và không điều hướng. Mục không có target hợp lệ chỉ đọc, không đưa người dùng tới trang mặc định.
- Chỉ mở các route FE trong allowlist. `/stores/{id}` từ thông báo BE khui kiện được đổi sang `/shop/{id}`. URL ngoài ứng dụng, protocol-relative, backslash/control characters, API route và route FE chưa có (như `/wallet`) không được mở.
- Request đọc có AbortSignal, response kiểm tra epoch. Component key theo user ngăn hiện lại dữ liệu tài khoản trước. Mutation chặn double click và bỏ kết quả sau logout/đổi phiên/unmount.
- Navbar không còn dùng notifications/markNotificationRead trong Zustand; phần prototype khác giữ logic local hiện có.

## Phạm vi phát thông báo

Đây là bước REST/Axios; chưa kết nối SignalR từ FE. BE có hub `/hubs/notifications` với ReceiveNotification/ReceiveBroadcast, và AnnouncementService đã gọi broadcast khui kiện. Các service đơn hàng, payment, duyệt shop hiện chưa gọi SendNotificationAsync; để tự phát thông báo các sự kiện đó cần bổ sung ở bước sau. Không tạo thông báo giả trên FE và không có endpoint client tự gửi thông báo.

## Kiểm chứng

```powershell
npm test
npm run build
npm run lint
dotnet build ../BE/Doosii.sln --no-restore
dotnet run --project scripts/notification-api-smoke/NotificationSmoke.csproj
```

73 test FE qua (4 mới: adapter/route an toàn, endpoint/filter/cancellation và epoch cũ không được gửi mutation). 13 kiểm tra HTTP/SQL qua: auth, user isolation, cap50/count55, ordering ổn định, UTC, unreadOnly, ignored spoof userId, đọc riêng/idempotent/404, đọc tất cả ngoài cap50, đọc đồng thời và không ảnh hưởng user khác. Build BE 0 warnings/errors; FE build qua, lint còn warnings cũ ở Chat/HoldManagement/Orders và bundle warning Vite hiện có.

Smoke tạo hai user + 57 thông báo tạm, dọn trong finally. `--ui` khôi phục 3 mục chưa đọc và ghi `.codex-tmp/notification-ui.json`, đợi marker `.codex-tmp/notification-ui.done` hoặc tối đa 15 phút rồi dọn. Browser đã thử badge3→2→1→0, lọc chưa đọc, mục không có target, điều hướng sang hồ sơ và đọc tất cả.

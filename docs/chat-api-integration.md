> [!NOTE]
> **Historical Milestone:** Kết nối SignalR /hubs/chat cho FE hiện đã hoàn thiện. Xem [realtime-step5-3.md](./realtime-step5-3.md) và [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# B7 — Chat người mua và shop

`/chat` dùng ApiChat + Axios, thay route Chat prototype. Các nút Nhắn shop ở ShopDetail/ApiProductDetail mang shopId/productId đến chat; guest được đưa qua login rồi quay lại đúng context. Nút không hiện với chủ shop. OpenChat lấy owner từ API shop, kiểm tra product thuộc shop rồi POST tạo/lấy hội thoại; BE xác minh lại.

## API

| Route dưới `/api/chat` | Hành vi |
| --- | --- |
| POST `conversations` | sellerId, productId tùy chọn. Current JWT user là buyer; một cặp buyer/seller/product tái sử dụng cùng hội thoại. |
| GET `conversations?page=&pageSize=` | Inbox riêng tư, pageSize tối đa 50, LastMessageAt DESC + ID DESC, preview + unreadCount. |
| GET `conversations/{id}` | Metadata riêng tư cho deep link, kể cả hội thoại ngoài trang inbox hiện tại. |
| GET `conversations/{id}/messages` | PageSize ≤100, có latestFirst, beforeId, afterId; trả items, totalCount, page/pageSize/totalPages, hasMore. |
| POST `conversations/{id}/messages` | content 1–2000 ký tự và clientRequestId UUID. |
| POST `conversations/{id}/product-card` | productId và clientRequestId; giá/trạng thái lấy từ DB. |
| PUT `conversations/{id}/read?upToId=` | Chỉ đọc tin của người kia đến mốc đã hiển thị, không nuốt tin đến sau request. |

Mọi endpoint yêu cầu JWT và xác minh membership/role DB. Tài khoản Banned bị chặn; chỉ shop active/Shopper/KYC approved nhận hội thoại mới. Không tự chat, không gửi thẻ sản phẩm shop khác hoặc hàng không công khai. Hội thoại đã đóng vẫn đọc được; không thêm tin mới. Retry đã commit vẫn trả tin cũ khi hội thoại đóng sau đó.

## Retry và migration

Migration `20261014165336_AddChatMessageRequestId` thêm nullable GUID ClientRequestId và unique index `(ConversationId,SenderId,ClientRequestId)` có filter NOT NULL. Dữ liệu cũ giữ nguyên; REST FE luôn gửi UUID, hub cũ vẫn gọi service với tham số mặc định null.

Send serialize bằng UPDLOCK/HOLDLOCK trên conversation; tin và LastMessageAt commit cùng transaction. Cùng mã request, cùng sender/conversation/nội dung trả cùng ID; dùng lại mã cho payload khác trả 409. Gửi thẻ lỗi rồi nhấn gửi lại cũng giữ UUID. POST hội thoại serialize trên buyer row để không trùng khi ProductId null. Lỗi broadcast SignalR sau commit không biến REST thành lỗi gửi.

## FE

- Inbox fetch lúc vào và mỗi 10 giây khi tab hiển thị. Chat thread fetch metadata + 30 tin mới nhất, sau đó polling mỗi 5 giây khi visible, không chồng poll.
- afterId lấy đủ các lô 100 tin mới trước khi refresh cửa sổ latest để không bỏ sót tin khi nhiều tin đến. beforeId tải thêm tin cũ, merge theo ID, giữ vị trí cuộn khi prepend; tin mới chỉ tự cuộn khi đang gần cuối.
- Chỉ đánh dấu đọc khi tab hiện, người dùng ở cuối khung tin và request còn thuộc phiên đang mở. Mốc upToId ngăn đánh dấu tin chưa nhận vào UI.
- AbortSignal, scope component theo user/hội thoại và sessionEpoch ngăn response/send cũ cập nhật sau logout/đổi hội thoại. Có tải lại, loading/empty/error, giữ draft và nút retry.
- Thẻ mở chi tiết API, hiển thị giá/trạng thái từ BE. Hàng không còn công khai giữ ngữ cảnh lịch sử nhưng không có link mua. Thẻ trong lịch sử là dữ liệu hiện tại lúc fetch, không phải snapshot giá lúc gửi.
- Bản này gồm text và thẻ sản phẩm; chưa nối ảnh/tệp, đặt cọc, giữ đồ, quick replies hoặc SignalR FE. Các chức năng prototype đó không xuất hiện ở route chat thật.
- Login chỉ chấp nhận return URL `/chat` với query; không cho return URL ngoài ứng dụng.

## Kiểm tra

```powershell
npm test
npm run build
npm run lint
dotnet build ../BE/Doosii.sln --no-restore
dotnet run --project scripts/chat-api-smoke/ChatSmoke.csproj
```

Fixture API/SQL có auth, membership, duplicate creation, payload/UUID validation, concurrent send retry, seller replies, wrong-shop card, actual card status/price, cursor overlap/new arrival, unread watermark, closed/banned/inactive/hidden cases. Tự dọn SQL trong finally. `--ui` tạo tài khoản buyer/seller, shop, sản phẩm, history >70 tin; ghi `.codex-tmp/chat-ui.json`, chờ marker `.codex-tmp/chat-ui.done` hoặc tối đa 20 phút rồi dọn. `--cleanup` chỉ dọn fixture gián đoạn được xác thực qua email test GUID và từ chối khi phát sinh đơn hàng.

Kết quả: 77 test FE và 26 kiểm tra HTTP/SQL chat đều qua. Build FE/BE thành công (BE 0 warning/error); migration đã áp dụng và EF báo không còn model changes. Lint chỉ còn warnings prototype có sẵn. Kiểm thử browser chưa thực hiện được: cua_repl không tạo được runtime assets, thử reset vẫn lỗi thiếu đường dẫn. Cần kiểm tra thủ công UI quay lại chat sau login, cuộn khi tải lịch sử và polling hai cửa sổ; không khẳng định các bước browser đã qua.


> [!NOTE]
> **Superseded:** Endpoint /api/stores/{storeId}/spot-posts hiện trả 503; ShopSpotPosts.jsx đã chuyển sang /api/community/posts?storeId=... và /community/new?type=other&storeId=.... Xem [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# 5.4 — SPOT trên trang shop

## Luồng người dùng

- Trang `/shop/:shopId` có tab **SPOT cộng đồng**, URL `?tab=spot&spotPage=1`.
- Axios gọi `GET /api/stores/{storeId}/spot-posts?page=...&pageSize=12`, không lọc từ feed toàn cục. Chỉ hiển thị bài có `TaggedStoreId` của shop, không suy đoán từ tọa độ gần đó.
- Danh sách có tác giả, thời gian, nội dung rút gọn, tên địa điểm, ảnh bìa và số ảnh. Tôn trọng response summary `thumbnailUrl/totalImages`, không tạo gallery giả.
- Có trạng thái đang tải/lỗi/rỗng, tải lại, phân trang lưu trên URL và nút về trang đầu nếu trang vượt dữ liệu.
- Mở bài tại `/community/posts/spot/:id`; dùng lại chi tiết, gallery, like/comment/report hiện có. Nút về shop giữ trang SPOT ban đầu.
- **Chia sẻ về shop** dẫn tới `/community/new?type=spot&storeId=...`. Khách đi qua đăng nhập, tài khoản bị khóa không có nút đăng.
- Form tải chi tiết shop công khai từ BE rồi chọn sẵn. Shop không hợp lệ/chưa tải không được dùng để gửi bài; người dùng có thể chọn shop khác. Đổi shop vẫn giữ nội dung/ảnh đang nhập.
- Nếu chuyển sang tọa độ thủ công, multipart không gửi `TaggedStoreId`; bài này sẽ không xuất hiện trong tab của shop. Đăng thành công bài gắn shop thì mở chi tiết và có lối quay về shop.

## BE

`SpotSharingService.GetSpotPostsByStoreAsync`:

- Chỉ đọc shop đang hoạt động, chủ shop có role Shopper và hồ sơ APPROVED, đồng nhất với trang shop công khai.
- Chỉ lấy bài ACTIVE của tác giả chưa bị khóa. Shop khác và bài chỉ có tọa độ không lọt vào danh sách.
- Sắp xếp CreatedAt giảm dần rồi Id giảm dần; chọn thumbnail ổn định theo DisplayOrder/Id; query AsNoTracking.
- Chặn page quá 1.000.000 trước tính offset. Controller vẫn giữ quy tắc chuẩn hóa page/pageSize hiện có.
- Không đổi schema, không migration.

## Kiểm thử

- 112 test FE qua; bổ sung adapter summary, cách ly shop, phân trang/đường dẫn an toàn, Axios public/cancellation và multipart shop/tọa độ.
- Lint, build FE và build BE Step54 qua; FE còn cảnh báo bundle lớn.
- `node scripts/shop-spot-render-check.mjs` qua: entry guest/buyer/shopper, form tải shop, đường dẫn quay về và chặn tạo bài với tài khoản Banned. Đây là kiểm tra render, chưa có kiểm tra thao tác trực tiếp trên trình duyệt.
- `scripts/shop-spot-api-smoke/ShopSpotSmoke.csproj`: 8 kiểm tra API/SQL qua Vite proxy, gồm lọc công khai, 13 bài cùng timestamp trên hai trang không trùng/mất, ảnh bìa, chi tiết SPOT, shop inactive/unapproved, page quá lớn và trang rỗng.
- Fixture tự xóa toàn bộ user/hồ sơ/shop/bài/metadata ảnh thử trong finally. Không upload file, không tạo đơn hay thanh toán. Luồng đăng ảnh giữ API upload cộng đồng hiện có; multipart được kiểm tra ở FE.

Chạy backend bản Step54 và Vite rồi từ FE:

```powershell
dotnet run --project scripts/shop-spot-api-smoke/ShopSpotSmoke.csproj -c Step54
node scripts/shop-spot-render-check.mjs
```

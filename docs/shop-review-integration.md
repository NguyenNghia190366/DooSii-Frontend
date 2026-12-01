# B5 — Đánh giá shop

FE lấy và ghi dữ liệu qua `storeReviewApi` (Axios dùng chung auth/refresh/epoch). ShopDetail có tab Đánh giá lưu `tab=reviews` trên URL. Chi tiết đơn chỉ mở phần đánh giá khi người đang đăng nhập là buyer và status `COMPLETED_RELEASED`.

## API

| Method / route | Phạm vi |
| --- | --- |
| GET `/api/stores/{storeId}/reviews` | Công khai: điểm trung bình, tổng lượt, danh sách phân trang. `page` 1–1.000.000, `pageSize` 1–50 (FE 10), `sortBy` newest/highest/lowest. |
| GET `/api/stores/{storeId}/reviews/mine?orderId=...` | Riêng tư: review của người gọi (không phụ thuộc trang danh sách), canCreate, eligibleOrderId, reason. OrderId tùy chọn giới hạn đơn cần kiểm tra. |
| GET `/api/orders/{orderId}/review-context` | Riêng tư: shopId/storeName được BE resolve từ các sản phẩm của đơn hoàn tất của buyer. |
| POST `/api/stores/{storeId}/reviews` | Tạo: rating 1–5, comment tối đa 2000, orderId tùy chọn, images tối đa 3. |
| PUT `/api/stores/{storeId}/reviews/{reviewId}` | Chỉ người viết sửa rating/comment/images. Không đổi tác giả/shop/đơn liên kết. |
| DELETE `/api/stores/{storeId}/reviews/{reviewId}` | Người viết hoặc Admin. Admin được xác minh thêm bằng role hiện tại trong DB. |

Envelope các kết quả/action lỗi nghiệp vụ theo `{success,message,data,errors}`. JWT challenge và lỗi binding/model của ASP.NET có thể trả dạng framework. Không trả exception nội bộ trong các catch 500 của controller.

## Quy tắc

- Mỗi user chỉ có một review mỗi shop (unique index đã có); khi đã đánh giá, FE chuyển sang xem/sửa/xóa review hiện có, kể cả đang mở từ đơn khác của shop.
- Tạo yêu cầu shop active + owner Shopper + KYC APPROVED, user không Banned, không phải chủ shop, và đơn COMPLETED_RELEASED thuộc buyer/seller của shop, có sản phẩm của shop. FE không quyết định eligibility; BE kiểm tra lại lúc tạo.
- Order context của người khác/đơn chưa hoàn tất trả 404. Public list của shop không còn đủ điều kiện trả 404. Tác giả vẫn có thể quản lý review đã có qua API riêng dù shop ngừng hoạt động.
- Transaction ReadCommitted + shop row UPDLOCK/HOLDLOCK serialize mọi create/update/delete của cùng shop. Review và cached RatingCount/RatingAverage commit cùng nhau. Gửi tạo đồng thời trả một 201 và một 409, không tạo trùng.
- Sắp xếp có tie breaker ID sau rating/time. GET tính summary trực tiếp từ reviews để không phụ thuộc cache cũ. Các request phân trang có thể thấy thay đổi khi có người đăng/xóa review.
- Không đổi entity/schema; không cần migration mới. Chưa có version cho edit: nếu cùng tác giả sửa ở nhiều tab, lần ghi sau cùng thắng.

## FE

ShopReviews có summary, avatar/tác giả, sao, nhận xét, ảnh cũ, ngày/đã chỉnh sửa, sắp xếp, phân trang và loading/empty/error/retry. ShopReviewEditor dùng chung ở shop và đơn; GET riêng tư có scope user, AbortSignal; mutation chống double click và bỏ phản hồi khi logout/đổi phiên/unmount.

Form B5 gồm sao và nhận xét. PUT giữ nguyên images của review cũ; hiện không có upload ảnh mới trong form. URL ảnh BE chấp nhận http/https, tổng JSON ≤2000 ký tự để phù hợp cột hiện có. FE không mở URL ảnh có protocol khác. Xóa có bước xác nhận trực tiếp trong giao diện. Sau ghi thành công reload review của bạn và summary/list shop.

Điểm shop trong các màn hình khác lấy lại giá trị BE khi màn hình đó fetch lại; chưa thêm cơ chế push toàn ứng dụng. Nút xóa Admin chưa có UI riêng trong tab này, quyền API vẫn giữ.

## Kiểm chứng

```powershell
npm test
npm run build
npm run lint
dotnet build ../BE/Doosii.sln --no-restore
dotnet run --project scripts/review-api-smoke/ReviewSmoke.csproj
```

Fixture kiểm thử dùng SQL/API local, không giao dịch tiền. Bao gồm auth, eligibility, context privacy, payload validation, chống tạo trùng đồng thời, scope tác giả/shop, cập nhật/xóa/average cache, thao tác hai tác giả đồng thời, chống token Admin có role DB khác, danh sách/sort/pagination và shop inactive. Tất cả records tự dọn trong finally.

`--ui` tạo buyer/order/shop/reviews tạm và ghi `.codex-tmp/review-ui.json`; sau marker `.codex-tmp/review-ui.done` hoặc tối đa 15 phút sẽ dọn. Các review fixture cũ mô phỏng danh sách nhiều trang, không phải dữ liệu thực.

Kết quả: 69 test FE, 26 kiểm tra review HTTP/SQL, 41 kiểm tra regression sản phẩm/catalog đều qua. Build BE 0 warning/error, FE build qua; lint còn warnings cũ ở Chat/HoldManagement/Orders, Vite còn cảnh báo bundle. Browser thử guest pagination, buyer tạo từ đơn hoàn tất, sửa ở shop, own review ở trang khác và xóa cập nhật summary.

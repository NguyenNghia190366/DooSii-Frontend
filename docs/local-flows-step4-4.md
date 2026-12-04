> [!NOTE]
> **Historical Milestone (Step 4.4):** Cả /holds (Pickup API) và /admin/seller-verifications (ApiAdminPassVerifications.jsx + passVerificationApi.js) đều đã chuyển sang API thật. Xem [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# 4.4 — Đánh giá shop và dọn prototype local

## Luồng hiện tại

- Đơn hoàn tất `COMPLETED_RELEASED` của đúng người mua hiển thị `OrderShopReview`. Shop và đơn đủ điều kiện được BE xác định qua `/api/orders/{id}/review-context` và `/api/stores/{storeId}/reviews/mine`.
- `ShopReviewEditor` dùng Axios tạo/sửa/xóa StoreReview. Một user có một đánh giá mỗi shop, có thể sửa/xóa; điều kiện ghi và quyền sở hữu do BE kiểm tra.
- `ShopReviews` tải danh sách, tổng số, điểm trung bình, thứ tự và phân trang từ BE. Trang sản phẩm đơn và bài nhiều món liên kết **Xem đánh giá shop**.
- Không còn ProductReviews, đánh giá theo từng món/đơn, bình chọn hay phản hồi shop local. Không tạo ProductReview API mới.

## Code được dọn

Gỡ Chat/Orders/Community/PassItem prototype không còn route, ProductReviews/OrderReviewButton, HoldItemModal không còn consumer, cùng helper/actions/test chỉ phục vụ local commerce. Form sản phẩm chỉ dùng upload + Product API hoặc bản soạn trong bộ nhớ của ProductGroup; không còn nhánh đăng/sửa sản phẩm IndexedDB/localStorage. ProductMedia của luồng sản phẩm dùng URL API, không đọc ảnh local làm fallback.

URL sản phẩm local cũ hiển thị thông báo đã ngừng sử dụng và liên kết chọn sản phẩm hiện tại. URL `/holds` và `/checkout` cũ tiếp tục hiển thị thông báo đã dừng, không tạo giao dịch. Map chỉ dùng vị trí shop đã được BE áp dụng, bỏ lịch chuyển vị trí local.

Màn xác minh người bán cá nhân prototype và các ảnh CCCD của màn đó nằm ngoài phạm vi 4.4, được giữ nguyên phạm vi dữ liệu. Các danh tính mẫu còn cần cho màn này tách trong `legacyVerificationUsers.js`, đã bỏ password mẫu; chúng không dùng cho đăng nhập hoặc cấp quyền API.

## Migration trình duyệt

`doosii-storage` chuyển từ version 0 sang 1. `migrateLocalData` và `mergeLocalData` chỉ cho hai trường vào state đang dùng:

- `sellerVerifications`: giữ dữ liệu của màn ngoài phạm vi.
- `legacyArchive.data`: bản lịch sử thiết bị, không được dùng bởi danh sách/chi tiết/checkout/đơn/chat/đánh giá API.

Đơn, giữ/cọc, sản phẩm/bài gộp, đánh giá/vote, thông báo/chat, vị trí shop local và tùy chọn cũ được giữ trong archive. Hồ sơ mở shop cũ cũng được giữ tham chiếu ảnh trong archive, không hydrate vào cache hồ sơ API. CurrentUser/users/auth flags/token không được khôi phục từ payload cũ; credential trong archive được loại bỏ. `partialize` dùng allowlist hai trường trên, `merge` vẫn lọc khi payload đã có version 1, ngăn key cũ hoặc dữ liệu cùng tên action thay thế state/actions hiện tại.

Không gọi `localStorage.clear()`, không đổi `doosii-auth-session`, không đụng các storage key khác hoặc dữ liệu retry bài nhiều món. Không chuyển lịch sử local thành bản ghi BE, rating, tiền hay danh tính tài khoản.

**Hồ sơ cá nhân → Dữ liệu cũ trên thiết bị** cho tải lịch sử JSON, chỉ để tham khảo. Archive thuộc trình duyệt, có thể gồm nhiều tài khoản từng dùng thiết bị; không tự gán cho user đang đăng nhập. JSON chứa metadata/tham chiếu, không đóng gói Blob ảnh.

## Dọn media

Trong mục lịch sử có nút **Dọn tệp local không còn dùng**. Chỉ chạy sau khi đọc được payload version 1 đã lưu và có archive cùng sellerVerifications. Duyệt IndexedDB `doosii-shop-application-media/files` trong một transaction:

1. Thu mọi tham chiếu chuỗi trong toàn payload, gồm archive và hồ sơ xác minh.
2. Chỉ xóa key bắt đầu `PRODUCT_MEDIA_`, `DEFECT_MEDIA_`, `SIZE_GUIDE_`, `COMMUNITY_MEDIA_` không còn tham chiếu.
3. Giữ ảnh dùng chung, ảnh lịch sử, key không xác định, CCCD/application UUID. Không xóa cả DB hoặc file cloud.
4. Nếu snapshot storage thay đổi trong lúc duyệt hoặc transaction lỗi thì abort; có thể thử lại. Nếu không có tệp rác, báo đã dọn 0 tệp.

Không tự dọn toàn bộ khi mở trang hoặc đăng xuất. Giữ ảnh được tham chiếu trong archive đồng nghĩa dung lượng lịch sử đó vẫn còn trên thiết bị.

## Kiểm tra

- `npm test`: bảo vệ migration thật bằng Zustand, allowlist khi hydrate/refresh/đổi tài khoản, token và storage key khác, dọn media theo tham chiếu/rollback, form API và các bộ kiểm thử auth, sản phẩm, nhóm, order/payment, chat, cộng đồng, StoreReview.
- `node scripts/local-commerce-render-check.mjs`: URL cũ với guest/buyer/shopper không phát sinh form thanh toán/giữ hàng; snapshot checkout cũ không được dùng; entry API checkout/orders/chat vẫn render.
- `npm run lint`, `npm run build`.
- `scripts/review-api-smoke`: kiểm tra BE bằng dữ liệu tạm, quyền/điều kiện/trùng đánh giá, sửa/xóa, rating, phân trang và sort; script dọn fixture trong `finally`.

Kết quả ngày 16/10/2026: 89/89 test FE, lint, build và kiểm tra render route đều qua. BE smoke qua 26 kiểm tra; dữ liệu tạm đã được xóa. Trình duyệt đã kiểm tra gửi/sửa review, reload giữ nội dung và điểm mới, chi tiết đơn hiển thị cùng review, sản phẩm có link đánh giá shop, hồ sơ có lịch sử local và URL sản phẩm cũ hiển thị thông báo. Nút dọn media được kiểm tra bằng transaction mô phỏng (gồm abort/rollback), chưa chạy xóa tệp thật trên trình duyệt của người dùng. Build còn cảnh báo bundle lớn hơn 500 kB.

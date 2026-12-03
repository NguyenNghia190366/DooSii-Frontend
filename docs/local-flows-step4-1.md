> [!NOTE]
> **Historical Milestone (Step 4.1):** Trang /holds hiện đã tích hợp Pickup Reservation + Deposit API thật (pickupApi.js, pickupDepositApi.js). Xem [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# Bước 4.1 — Chốt phạm vi thay thế các luồng local

Ngày chốt: 16/10/2026 (Asia/Saigon). Đây là kết quả rà mã nguồn và quyết định triển khai cho các bước kế tiếp. Bước 4.1 chỉ bổ sung tài liệu; chưa xóa màn hình, đổi API, chạy migration hoặc xóa dữ liệu người dùng.

## Quyết định

| Nhóm | Chốt cho MVP | Phần BE | Phần FE |
| --- | --- | --- | --- |
| Giữ hàng / đặt cọc | Thu gọn, dùng mua từng sản phẩm bằng escrow hiện có | Không thêm reservation, cọc một phần hoặc hoàn cọc | Bỏ thao tác giữ hàng/cọc local, checkout và đơn local; giữ mua qua API và liên hệ shop qua chat API |
| Bài gộp | Giữ bài nhiều món, mỗi món là một Product BE độc lập | Bổ sung nhóm sản phẩm có nội dung chung và liên kết từng món | Chuyển tạo/sửa/xem bài gộp sang API; chọn từng món để mua riêng |
| Đánh giá sản phẩm | Thống nhất đánh giá shop | Dùng StoreReview hiện có, chưa thêm ProductReview/vote/phản hồi shop | Bỏ đánh giá sản phẩm local; dẫn đến đánh giá shop, ghi rõ đối tượng đánh giá |

Giữ hàng không được đổi tên thành escrow rồi tiếp tục ghi local. Bài gộp không phải combo hoặc giỏ hàng; không tạo một đơn cho cả bài. Không gắn đánh giá shop vào từng món rồi trình bày như đánh giá sản phẩm.

## Hiện trạng đã đối chiếu

| Vị trí | Hiện trạng | Xử lý ở bước sau |
| --- | --- | --- |
| `src/App.jsx` | `/holds`, `/checkout`, `/shop-management/products/batch`, `/shop-batches/:id`, `/shop-batches/:id/edit` vẫn gắn màn hình local. `/checkout/:productId`, `/orders`, `/orders/:id`, `/chat` đã gắn màn hình API | Dọn các route local, giữ nguyên các route API đang hoạt động |
| `src/pages/Dashboard.jsx` | CasualUser và Shopper vẫn có đường dẫn quản lý giữ đồ | Gỡ liên kết và giải thích chức năng dừng ở route cũ |
| `src/pages/ProductDetail.jsx`, `ShopProductDetail.jsx` | ID được nhận diện là API đi sang màn API; nhánh local/override vẫn có giữ đồ, bài gộp và đánh giá | Ngừng giao dịch trên sản phẩm local; bỏ nhánh fallback sau khi bài gộp chuyển API |
| `src/pages/Map.jsx` | Vẫn có thẻ sản phẩm/giữ hàng lấy từ product catalog local và mở HoldItemModal | Gỡ giữ hàng và tham chiếu sản phẩm local; giữ bản đồ shop API/chỉ đường |
| `src/components/HoldItemModal.jsx`, `pages/HoldManagement.jsx` | Tạo/sửa holdRequests local; modal có thanh toán giả lập | Loại khỏi luồng thực tế; không thu thập số thẻ/CVV ở modal này |
| `src/pages/Checkout.jsx` | Đọc checkoutProduct/depositRequests và tạo đơn local | Ngừng checkout local. Chỉ đưa sang checkout API khi đã xác nhận được sản phẩm BE thực sự |
| `src/pages/Chat.jsx`, `pages/Orders.jsx` | Còn code chat/cọc, đơn và đánh giá local nhưng App đang import ApiChat/ApiOrders thay thế | Xem là code cũ để dọn phụ thuộc, không mô tả là luồng chat/đơn chính đang chạy |
| `src/pages/CreateShopBatch.jsx`, `EditShopBatch.jsx`, `ShopBatchDetail.jsx`, `lib/shopBatch.js` | Nội dung chung, danh sách món, tạo/sửa bài và khóa chỉnh sửa đều đọc local | Thay bằng nhóm/sản phẩm BE; giữ ID món và liên kết đơn |
| `src/components/ShopListingModeSwitch.jsx`, `ProductListingForm.jsx` | Có lựa chọn bài gộp, nhưng form đăng sản phẩm API hiện không hiện switch (điều kiện !isApi) | Nối lại lựa chọn nhiều món sau khi BE bài gộp sẵn sàng |
| `src/components/ProductReviews.jsx`, `lib/productReviews.js` | Đánh giá, vote và phản hồi shop đều local | Loại khỏi UI đang dùng, không chuyển tự động thành review thật |
| `src/components/OrderShopReview.jsx`, `ShopReviews.jsx`, `api/storeReviewApi.js` | Luồng đánh giá shop đã dùng API | Giữ và dùng thống nhất |
| `src/store/useStore.js` | persist/merge vẫn nhận holdRequests, depositRequests, shopBatches, productReviews, sản phẩm/đơn local | Migration storage có chọn lọc sau khi loại hết nơi sử dụng; không reset toàn bộ store |
| `src/lib/productCatalog.js`, `data/mockData.js` | Trộn seeded products, passProducts, shopProducts local | Dọn các nguồn này khỏi giao dịch shop thực tế, rà consumer còn dùng trước khi xóa |
| `src/lib/shopApplicationMedia.js` | IndexedDB doosii-shop-application-media/files chứa file dùng chung cho nhiều luồng | Không xóa cả DB media; chỉ dọn tệp hết tham chiếu sau khi xác định phạm vi |

BE đã có Product CRUD/publication, order quote/create-escrow và StoreReview. Chưa có model/API riêng cho reservation, product group hoặc product review. Khóa sản phẩm khi tạo đơn chờ thanh toán và thời hạn thanh toán hiện có thuộc luồng đơn hàng, không phải dịch vụ giữ hàng tại shop.

## Bước 4.2 — Thu gọn giữ hàng và checkout local

1. Gỡ menu giữ đồ và modal giữ/cọc khỏi dashboard, bản đồ, nhánh chi tiết sản phẩm local. Liên hệ shop dùng ApiChat; mua hàng dùng checkout API khi sản phẩm là dữ liệu BE đã xác minh.
2. `/holds` chuyển thành màn thông báo tính năng giữ hàng đã dừng, kèm liên kết tới đơn hàng và danh sách sản phẩm. Không hiển thị local hold như giao dịch server; không tạo đơn mới từ hold cũ.
3. `/checkout` cũ không còn tạo đơn/thanh toán giả. Nếu có thông tin xác thực trỏ đến Product BE thì chuyển `/checkout/{productId}` và tải lại sản phẩm; nếu không thì hiển thị lựa chọn quay về danh sách. Không suy ra mapping local→BE chỉ vì ID trông giống số.
4. Không nối hoặc thêm API đặt cọc một phần, lịch giữ tại shop, phí giữ, hoàn cọc, đổi số dư ví. Không biến hold local thành đơn đã thanh toán.
5. Chặn giao dịch với sản phẩm local từ ngay bước này; có thể giữ màn đọc bài gộp cũ trong giai đoạn chuyển tiếp nhưng chỉ dẫn liên hệ, không cho tạo hold/đơn local.

Nghiệm thu: route cũ không thể tạo giao dịch qua URL trực tiếp; mua escrow/chặn mua của chính mình vẫn hoạt động; chat/bản đồ API không bị mất; tải lại hoặc đăng nhập tài khoản khác không khôi phục thao tác giữ đồ.

## Bước 4.3 — Bổ sung BE cho bài gộp

Thiết kế chi tiết đã chốt ở [4.3.1](product-groups-step4-3-1.md); dùng tài liệu đó làm contract triển khai cho các điểm được làm rõ thêm bên dưới.

Chốt hướng có dữ liệu nhóm tại BE, không chỉ POST từng Product riêng lẻ ở FE rồi báo tạo bài thành công.

### Dữ liệu và nghiệp vụ

- ProductGroup: shop, tiêu đề, mô tả chung, ảnh chung, ngày tạo/cập nhật, trạng thái hiển thị và UUID tạo chống gửi trùng.
- Product liên kết nhóm (nullable để sản phẩm đơn vẫn hoạt động) và thứ tự trong nhóm. Một món thuộc tối đa một nhóm. Nhóm khởi tạo 2–30 món như validation FE hiện có; chủ shop chỉnh từng món, giá, mô tả, hình riêng.
- Mỗi món giữ Product.Id, trạng thái AVAILABLE/LOCKED/SOLD và toàn bộ quan hệ OrderItem/ảnh/đơn BE hiện có. Không sinh bản sao Product khi sửa bài.
- Nhóm chỉ tổ chức hiển thị. Mua món nào đi qua quote/checkout/escrow của món đó; chưa có mua cả bài hoặc thanh toán nhiều món.
- Hình dùng upload API hiện có, không lưu Blob/IndexedDB làm ảnh đã đăng. MVP dùng ảnh; phần video chung của prototype chưa có dịch vụ upload tương ứng và không được báo đăng thành công. Upload video là hạng mục riêng nếu cần về sau.
- Khi gỡ món khỏi nhóm, chỉ đổi quan hệ nếu hợp lệ, không xóa Product đã có giao dịch. Tôn trọng quy tắc khóa chỉnh sửa sẵn có cho món LOCKED/SOLD. Nội dung đơn cũ không thay đổi.
- Ẩn bài gộp chỉ ẩn trang nhóm; trạng thái hiển thị từng Product quản lý riêng. Không tự ẩn/xóa hàng loạt các món.

### Hợp đồng API dự kiến (chưa tồn tại ở bước 4.1)

- `POST /api/stores/{storeId}/product-groups`: tạo nhóm và các món trong một DB transaction, dùng clientRequestId. Upload ảnh hoàn thành trước khi gửi payload URL.
- `GET /api/stores/{storeId}/product-groups`: danh sách nhóm công khai có phân trang.
- `GET /api/product-groups/{id}`: nội dung nhóm và các món theo chính sách hiển thị công khai hiện có của Product; không lộ món ẩn qua group.
- `GET /api/product-groups/{id}/manage`: dữ liệu đầy đủ cho chủ shop.
- `PUT /api/product-groups/{id}`: sửa nội dung/ảnh chung, trạng thái hiển thị, thành viên/thứ tự và món đủ điều kiện; có version kiểm tra cập nhật đồng thời. Tất cả quyền/chính sách kiểm ở BLL.

Tạo nhóm/sản phẩm phải thành công toàn bộ hoặc rollback; retry không nhân đôi nhóm/món. Không thực hiện một chuỗi request tạo Product rồi bỏ lại bài dở dang khi một món lỗi. Upload ngoài DB transaction nên FE giữ URL upload thành công để retry; không tự gọi DELETE ảnh Cloudinary theo publicId khi quyền sở hữu chưa được bảo đảm.

FE giữ đường dẫn bài gộp hiện tại nếu phù hợp; dữ liệu luôn tải từ BE. Hiển thị lựa chọn đăng đơn/nhiều món trong form API sau khi API nhóm hoạt động. Không dùng mock/local fallback khi BE lỗi.

Nghiệm thu: tạo/sửa/tải lại ở máy khác thấy đúng bài; user khác không sửa được; lỗi một món không tạo bài một phần; retry không nhân bản; mua một món không bán nhầm cả nhóm; món có đơn giữ ID/lịch sử; ẩn bài và ẩn món không bị nhầm nghĩa.

## Bước 4.4 — Đánh giá shop và dọn dữ liệu cũ

- Dùng StoreReview API hiện có. Hiện BE cho một đánh giá mỗi user/shop, cần đơn hoàn tất đủ điều kiện, hỗ trợ sửa/xóa đánh giá hiện có. Không đổi thành mỗi sản phẩm hoặc mỗi đơn một đánh giá nếu chưa sửa nghiệp vụ BE.
- Đơn đủ điều kiện dẫn đến OrderShopReview/ShopReviewEditor; trang shop hiển thị ShopReviews. Tại trang món/bài gộp có thể liên kết “Xem đánh giá shop”, không ghi là đánh giá của món.
- Bỏ ProductReviews, OrderReviewButton local, vote và phản hồi shop local cùng các action không còn consumer. API StoreReview hiện chưa hỗ trợ vote/phản hồi shop, không giữ nút thao tác giả.
- Không tự chuyển đánh giá local, vote, đơn/giữ/cọc local thành dữ liệu BE, điểm uy tín hoặc số dư. Không tự ánh xạ chủ sở hữu local sang tài khoản thật. Nếu cần đăng lại món cũ, người dùng kiểm tra và tạo bằng form API.
- Loại bỏ code local không còn import (Chat/Orders/Checkout cũ và helper liên quan) sau khi tìm toàn bộ consumers; tách component còn được tái sử dụng trước khi xóa file.
- Thêm version/migrate cho doosii-storage, bỏ đúng các key đã ngừng dùng khỏi cả partialize và merge để refresh không phục hồi dữ liệu cũ. Không localStorage.clear(), không xóa token phiên đăng nhập, tùy chọn hay dữ liệu ngoài phạm vi. Nếu giữ dữ liệu cũ để tham khảo, phải tách rõ khỏi dữ liệu hoạt động và không cho phát sinh giao dịch.
- Dọn media theo tham chiếu, không xóa toàn bộ IndexedDB hoặc ảnh cloud dùng chung. Tên shop/sản phẩm/local application còn được màn khác dùng phải được kiểm trước khi dọn.
- Cập nhật/xóa các test chỉ kiểm chứng chức năng đã bỏ; giữ test bảo vệ auth, sản phẩm, đơn, thanh toán, chat và đánh giá shop. Không giữ implementation local chỉ để test cũ pass.

Nghiệm thu: không còn UI ghi review/vote/phản hồi vào local; rating hiển thị từ BE; điều kiện đánh giá do server quyết định; refresh/đổi tài khoản không trộn dữ liệu; không phá phiên đăng nhập và media còn dùng; toàn chuỗi danh sách→chi tiết→checkout→đơn→đánh giá hoạt động qua API.

## Thứ tự thực hiện

1. 4.2 dừng phát sinh hold/đơn/cọc local, vẫn giữ mua/đơn/chat API.
2. 4.3 triển khai BE nhóm trước, sau đó thay FE bài gộp và bỏ các nhánh sản phẩm local tương ứng.
3. 4.4 thống nhất review shop, cuối cùng gỡ state/persistence/media/code cũ sau khi không còn consumer.

Không mở rộng sang xác minh người bán cá nhân, video upload, giỏ hàng nhiều món, thanh toán cọc hoặc ProductReview BE trong đợt dọn này. PASS vẫn dùng luồng cộng đồng API; không biến bài PASS thành Product bán escrow nếu chưa có nghiệp vụ riêng.

Kết luận bước 4.1: đã chốt hướng và tiêu chí nghiệm thu, chưa thay đổi hành vi ứng dụng. Không chạy build/test cho thay đổi chỉ gồm tài liệu này.

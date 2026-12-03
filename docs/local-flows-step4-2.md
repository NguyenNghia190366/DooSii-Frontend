> [!NOTE]
> **Historical Milestone (Step 4.2):** Trang /holds hiện đã mở lại với luồng Pickup API thật (pickup-b1..b6.md). Xem [04-FEATURES-AND-APIS.md](./04-FEATURES-AND-APIS.md).

# Bước 4.2 — Dừng giữ hàng, cọc và checkout local

## Hành vi mới

- `/holds` là màn thông báo dịch vụ giữ hàng đã dừng, có liên kết tới sản phẩm đang bán, đơn hàng API và tin nhắn API. Không đọc danh sách hold cũ hoặc cho xử lý nhận/hủy cọc.
- `/checkout` cũ là màn yêu cầu chọn lại sản phẩm. Không nhận giá, ID, người bán hoặc tiền cọc từ snapshot trình duyệt để tạo đơn. Các consumer của checkoutProduct hiện chỉ tạo snapshot local, không có định danh BE đã xác minh; vì vậy không tự đổi ID local (kể cả ID số hoặc source=backend lưu trong snapshot) thành `/checkout/{id}`. Người mua chọn sản phẩm đang bán rồi dùng checkout API hiện có.
- Bỏ menu giữ đồ ở cả dashboard CasualUser/Shopper; bỏ modal/thẻ sản phẩm giữ hàng trên bản đồ và toàn bộ việc đọc/ghi targetProductId từ các màn này. Bản đồ shop API và chỉ đường giữ nguyên.
- Nhánh ProductDetail local, kể cả khi được nhúng vào bài gộp, chỉ hiển thị thông tin tham khảo và liên kết chọn sản phẩm đang bán. Không có Mua Ngay, Đặt giữ hoặc cam kết thanh toán cho sản phẩm local.
- Liên hệ từ thông tin local chỉ mở hộp thư ApiChat. Không tạo conversation local hoặc chuyển shop/buyer ID local thành ID BE. Liên kết bản đồ từ thông tin local mở danh sách shop, không truyền vị trí/ID shop chưa xác minh.
- Màn quản lý sản phẩm local bỏ tab và số liệu giữ hàng, nút chat khách dùng ID local; dữ liệu đơn/đánh giá cũ còn lại được ghi rõ là thông tin tham khảo trên thiết bị. Mua/đơn hiện tại dùng các màn API.
- HoldItemModal được giữ làm compatibility component nhưng chỉ hiển thị thông báo, không nhập thẻ/CVV hoặc tạo hold. Hiện không còn import từ Map/ProductDetail.

## Chặn ở store

`createOrder`, `updateOrderStatus`, `confirmOrderReceived`, `createHoldRequest`, `updateHoldRequestStatus`, `createDepositRequest`, `updateDepositStatus` trong useStore đều trả success=false và không sửa dữ liệu. setCheckoutProduct từ chối snapshot mới; vẫn cho xóa snapshot bằng null. Đây là guard tạm cho consumer cũ, chờ gỡ hẳn ở 4.4.

Giữ nguyên dữ liệu cũ trong storage: orders, holdRequests, depositRequests, shopProducts/shopBatches, productReviews. Không chuyển thành đơn thanh toán, điểm uy tín, số dư hoặc giao dịch BE. Chưa thay version/merge storage và chưa xóa localStorage/IndexedDB/media; phần đó thuộc 4.4 khi các consumer đã được thay hết. Auth và token hiện có không bị thay đổi bởi bước này.

App vẫn route `/checkout/:productId` tới ApiCheckout, `/orders`/`/orders/:id` tới ApiOrders/ApiOrderDetail và `/chat` tới ApiChat. Những màn này tiếp tục dùng Axios/server validation. Không sửa code BE, phí, thời hạn thanh toán, số dư hoặc dữ liệu đơn server. Chưa triển khai bài gộp BE (4.3) và thay đánh giá sản phẩm local (4.4).

## Kiểm tra

- Production build pass; lint các file thay đổi pass. Vite vẫn có cảnh báo bundle >500 kB hiện có.
- 107/107 test pass. Test cũ cho phép tạo order/hold local được thay bằng kiểm tra chặn cho guest, buyer, shopper, admin; giữ lịch sử không đổi; không tạo checkout intent mới; rehydrate storage và đổi tài khoản vẫn không tạo giao dịch local. Các test API order/chat/auth vẫn pass.
- `node scripts/local-commerce-render-check.mjs`: render trực tiếp các route cũ cho guest/buyer/shopper, kể cả snapshot có ID số/source=backend; không có form/thẻ/CVV, không redirect sang ID BE do suy đoán. Dashboard không còn link holds; sản phẩm local và compatibility modal không còn mua/giữ. Entry point ApiCheckout/ApiOrders/ApiChat còn hoạt động ở mức render.
- Browser thật: `/holds` hiển thị thông báo; `/checkout` có 0 form/0 input và đúng liên kết sản phẩm/đơn/tin nhắn. Không phát sinh đơn hay thanh toán thử.

Ảnh kiểm tra: `.codex-tmp/local-checkout-retired.png`.

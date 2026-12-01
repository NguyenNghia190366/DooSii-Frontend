# 4.3.3 — Nối FE bài nhiều món bằng Axios

Đã nối sáu endpoint của [BE 4.3.2](product-groups-step4-3-2.md). Các màn bài gộp không còn đọc/ghi shopBatches, shopProducts, đơn, giữ hàng hoặc đánh giá local.

## Cách sử dụng

- Shopper: Dashboard → **Đăng nhiều món** hoặc form đăng một sản phẩm → **Đăng nhiều sản phẩm**.
- Nhập tiêu đề, mô tả và 1–30 ảnh chung. Ảnh đầu là ảnh bìa; có thể đổi thứ tự.
- **Thêm món mới**, nhập đầy đủ thông tin bằng form sản phẩm hiện có, rồi **Lưu thông tin món vào bài**. Bước này chỉ chuẩn bị bản soạn. Lặp lại cho 2–30 món, cuối cùng **Đăng bài nhiều món** để lưu toàn bài trên BE.
- Dashboard có danh sách **Bài nhiều món của shop**, gồm cả bài đã ẩn. Chọn bài để sửa chung, sửa từng món đủ điều kiện, thêm món, gỡ món hoặc đổi thứ tự. Gỡ món giữ lại Product và lịch sử đơn. Món LOCKED/SOLD chỉ đổi thứ tự, không sửa/gỡ.
- Trang shop có tab **Bài nhiều món**, phân trang riêng với sản phẩm. Trang bài cho chọn món để xem ảnh, giá, tình trạng, số đo và khuyết điểm. Mua từng món qua trang sản phẩm/API checkout hiện có.
- Trang sản phẩm có liên kết về bài; trang quản lý món có liên kết sửa bài, kể cả bài ẩn. Thẻ sản phẩm có nhãn thuộc bài nhiều món. Trang nhóm liên kết đánh giá **shop**, không tổng hợp đánh giá local thành đánh giá nhóm.
- Ẩn bài không ẩn từng sản phẩm. Món thêm mới vẫn được đăng riêng. Bài không còn món công khai không có trang public; bài không còn món AVAILABLE không xuất hiện trong danh sách public của shop.

Đường dẫn giữ nguyên: `/shop-management/products/batch`, `/shop-batches/:id`, `/shop-batches/:id/edit`. Chỉ ID số của BE gọi API. Link ID local cũ hiển thị thông báo chưa được đăng lên máy chủ; không tự ánh xạ hoặc tạo lại hàng cũ.

## Upload, retry và phiên đăng nhập

- Dùng upload API hiện có, ảnh JPG/PNG/WebP tối đa 5 MB; mỗi món 1–5 ảnh, kèm bảng size và ảnh khuyết điểm. Bài gộp mới không nhận GIF/video.
- Cache URL upload thành công theo File trong lúc soạn; lỗi upload không làm mất các ảnh đã tải thành công và không gửi bài thiếu URL.
- Sau khi đủ URL, FE lưu nguyên payload/UUID vào sessionStorage theo user/shop/group **trước** POST/PUT. Yêu cầu đã gửi được khóa nội dung; nút **Kiểm tra và gửi lại yêu cầu** gửi lại đúng body/UUID. BE trả nhóm hiện tại khi replay, không nhân đôi món hoặc khôi phục dữ liệu cũ.
- Tải lại trang vẫn có thể tiếp tục yêu cầu đã chuẩn bị. Timeout/5xx không tự mở form tạo UUID mới. Khi server từ chối rõ ràng, có nút quay lại chỉnh sửa; với bài đang sửa, nút này tải lại phiên bản mới và bỏ bản sửa cũ, không tự ghi đè khi có xung đột.
- Kiểm session epoch/user trước và sau upload, trước request và khi xử lý response. Logout xóa đúng các pending intent bài gộp; không xóa token, tùy chọn hoặc toàn bộ localStorage/IndexedDB. Không phục hồi intent của tài khoản khác.
- Bản soạn chưa gửi, File/Blob và cache upload nằm trong bộ nhớ của màn hình. SessionStorage chỉ giữ yêu cầu đã đủ URL, không lưu Blob hoặc token; không phải nguồn dữ liệu cho bài đã đăng. Refresh trước giai đoạn gửi có thể mất bản soạn chưa gửi.
- Giữ dữ liệu lịch sử local cho 4.4; các action createShopBatch/updateShopBatch cũ trả lỗi và không ghi state. Không xóa ảnh lịch sử hoặc tự xóa cloud asset khi rollback DB.

## Kiểm tra

```powershell
npm test
npm run build
npm run lint
node scripts/local-commerce-render-check.mjs
```

109 unit/integration checks đạt, bao gồm payload CREATE/KEEP/UPDATE/NEW/REMOVE, ảnh/cache, đổi phiên, frozen intent/reload/storage lỗi, sáu route Axios và chặn mutation local. Các test batch local đã được thay bằng test bảo vệ lịch sử, không giữ lại implementation ghi local chỉ để test cũ chạy.

`scripts/product-groups-client-smoke.mjs` kiểm Axios + BE thật với fixture shop tạm. Truyền đường dẫn JSON fixture chứa email/password test, groupId/storeId/productId; script chỉ chấp nhận email `group-ui-GUID@example.com`, dùng URL ảnh local có sẵn và không gọi cloud. Sau kiểm thử, xóa các record thuộc đúng fixture bằng công cụ tạo fixture. Không dùng tài khoản hoặc shop thật.

Đã kiểm trực tiếp: tạo/replay/readback, đủ sáu endpoint, UPDATE/KEEP/NEW/gỡ món, ẩn bài không ẩn món, replay cũ sau cập nhật mới. Browser kiểm dashboard, sửa bài/món, tải lại giữ dữ liệu, đổi thứ tự SOLD, chặn sửa/gỡ LOCKED/SOLD, conflict giữa hai phiên, phục hồi intent sau reload, chọn món công khai và chuyển form một món/nhiều món. Upload cloud thật không được gọi lại trong lượt kiểm này; giới hạn tệp và cache upload được kiểm bằng unit tests, uploader dùng dịch vụ hiện có.

Build đạt; giữ cảnh báo bundle lớn hơn 500 kB đã có. Lint không có lỗi mới; các cảnh báo unused ở Chat/Orders local cũ thuộc đợt dọn tiếp theo. Không đổi BE/migration trong 4.3.3. Bước tiếp theo là 4.4 — thống nhất đánh giá shop và dọn state/media/code local sau khi rà consumers.

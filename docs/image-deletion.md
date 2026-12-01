# Xóa ảnh

Đã nối luồng xóa ảnh ở form sản phẩm, bài nhiều món và hồ sơ mở shop (bao gồm thay CCCD và hủy hồ sơ). Bỏ ảnh trên form chỉ thay đổi bản nháp. Chỉ sau khi BE xác nhận lưu/hủy thành công, FE mới đưa ảnh không còn dùng vào hàng chờ xóa.

## Backend

- Migration `20261016163430_AddUploadedImages` thêm bảng `media.UploadedImages`: chủ sở hữu, publicId, URL, trạng thái, thời điểm tạo/xóa. Upload đơn và nhiều ảnh đều ghi nhận chủ sở hữu trước khi trả kết quả; ghi DB lỗi sẽ cố gắng rollback các ảnh vừa upload.
- `POST /api/uploads/resolve` nhận `{urls: [...]}`, tối đa 100 URL/lượt. Ảnh cũ chỉ được ghi nhận khi URL Cloudinary chuẩn thuộc cloud/folder đang cấu hình, và còn nằm trong sản phẩm, bài nhiều món hoặc hồ sơ mở shop của tài khoản hiện tại. URL ngoài hệ thống, URL biến đổi không nhận diện được và ảnh không chứng minh được quyền sở hữu được giữ nguyên trên cloud.
- `DELETE /api/uploads/{publicId}` chỉ cho chủ sở hữu; ảnh không thuộc tài khoản trả 404. Ảnh còn được tham chiếu trả 409 `IMAGE_IN_USE`.
- Kiểm tra tham chiếu bao gồm mọi cột chuỗi được EF ánh xạ, kể cả JSON, ảnh chung và snapshot đơn hàng/chat. Kiểm tra này thiên về giữ ảnh khi có nghi ngờ, có thể giữ cả ảnh xuất hiện trong nội dung văn bản.
- Transaction khóa bản ghi ảnh, kiểm tra tham chiếu rồi chuyển `ACTIVE` → `DELETING` trước khi gọi Cloudinary với yêu cầu invalidate cache. Xóa xong chuyển `DELETED`; gọi lại vẫn thành công. Lỗi dịch vụ ngoài giữ `DELETING` để thử lại, tránh báo đã xóa khi chưa hoàn tất.
- `UploadedImageGuard` được gọi riêng tại các service ghi ảnh (sản phẩm/bài nhiều món, user/hồ sơ, đơn/khiếu nại, chat, sự kiện, review và report). Các service này kiểm tra URL ảnh và khóa cùng bản ghi trong transaction lưu để chặn gắn lại ảnh đã/đang xóa. Không override SaveChanges toàn bộ DbContext.

Các service hoặc tính năng mới nhận URL ảnh cần gọi guard trước khi lưu. Các thao tác SQL trực tiếp ngoài ứng dụng không được guard bảo vệ. Việc quét tham chiếu và registry phù hợp dữ liệu MVP; khi dữ liệu lớn nên thay bằng bảng liên kết ảnh rõ ràng và index theo asset.

## Frontend

- `prepareImageCleanup` so sánh ảnh trước/sau, giữ ảnh còn dùng cho ảnh bìa, bảng kích thước, khuyết điểm hoặc các món khác. Tra quyền ảnh cũ trước khi gỡ URL khỏi dữ liệu; ảnh đã upload được lấy publicId từ cache.
- Chỉ enqueue sau response lưu thành công. Nếu request lưu mất kết nối hoặc thất bại, giữ ảnh để không làm mất dữ liệu có thể đã được BE lưu. Bài nhiều món lưu danh sách cleanup cùng intent để gửi lại an toàn.
- Hàng chờ tách theo tài khoản, lưu publicId và trạng thái trong localStorage, có bộ nhớ dự phòng nếu storage bị chặn/đầy. Lỗi xóa hiện nút “Thử xóa ảnh lại”; lỗi này không biến một lần lưu thành công thành lỗi lưu. 409 `IMAGE_IN_USE` kết thúc job và giữ ảnh trên cloud.
- Chặn gửi tiếp khi đổi phiên. BE vẫn kiểm tra quyền và tham chiếu trên từng lần xóa.
- Cache ảnh mới chỉ tồn tại trong form. Chưa có tác vụ định kỳ dọn upload bị bỏ dở khi người dùng đóng trang hoặc mất kết nối trước khi nhận kết quả upload.

## Kiểm tra

- `npm test`: gồm kiểm tra chuẩn bị cleanup, ảnh dùng chung, chia nhóm resolve, persistence, lỗi storage, retry, single flight, đổi phiên và hợp đồng Axios.
- `npm run lint`, `npm run build`.
- `dotnet run --project scripts/image-deletion-smoke/ImageDeletionSmoke.csproj -c ImageDeletion`: SQL thật + Cloudinary giả lập, tự dọn fixture trong finally. Có thể đặt `IMAGE_DELETION_API=http://localhost:5173` để kiểm tra thêm HTTP 401/404/409, resolve và xóa lặp lại qua Vite.
- Chưa xóa ảnh thật trên Cloudinary hoặc kiểm tra thao tác click trong trình duyệt. Các kiểm tra HTTP thành công chỉ dùng ảnh fixture đã được cloud giả lập xử lý; không phát lệnh xóa cloud thật.

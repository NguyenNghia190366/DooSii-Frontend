# Upload nhiều ảnh

FE gọi Axios `POST /api/uploads/images?folder=...` với `FormData`: mỗi file có field `files`. Mỗi request gồm 1–5 ảnh JPG/PNG/WebP, tối đa 5 MB mỗi ảnh. Dùng endpoint BE hiện có, không cần migration.

## Các form đã nối

- Sản phẩm: gom ảnh sản phẩm, bảng kích thước và ảnh khuyết điểm; giữ ảnh bìa, thứ tự và các tham chiếu.
- Bài nhiều món: gom ảnh chung cùng ảnh các món, chỉ upload một lần khi dùng chung đối tượng File.
- Hồ sơ mở shop: tối đa 8 ảnh shop được chia 5+3, hai mặt CCCD gửi riêng vào thư mục `kyc`. Ảnh đã lưu vẫn được giữ nguyên.

`uploadPendingImages` kiểm tra toàn bộ file mới trước khi gửi, chia từng nhóm tối đa 5 file, lưu `{url, publicId}` theo đối tượng File, rồi trả kết quả theo thứ tự đầu vào. Mỗi nhóm được xử lý tuần tự. Nhóm thành công được giữ trong bộ nhớ để thử lại sau lỗi upload hoặc lỗi lưu dữ liệu; nhóm thất bại được gửi lại. BE hiện cố gắng xóa các ảnh đã upload trong nhóm nếu một ảnh upload lỗi.

Phản hồi phải đủ số ảnh trước khi được lưu vào cache. Kiểm tra phiên đăng nhập trước và sau từng nhóm ngăn phản hồi của phiên cũ tiếp tục gửi dữ liệu. Hồ sơ shop có cache riêng theo phiên và thư mục, chặn gửi lặp khi đang xử lý.

## Giới hạn

Cache chỉ nằm trong bộ nhớ của form, không tồn tại sau tải lại trang. Nếu request timeout/mất kết nối sau khi BE upload thành công, FE có thể không nhận được kết quả; thử lại có thể tạo ảnh dư. Dọn ảnh dư và xóa trên Cloudinary thuộc bước quản lý/xóa ảnh tiếp theo. PASS/SPOT tiếp tục gửi ảnh qua API tạo bài hiện có. Các luồng một ảnh vẫn dùng endpoint upload đơn.

## Kiểm tra

- `node --test src/lib/imageBatchUpload.test.js`: multipart Axios, số lượng/định dạng/dung lượng, chia nhóm và thử lại, ảnh dùng chung, đổi phiên, phản hồi thiếu ảnh, giữ ảnh bìa/tham chiếu và gom ảnh bài nhiều món.
- `npm test`, `npm run lint`, `npm run build`.
- Các kiểm tra upload dùng transport giả lập; chưa xác nhận upload ảnh thật trên Cloudinary hoặc thao tác chọn ảnh trên trình duyệt.

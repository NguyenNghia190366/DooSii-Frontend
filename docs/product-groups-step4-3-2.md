# 4.3.2 — Backend bài gộp sản phẩm

Đã triển khai theo [thiết kế 4.3.1](product-groups-step4-3-1.md). Bước 4.3.2 thêm BE và kiểm thử. FE đã được nối Axios trong [4.3.3](product-groups-step4-3-3.md).

## API

Tất cả response có envelope `success/message/data/errors`. Các route dưới có tiền tố `/api`.

| Method | Route | Quyền / dữ liệu |
| --- | --- | --- |
| POST | `/stores/{storeId}/product-groups` | Chủ shop đủ điều kiện; 201 lần đầu, 200 khi replay |
| GET | `/stores/{storeId}/product-groups?page=1&pageSize=12` | Công khai; nhóm published có ít nhất một món published AVAILABLE |
| GET | `/product-groups/{groupId}` | Công khai; nhóm published có ít nhất một món published, kể cả LOCKED/SOLD |
| GET | `/product-groups/mine?page=1&pageSize=10` | Toàn bộ nhóm thuộc shop của tài khoản hiện tại |
| GET | `/product-groups/{groupId}/manage` | Chủ shop; cả món ẩn/khóa/bán, version và khả năng sửa/gỡ |
| PUT | `/product-groups/{groupId}` | Chủ shop đủ điều kiện; cập nhật toàn bài trong một transaction |

Phân trang: page 1–100000, pageSize 1–24; mới nhất theo CreatedAt/Id giảm dần. Response đều có `Cache-Control: no-store`. Quyền ghi kiểm role **Shopper**, KYC **APPROVED**, shop active từ DB hiện tại. Chủ shop vẫn đọc được lịch sử khi không đủ điều kiện ghi.

## Payload và cách FE dùng ở 4.3.3

Tạo bài: `clientRequestId`, `title`, `description`, `sharedImageUrls`, `items` từ 2–30 phần tử `{ clientItemId, product }`. Product dùng các trường của ProductWriteRequest; không có quantity/status/groupId/ownerId. Ảnh chung 1–30 URL HTTP/HTTPS phân biệt sau trim; mỗi món có 1–5 ảnh.

Sửa bài: các trường chung tương tự, thêm `version`, `isPublished`, `removedItems`; `items` là thứ tự thành viên cuối cùng:

- `{ operation: "KEEP", productId }`: giữ nguyên nội dung/trạng thái/hiển thị, có thể đổi thứ tự.
- `{ operation: "UPDATE", productId, version, product }`: sửa món AVAILABLE chưa có ReservedOrderId.
- `{ operation: "NEW", clientItemId, product }`: tạo món mới AVAILABLE/published.
- `removedItems: [{ productId, version }]`: gỡ quan hệ món AVAILABLE, giữ nguyên Product/ảnh/lịch sử/hiển thị.

Mọi món hiện tại phải xuất hiện đúng một lần trong KEEP/UPDATE hoặc removedItems. Không ngầm xóa món bị thiếu. LOCKED/SOLD chỉ được KEEP. Không nhận trường lạ, kể cả metadata lồng trong product và trường của operation khác.

Khi upload xong, FE giữ nguyên UUID và body cho một lần gửi. POST/PUT trả `{ group, replayed }`; cùng UUID/body trả **nhóm hiện tại**, không áp dụng lại nội dung cũ. Đổi nội dung/route/operation với UUID cũ bị 409. NEW phải có ClientItemId riêng chưa dùng trong shop. Không tự retry bằng UUID mới sau timeout.

Public detail trả `sharedImages: [{ id, imageUrl, displayOrder }]`, store công khai và products theo thứ tự. Manage trả `sharedImageUrls` và `products: [{ productId, clientItemId, groupPosition, version, status, isPublished, canEdit, canDetach, product }]`; `product` chứa thông tin chỉnh sửa đầy đủ. `version` trên nhóm và trên món là hai phiên bản khác nhau.

Ẩn nhóm không ẩn món. Product DTO/catalog/detail thêm nullable `productGroupId`: public chỉ có link nhóm đang published; owner luôn có quan hệ thật. Món NEW trong nhóm ẩn vẫn published độc lập. Product catalog vẫn phân trang từng món như trước; FE cần mục bài nhiều món riêng. Các bước thanh toán/quote vẫn nhận **ProductId từng món**.

## An toàn dữ liệu

- Migration `20261016052551_AddProductGroups`: thêm ba bảng ProductGroups/ProductGroupImages/ProductGroupMutations, hai cột nullable trên Products; composite FK chặn thành viên khác shop, check vị trí và index/rowversion. Không đổi ID hoặc di chuyển dữ liệu local.
- ProductWriteRules dùng chung validation lồng nhau/apply/ảnh/mapping với ProductService. Sản phẩm đơn vẫn sở hữu transaction riêng và giữ mã lỗi category không tồn tại như trước.
- Tạo bài khóa Store rồi kiểm quyền/receipt. Sửa bài đọc trước tập ID, khóa Product tăng dần → Store → Owner/KYC → Group; kiểm lại tập thành viên/receipt/version trước khi sửa. Không cập nhật Orders/OrderItem.
- Group/ảnh/món/receipt lưu trong cùng transaction. Lỗi sau SQL trước commit cũng rollback toàn bộ.
- Receipt được lưu bền và unique theo shop/UUID; hash chuẩn hóa thứ tự key JSON, decimal scale và dữ liệu đã trim, giữ thứ tự mảng có ý nghĩa. Replay cũ không thêm lại món hoặc ghi đè dữ liệu mới.
- DELETE món còn trong nhóm trả 409. Phải gỡ hợp lệ qua nhóm trước. Sửa/ẩn món đơn vẫn dùng API Product hiện có, có kiểm ReservedOrderId và version.
- Lỗi version/đang giao dịch/membership/idempotency hoặc SQL deadlock trả 409 để FE tải lại. Không tự đổi UUID/payload.

## Kiểm tra

Chạy từ thư mục FE, cần SQL Server phát triển và API đã migrate. Script tạo dữ liệu tạm và dọn trong finally; không xuất token/connection string.

```powershell
dotnet build ../BE/Doosii.sln
dotnet run --project scripts/product-groups-smoke/product-groups-smoke.csproj --configuration CodexProductGroups
dotnet run --project scripts/product-groups-smoke/product-groups-smoke.csproj --configuration CodexProductGroups -- --migration
```

Mặc định smoke gọi `http://localhost:5242/api/`; có thể đặt `PRODUCT_GROUPS_TEST_URL` trỏ API phát triển khác. Chế độ migration tạo DB riêng tên Doosii_GroupMigration_GUID, thử Up/Down/Up, kiểm Product cũ/ảnh/giá/ID và snapshot, rồi chỉ xóa đúng DB tạm đó. Không chạy Down trên DB ứng dụng.

Smoke bao phủ giới hạn 2/30 và từ chối 1/31; dữ liệu lồng nhau; unknown fields; quyền/role/KYC/active; rollback create/update sau SQL; composite FK; retry tạo/sửa đồng thời và replay thao tác cũ sau thao tác mới; group/child version; danh sách thành viên rõ ràng; KEEP LOCKED/SOLD; detach; chặn DELETE; public counts/min/ẩn nhóm/ẩn món; cạnh tranh với escrow, sửa món đơn và publication; bảo toàn lịch sử đơn.

Kết quả ngày 16/10/2026: solution build 0 warning/0 error; 92 kiểm tra bài gộp SQL/HTTP đạt, gồm ngày giờ nhóm có hậu tố UTC `Z`; migration Up/Down/Up đạt trong DB tạm và model không có thay đổi chưa migrate. Hồi quy qua proxy FE: 20 kiểm tra CRUD sản phẩm đơn, 41 kiểm tra danh mục/chi tiết, 27 kiểm tra đơn/thanh toán đạt. Bước upload cloud được bỏ qua trong hồi quy CRUD vì không thay đổi uploader. Dữ liệu fixture và DB migration tạm đã được dọn. Backend chính đã khởi động lại trên 7117/5241.

Chưa hỗ trợ video mới, gắn Product đơn có sẵn vào nhóm, xóa/giải tán nhóm, mua cả nhóm, migration dữ liệu local hoặc đánh giá từng sản phẩm. Các lựa chọn này giữ nguyên phạm vi đã chốt ở 4.3.1.

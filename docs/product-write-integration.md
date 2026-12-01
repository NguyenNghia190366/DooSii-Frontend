# Bước 2: đăng và quản lý sản phẩm bằng Axios

Shopper đăng sản phẩm tại `/shop-management/products/new`, xem kho trong `/dashboard`, và sửa/ẩn/đăng lại tại `/shop-management/products/{id}`. Shop lấy từ `/stores/me`, danh mục lấy từ DB qua `/products/categories`. Dữ liệu API không ghi vào Zustand hay localStorage; tải lại trang đọc lại BE.

| API | Mục đích |
| --- | --- |
| `GET /api/products/mine?page=1&pageSize=12&state=...` | Kho riêng, lọc AVAILABLE/HIDDEN/LOCKED/SOLD; bỏ state lấy tất cả |
| `GET /api/products/{id}/manage` | Chi tiết dành cho chủ sở hữu, gồm sản phẩm đã ẩn |
| `POST /api/uploads/image?folder=products` | Upload JPG/PNG/WebP tối đa 5 MB |
| `POST /api/stores/{storeId}/products` | Đăng sản phẩm với `clientRequestId` để chống tạo trùng khi retry |
| `PUT /api/products/{id}` | Sửa toàn bộ nội dung và thứ tự ảnh, cần `version` mới nhất |
| `PATCH /api/products/{id}/publication` | `{isPublished, version}` để ẩn/đăng lại |

## Dữ liệu và quy tắc

- Mỗi Product là một món đồ; chưa mở số lượng nhiều, video hoặc đăng hàng loạt trong luồng API.
- Gallery từ 1 đến 5 ảnh. Ảnh bìa là ảnh đầu tiên; giữ URL ảnh cũ, chỉ upload tệp mới. Bảng size tùy chọn và mỗi khuyết điểm tối đa 5 ảnh riêng hoặc ảnh chọn từ gallery. Ảnh upload thành công được cache trong form để retry sau lỗi upload/save.
- `details` chứa brand, origin, material, colors, garmentType, condition, styleTagIds, measurements, sizeGuideUrl, hasDefects, defects (type/location/severity/note/imageUrls). BE lưu JSON có DTO và validation trong Product; response list/detail/manage đều trả các trường này. Sản phẩm cũ chưa có details giữ giá trị null, không suy đoán thông tin.
- Condition enum và conditionPercent được nhập/lưu độc lập. Không quy đổi tự động. ID style-tag được giữ ổn định; StyleTags vẫn chứa nhãn để tương thích luồng đọc cũ.
- `IsPublished` độc lập với trạng thái AVAILABLE/LOCKED/SOLD. Sản phẩm đã ẩn không nằm trong public inventory, public detail trả 404 và không thể đặt giữ.
- Chỉ owner của shop đang hoạt động, role Shopper và KYC APPROVED được ghi dữ liệu. LOCKED/SOLD không được sửa, ẩn/đăng lại hoặc xóa. Kho riêng vẫn hiện những sản phẩm này.
- `RowVersion` là SQL rowversion; DTO trả base64 `version`. Hai lần sửa cùng phiên bản chỉ một lần thành công; lần còn lại trả 409. Form giữ nháp khi lỗi, hủy chỉnh sửa rồi mở lại để lấy phiên bản mới.
- Product và gallery được lưu trong một transaction. Ghi sản phẩm khóa dòng bằng UPDLOCK/HOLDLOCK, kiểm tra lại trạng thái trong transaction; rowversion cũng bảo vệ cuộc đua với thao tác đặt giữ.
- Tạo mới khóa store và dùng index unique `(StoreId, ClientRequestId)` để hai lần gửi đồng thời không tạo hai sản phẩm. Sau một lần tạo đã thành công, thay đổi nội dung tiếp theo phải đi qua PUT.
- Request upload/save gắn sessionEpoch; đổi đăng nhập trong lúc upload không tiếp tục lưu vào tài khoản khác. Chuyển trang giữ dữ liệu đã lưu; nháp/cache upload chỉ nằm trong bộ nhớ form.

## Database và môi trường

Áp dụng EF migration trước khi chạy bản BE mới. Migration bổ sung DetailsJson, IsPublished (mặc định true cho sản phẩm cũ), ClientRequestId, RowVersion và các index. Không thay đổi connection string hay xóa dữ liệu hiện có.

Cloudinary hiện chưa được cấu hình ở môi trường local. API upload trả 503 `CLOUDINARY_NOT_CONFIGURED`; FE hiển thị lỗi và giữ form. Cần thiết lập các giá trị Cloudinary trên BE để đăng sản phẩm với ảnh mới chạy trọn luồng. Không đưa API secret vào FE. Không tự xóa ảnh cloud khi người dùng bỏ ảnh khỏi bài đăng vì ảnh có thể còn được tham chiếu.

DB local hiện có 0 danh mục sau khi dọn fixture. Cần bổ sung danh mục kinh doanh vào bảng store.Categories trước khi đăng sản phẩm thật; FE báo rõ khi danh mục trống, không tự tạo dữ liệu mẫu.

## Kiểm tra

```powershell
npm test
npm run build
npm run lint
dotnet build ../BE/Doosii.sln
dotnet run --project scripts/product-write-smoke/ProductWriteSmoke.csproj
```

Smoke test tạo riêng owner/shop/profile/category/products, gọi API qua proxy FE localhost:5173 và dọn bản ghi trong finally. Bao gồm idempotency đồng thời, metadata/ảnh, version conflict, owner permissions, inactive/KYC, hidden/public, reservation guard và LOCKED/SOLD. Nếu Cloudinary được cấu hình, kiểm thử upload thực và xóa đúng ảnh do test tạo; nếu chưa có, ghi rõ giới hạn 503. `--ui` giữ fixture tối đa 15 phút; tạo `.codex-tmp/product-write-ui.done` để dọn sớm.

Kết quả xác minh: 57 test FE qua; 20 kiểm tra ghi API/DB qua. Build FE và BE thành công; BE 0 warnings/0 errors, lint FE chỉ còn warnings ở các màn hình cũ. Trình duyệt đã kiểm tra kho thật, sửa tên/size/ảnh bìa, tải lại metadata và ẩn/đăng lại. Lỗi upload 503 hiển thị bằng tiếng Việt và giữ tệp/nội dung trong form. Fixture và tài khoản kiểm thử đã được dọn.

Mua hàng, giữ đồ qua FE, chat, đánh giá và các chỉ số kinh doanh chưa nối API trong bước này. Dashboard Shopper hiển thị kho thật và bỏ các số liệu kinh doanh mẫu.

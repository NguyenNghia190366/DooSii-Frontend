# B4 — Khám phá sản phẩm từ API

Home của khách và Dashboard của CasualUser/CasualSeller dùng chung `ProductCatalog`, lấy sản phẩm qua Axios. Thẻ mở `/product/:id` và shop `/shop/:id`; chi tiết nối tiếp checkout B3. Dashboard Shopper/Admin giữ luồng quản lý hiện có.

## API công khai

`GET /api/products` trả envelope `{ success, message, data, errors }`, với `data: { items, totalCount, page, pageSize, totalPages }`.

| Query | Quy tắc |
| --- | --- |
| `q` | Tên sản phẩm chứa từ khóa, trim, tối đa 100 ký tự; ký tự `%`, `_`, dấu nháy là ký tự thường. Phân biệt chữ/dấu theo collation SQL Server hiện có. |
| `categoryId` | ID danh mục DB dương; bỏ qua để lấy tất cả. |
| `minPrice`, `maxPrice` | Giá VND từ 0 đến 1.000.000.000.000; hai đầu inclusive; min ≤ max. |
| `sort` | `newest` (mặc định), `price-asc`, `price-desc`. |
| `page` | 1–1.000.000, mặc định 1. |
| `pageSize` | 1–24, mặc định 12; FE dùng 12. |

BE lọc trực tiếp ở SQL trước count và paging, dùng `AsNoTracking`, projection DTO công khai và cancellation token. Kết quả chỉ gồm AVAILABLE + IsPublished + Store.IsActive + owner Shopper + KYC APPROVED. Sắp xếp luôn có tie breaker ID để trang không trùng do bằng giá/thời gian. Trang vượt số trang trả items rỗng và tổng count để FE điều chỉnh về trang cuối. Tập dữ liệu có thể thay đổi giữa các request khi shop đăng/bán hàng.

Mỗi item trả ID, sellerId, tiêu đề, giá, size, conditionPercent, status, isPublished, createdAt, category, ảnh đã sắp xếp và store `{storeId,storeName}`; không trả entity owner/KYC/tài liệu định danh/version quản lý.

## Giao diện

- Tìm kiếm debounce 350 ms; submit tìm ngay. Axios nhận AbortSignal, request cũ bị hủy khi query đổi/unmount; kết quả cũ không ghi đè query mới.
- Tìm kiếm, danh mục, giá, sort, page lưu trên URL; thay filter reset về trang 1, tải lại/back khôi phục. Thay đổi tự động của từ khóa dùng replace history, chọn filter/trang dùng history bình thường.
- Khoảng giá nhập bằng form riêng, kiểm tra trước khi áp dụng. FE hỗ trợ 0 và tối đa 2 chữ số thập phân. Giá hiển thị theo định dạng VND; BE/checkout giữ giá trị gốc.
- Loading, lỗi/thử lại, kết quả rỗng, tổng count và phân trang. Không thay dữ liệu lỗi/rỗng bằng hàng mock. Danh mục được tải độc lập nên lỗi categories không chặn toàn bộ sản phẩm.
- Thẻ mở chi tiết để kiểm tra trạng thái/giá mới trước mua. Không đưa hàng API vào giỏ prototype. Bài pass trong các luồng prototype chưa được nhập vào catalog này.

## Danh mục tham chiếu

DAL `CategoryReferenceData.EnsureAsync` chạy sau migration khi BE khởi động, thêm 6 danh mục nếu slug chưa tồn tại: `top`, `bottom`, `outerwear`, `full-body`, `footwear`, `accessory`. Serializable + UPDLOCK/HOLDLOCK trên unique Slug chống tạo trùng lúc nhiều instance khởi động. Giữ tên/ID đã có, không tạo shop hay hàng mẫu. Đây là dữ liệu tham chiếu; không thay đổi model/schema nên không cần migration mới.

## Kiểm chứng

```powershell
npm test
npm run build
npm run lint
dotnet build ../BE/Doosii.sln --no-restore
dotnet run --project scripts/product-api-smoke/ProductSmoke.csproj
```

66 test FE (4 mới cho URL/filter/giá/Axios cancellation), 41 kiểm tra HTTP/SQL (17 regression + 24 catalog): tìm kiếm tiếng Việt, literal wildcard, các bộ lọc kết hợp trước paging, giá thập phân, sắp xếp/tie breaker, validation, public DTO, empty/out-of-range, ẩn/khóa/bán, shop inactive/banned/KYC pending và seed idempotent. Fixture tự xóa trong finally.

`--ui` tạo hàng và người mua kiểm thử tạm, lưu thông tin trong `.codex-tmp/product-ui.json`, đợi tối đa 10 phút hoặc marker `.codex-tmp/product-ui.done` rồi dọn toàn bộ fixture. Thử Home, tìm kiếm reset page, invalid range, sort/range, reload/back, card detail và Dashboard người mua bằng fixture này.

BE build 0 warnings/errors. FE lint còn warnings ở các trang prototype HoldManagement, Orders và Chat; build còn cảnh báo kích thước bundle hiện có.

Sau khi xóa fixture, DB có thể chưa có sản phẩm công khai: giao diện rỗng là kết quả thật. Shop cần hoạt động, KYC approved và hàng đã xuất bản. Upload ảnh vẫn cần Cloudinary cấu hình; thanh toán thực vẫn cần PayOS theo tài liệu B3.

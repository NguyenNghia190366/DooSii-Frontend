# Bước 1: đọc sản phẩm của shop bằng Axios

Luồng đăng/sửa và kho riêng đã được nối trong [bước 2](product-write-integration.md). Các mô tả phạm vi còn lại bên dưới ghi lại trạng thái khi hoàn tất bước 1.

## API và màn hình

| API | Nơi dùng |
| --- | --- |
| `GET /api/stores/{id}/products?page=1&pageSize=12&categoryId=...` | Tab sản phẩm ở `/shop/{id}` |
| `GET /api/products/{id}` | Trang chi tiết `/product/{id}` với ID số từ BE |
| `GET /api/products/categories` | Bộ lọc danh mục ở trang shop |

Các API trên public, không cần đăng nhập. Axios client chung gửi request đọc với `publicRequest: true` và AbortSignal. `productAdapter.js` chuẩn hóa hai DTO list/detail có tên ID khác nhau; giữ giá, size, conditionPercent, status, danh mục, shop và URL ảnh. StyleTags hỗ trợ JSON array và chuỗi phân tách bằng dấu phẩy. Không lưu sản phẩm BE vào Zustand/localStorage.

## Hành vi

- Trang shop mặc định mở tab sản phẩm, tải 12 món/trang. BE chỉ trả AVAILABLE và lọc danh mục trước khi đếm/phân trang. Đổi danh mục quay về trang 1; nếu số trang giảm sau khi tải lại thì về trang cuối hợp lệ.
- Danh mục lấy từ bảng Categories, giữ đúng ID/name/slug. Không tạo danh mục mẫu trong DB. Danh mục chưa có món trả danh sách rỗng; lỗi tải danh mục có nút thử lại và danh sách sản phẩm vẫn tải độc lập.
- Thứ tự sản phẩm `CreatedAt DESC, Id DESC` ổn định khi nhiều sản phẩm có cùng timestamp.
- Link từ card mở chi tiết API theo ID số. Tải lại trang vẫn đọc từ BE. Các ID local cũ dạng PROD_/PASS_/SHOP_PRODUCT_ và các productOverride dùng trong trang quản lý/bài chung giữ luồng hiện tại, không fallback từ một ID BE sang sản phẩm mẫu.
- Chi tiết hiển thị ảnh theo DisplayOrder, đổi thumbnail, giá, danh mục, size, tình trạng phần trăm, style-tag, mô tả, shop bán và link bản đồ. AVAILABLE/LOCKED/SOLD hiện đúng trạng thái.
- BE chỉ cho đọc inventory/detail của shop active có owner Shopper và KYC APPROVED, thống nhất với trang shop/bản đồ. Shop inactive, owner Banned, KYC chưa duyệt hoặc sản phẩm không tồn tại trả 404. Không trả thông tin xác minh cá nhân.
- Lỗi API có nút thử lại; ảnh URL lỗi có placeholder. Request cũ bị hủy khi đổi trang/bộ lọc/ID, tránh dữ liệu cũ ghi đè.

## Phạm vi còn lại

Đây là luồng đọc. Trang sản phẩm BE chưa nối mua hàng, đặt giữ, chat, đánh giá hoặc chỉnh sửa; không thực hiện các thao tác đó qua store mock. Trang chủ/tìm kiếm và luồng sản phẩm local hiện có chưa chuyển trong bước này.

DTO BE chưa có quantity, màu/chất liệu/thương hiệu, số đo hoặc khuyết điểm chi tiết. FE hiển thị đúng dữ liệu BE cung cấp; không suy ra tồn kho hay xác nhận không có khuyết điểm. Cần thống nhất thêm các trường này trước bước đăng/sửa sản phẩm.

Không có thay đổi schema/migration. Thêm API Categories và tham số categoryId vào endpoint inventory hiện có, giữ tương thích các client không truyền categoryId.

## Kiểm thử

- `npm test`: 52 tests qua, gồm chuẩn hóa list/detail, URL ảnh/thứ tự ảnh, phân biệt ID API/local, giữ status/giá và parse tags.
- FE build thành công; lint không có lỗi, còn warnings ở các màn hình cũ. BE build 0 lỗi/0 warnings.
- 17 kiểm tra HTTP/DB qua proxy FE: danh mục, phân trang 12+3, thứ tự ổn định, lọc trước phân trang, danh mục trống, chi tiết/ảnh/giá/size, LOCKED/SOLD, tham số sai, 404 và điều kiện hiển thị shop.
- Trình duyệt: trang 2 có 3 món; lọc danh mục có 14 món và trang 2 còn 2; danh mục trống hiển thị đúng; mở chi tiết, đổi ảnh và reload; LOCKED và 404. Fixture test được dọn sau kiểm thử.

Chạy lại smoke trên DB local/test khi FE ở localhost:5173 và BE đang chạy:

```powershell
dotnet run --project scripts/product-api-smoke/ProductSmoke.csproj
```

Script dùng DB cấu hình trong BE, tạo riêng owner/shop/profile/categories/products/images và xóa các bản ghi do nó tạo trong `finally`. Không upload ảnh ra dịch vụ ngoài. `--ui` giữ fixture tối đa 10 phút để kiểm tra trình duyệt; tạo `.codex-tmp/product-ui.done` để dọn sớm.

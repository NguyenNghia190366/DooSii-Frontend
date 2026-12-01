# Sửa thông tin shop — Bước 1

- Trang `/shop-management`: chủ shop chọn **Sửa thông tin shop**, chỉnh tên, mô tả, điện thoại liên hệ, giờ mở cửa, lưu hoặc hủy.
- Axios `PUT /api/stores/{id}` gửi đúng bốn trường `name`, `description`, `phone`, `openingHours`. Sau lưu, tải lại `/stores/me`; dữ liệu không lưu vào mock/local store.
- Tên bắt buộc, tối đa 200 ký tự; mô tả 2000; điện thoại tùy chọn 7–20 ký tự (chữ số và dấu + đầu chuỗi, khoảng trắng, dấu ngoặc, gạch ngang); giờ mở cửa là văn bản tối đa 500 ký tự. Các trường được trim; trường tùy chọn có thể xóa trắng.
- BE kiểm tra owner, validate trước khi ghi, trả StoreDto đầy đủ. DTO từ chối trường JSON ngoài danh sách cho phép, bao gồm address/latitude/longitude/ownerId. Không thay đổi StoreLocation hoặc tọa độ/địa chỉ Store.
- Không thay đổi entity/schema, không cần migration. Chưa triển khai yêu cầu đổi vị trí (bước 2–3).

## Kiểm tra

- FE production build, lint các file thay đổi; bộ test hiện có 103/103 pass.
- BE build 0 warning/error.
- `dotnet run --project scripts/shop-information-smoke/ShopInformationSmoke.csproj` (chạy từ FE): kiểm tra JSON chặn field vị trí/quyền sở hữu, service từ chối non-owner, lưu và đọc lại qua DB, giữ nguyên cả hai nguồn vị trí, dữ liệu sai, xóa trường tùy chọn. Fixture nằm trong transaction và rollback trong finally.
- Chưa kiểm tra thao tác trình duyệt end-to-end trong lượt triển khai này.

# Yêu cầu đổi vị trí shop — Bước 2

## Luồng người dùng

Từ `/shop-management` chọn **Yêu cầu đổi vị trí shop** để mở `/shop-management/address-change`. Màn hình tải shop và lịch sử riêng của chủ shop từ BE, không dùng danh sách shop/yêu cầu local. Chủ shop nhập địa chỉ mới (tối đa 500 ký tự), lý do (1000 ký tự), chọn điểm bằng click/kéo ghim hoặc nhập tọa độ hợp lệ. Các trường bắt buộc được trim và kiểm tra ở cả FE/BE.

Sau gửi, hiển thị yêu cầu PENDING với ảnh chụp dữ liệu vị trí hiện tại và vị trí đề xuất. Một shop chỉ có một yêu cầu đang chờ. Có xác nhận trước khi hủy; hủy đổi sang CANCELLED, giữ lịch sử và cho phép gửi yêu cầu mới. Tải lại trang vẫn đọc được yêu cầu đã lưu. Lịch sử phân trang 10 dòng; yêu cầu đang chờ hiển thị độc lập với trang lịch sử.

Luồng mới bỏ ảnh/video lưu trong trình duyệt và lịch chuyển sau 48 giờ của bản prototype. Phạm vi đã chốt không có upload hoặc hẹn giờ. Admin duyệt/từ chối và áp dụng vị trí thuộc bước 3, đã triển khai trong docs/shop-relocation-step3.md.

## API (JWT, chỉ chủ sở hữu shop)

- `GET /api/stores/{storeId}/relocation-requests?page=1&pageSize=10`: trả `{ items, pendingRequest, totalCount, page, pageSize }`. `page` từ 1 đến 100000; `pageSize` từ 1 đến 50.
- `POST /api/stores/{storeId}/relocation-requests`: body gồm `proposedAddress`, `proposedLatitude`, `proposedLongitude`, `reason`, `clientRequestId` (UUID khác rỗng). Chỉ shop hoạt động, chủ có role Shopper hiện tại trong DB và KYC APPROVED mới gửi được.
- `POST /api/stores/{storeId}/relocation-requests/{requestId}/cancel`: chỉ chuyển PENDING sang CANCELLED. Gửi lại thao tác hủy trả cùng kết quả; APPROVED/REJECTED trả 409.

Payload không nhận store owner, vị trí hiện tại, trạng thái, ngày duyệt hoặc lịch chuyển do client gửi. DTO từ chối trường lạ. Vị trí hiện tại được snapshot từ Store/StoreLocation ở server.

## DB và đồng thời

Migration `20261015171644_AddShopRelocationRequests` thêm bảng `store.ShopRelocationRequests`, FK Store (Restrict), unique `(StoreId, ClientRequestId)` và unique có filter PENDING trên StoreId; check trạng thái và khoảng tọa độ. Không thay đổi dữ liệu vị trí hiện có.

Create/cancel khóa hàng Store bằng UPDLOCK/HOLDLOCK trong transaction. Cùng UUID và cùng payload trả cùng bản ghi (kể cả bản ghi đã hủy), UUID cũ đổi payload trả 409. UUID khác khi đang PENDING trả 409. FE khóa nút khi gửi và giữ nguyên payload/UUID khi lỗi mạng hoặc 5xx để gửi lại an toàn. Reload mất draft/UUID trong bộ nhớ nhưng có thể kiểm tra lịch sử; ràng buộc PENDING vẫn chặn gửi trùng đang chờ.

Store.Address/Latitude/Longitude và StoreLocation không bị cập nhật trong bước 2. API shop công khai và bản đồ tiếp tục đọc vị trí hiện tại. Khi triển khai bước 3, thao tác duyệt phải dùng cùng thứ tự khóa hàng Store để phối hợp với hủy và kiểm tra trạng thái PENDING trong transaction.

## Xác minh

- FE build pass; lint các file thay đổi pass; 105/105 test (gồm validation tọa độ bắt buộc, payload chỉ trường cho phép, Axios private/cancellation/session epoch).
- BE build 0 warning/error; EF không có model change chưa migrate. Migration đã áp dụng local.
- `dotnet run --project scripts/shop-relocation-smoke/ShopRelocationSmoke.csproj`: 51 kiểm tra HTTP và DB. Gồm guest/non-owner/admin, stale role, KYC, validation/trường lạ, retry cùng UUID, chặn payload khác, gửi đồng thời cùng/khác UUID, xem PENDING ở trang lịch sử khác, hủy lặp, không hủy sau duyệt, giữ nguyên cả hai nguồn vị trí và tìm shop bằng map ở vị trí cũ. Fixture được dọn trong finally.
- Browser thật: đăng nhập fixture, chọn ghim/nhập tọa độ, gửi, reload vẫn PENDING, xác nhận hủy và form gửi mở lại. Ảnh kiểm tra: `.codex-tmp/shop-relocation-pending.png`.

Để chạy local, BE cần khởi động lại bản mới và áp dụng migration nếu máy chưa có (Program hiện đã gọi MigrateAsync lúc startup).

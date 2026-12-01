# 4.3.1 — Thiết kế BE cho bài gộp sản phẩm

Ngày chốt: 16/10/2026 (Asia/Saigon). Đây là bản thiết kế đã chốt ở 4.3.1. BE đã được triển khai trong [4.3.2](product-groups-step4-3-2.md); nối Axios và chuyển UI thuộc 4.3.3. Bản thân bước thiết kế không thay đổi runtime.

## 1. Phạm vi đã chốt

- Một bài gộp thuộc một shop, khởi tạo 2–30 Product mới. Mỗi món là một đơn vị hàng riêng, có Product.Id, giá, ảnh, mô tả và trạng thái AVAILABLE/LOCKED/SOLD độc lập.
- Bài gộp là cách tổ chức nội dung, không phải combo, giỏ hàng hoặc một sản phẩm chứa nhiều số lượng. Chọn món nào thì quote/checkout/escrow món đó bằng API hiện có. Không thêm cọc/giữ hàng local.
- Giữ tiêu đề chung 1–120 ký tự và mô tả chung 1–2000 ký tự như form hiện tại; trim trước khi kiểm tra. Ảnh chung 1–30 URL theo thứ tự, ảnh đầu là ảnh bìa bài.
- Mỗi Product dùng ProductWriteRequest hiện có: 1–5 ảnh, category, title, description, decimal price, size, conditionPercent, styleTags, details (màu, số đo, khuyết điểm, bảng size...). Không thêm quantity; không biến quantity=0 từ FE cũ thành SOLD.
- Chỉ ảnh JPG/PNG/WebP qua upload API hiện có, tối đa 5 MB/tệp. Bỏ video mới khỏi form bài gộp ở MVP này. Không lấy Blob hoặc ID file IndexedDB làm URL đã đăng.
- Không tự chuyển bài/sản phẩm/đơn local cũ sang dữ liệu BE. ID bài local không được ánh xạ sang ID số của BE.
- Chưa hỗ trợ thêm một Product có sẵn từ ngoài bài, chuyển món giữa hai bài, xóa hẳn bài, mua cả bài, upload video hoặc đánh giá sản phẩm BE.

## 2. Entity và ràng buộc

### store.ProductGroups (mới)

| Field | Kiểu / ràng buộc |
| --- | --- |
| Id | int identity, PK |
| StoreId | int, FK Stores, không cho đổi shop của bài |
| Title | nvarchar(120), bắt buộc |
| Description | nvarchar(2000), bắt buộc |
| IsPublished | bit, mặc định true khi đăng mới |
| CreatedAt / UpdatedAt | datetime2 UTC / nullable |
| RowVersion | SQL rowversion; DTO trả Base64 version |

Index (StoreId, CreatedAt, Id) phục vụ danh sách. FK Store dùng Restrict để không xóa dây chuyền bài/món/lịch sử ngoài ý muốn.

### store.ProductGroupImages (mới)

Id int PK; ProductGroupId int FK (Restrict); ImageUrl nvarchar(1000); DisplayOrder int >=0. Index (ProductGroupId, DisplayOrder, Id). Xóa/thay dòng ảnh nhóm không xóa asset cloud hoặc ProductImage của món. Không có API hard delete nhóm trong phạm vi này.

URL dùng cùng quy tắc URL ảnh ProductWriteRequest hiện tại (HTTP/HTTPS, tối đa 1000 ký tự); ảnh upload mới từ FE dùng secureUrl HTTPS. SharedImageUrls phải là danh sách 1–30 URL không trùng sau trim. Không download ảnh từ URL tại BE. Cơ chế quản lý quyền sở hữu/xóa asset cloud không được suy đoán từ publicId.

### store.Products (bổ sung, không thay ID)

- ProductGroupId int? và GroupPosition int?. Cả hai null cho sản phẩm đơn; nếu có nhóm thì vị trí >=0.
- Navigation ProductGroup và collection ProductGroup.Products. Index (ProductGroupId, GroupPosition, Id), không cần unique position để việc đổi thứ tự không gặp xung đột cập nhật tạm thời. BLL chuẩn hóa thứ tự 0..n-1 khi lưu bài.
- Composite FK (ProductGroupId, StoreId) → ProductGroups (Id, StoreId), với alternate key (Id, StoreId), để DB cũng chặn gắn món khác shop. OnDelete Restrict. Check constraint đảm bảo groupId/position cùng null hoặc cùng có giá trị hợp lệ.
- Giữ nguyên CategoryId, ProductImage, DetailsJson, IsPublished, ReservedOrderId, RowVersion và quan hệ OrderItem. Không có stock/quantity mới.
- ProductGroupId/GroupPosition không nhận trong DTO tạo/sửa sản phẩm đơn. Chỉ ProductGroupService được đổi thành viên/thứ tự. Cập nhật tên/giá/ảnh của từng món bằng API Product hiện có vẫn được giữ, theo Product.Version và điều kiện AVAILABLE.

### store.ProductGroupMutations (mới, biên nhận retry)

Id bigint PK; StoreId int; ProductGroupId int; ClientRequestId uniqueidentifier; Operation nvarchar(10) CREATE/UPDATE; PayloadHash char(64); CreatedAt UTC. Composite FK group/store như Products; index unique (StoreId, ClientRequestId), check Operation.

Bảng này chỉ ghi nhận thao tác đồng bộ, không phải queue/outbox. Cần lưu biên nhận vì một lần sửa bài có thể thêm Product mới: retry sau timeout hoặc sau một lần sửa khác không được tạo lại món. Mã tạo bài cũng được lưu tại đây thay vì lặp thêm ClientRequestId riêng trên ProductGroup. Không purge biên nhận trong MVP.

ClientItemId của món mới là GUID khác rỗng, map vào Product.ClientRequestId hiện có (đã unique theo StoreId). Không dùng URL ảnh, vị trí mảng hoặc ID file để định danh món. Một ClientItemId đã dùng bởi Product khác sẽ trả 409, không ngầm đưa món đó vào bài mới.

Ràng buộc 2–30 thành viên được kiểm trong transaction tại BLL; SQL CHECK không đếm được các dòng Product. DELETE Product đang thuộc nhóm bị chặn 409: phải gỡ quan hệ hợp lệ trước. Đây là điểm phải cập nhật ở ProductService để không có đường vòng phá số thành viên.

## 3. Quyền và trạng thái

- Đọc quản lý: JWT của chủ sở hữu shop; có thể xem bài của chính mình khi shop tạm ngừng hoạt động.
- Tạo/sửa: kiểm tra owner, role Shopper hiện tại trong DB, MerchantProfile KYC APPROVED và Store.IsActive. Không tin ownerId/role/shop lấy từ local hoặc request body.
- Công khai: chỉ shop active, owner Shopper/KYC APPROVED và nhóm IsPublished=true. Không lộ sản phẩm IsPublished=false.
- Danh sách khám phá nhóm chỉ lấy bài có ít nhất một món AVAILABLE và published. Chi tiết một bài vẫn xem được nếu còn ít nhất một món published, kể cả tất cả đã LOCKED/SOLD; FE hiển thị trạng thái và không bật Mua cho món không AVAILABLE. Bài không còn món published trả 404.
- Ẩn bài chỉ ẩn trang nhóm. Các món giữ trạng thái hiển thị riêng và vẫn có thể bán qua trang món. FE phải ghi rõ điều này, không gọi thao tác đó là ẩn toàn bộ sản phẩm.
- Tạo mới là đăng ngay: nhóm published=true, các món mới AVAILABLE/published=true như CreateProduct hiện tại. Không có chế độ lưu nháp ở API tạo nhóm. Muốn ẩn bài sau đó dùng cập nhật nhóm; muốn ẩn món dùng API publication hiện có.

## 4. Endpoint

Tất cả response dùng envelope success/message/data/errors. Ngày giờ UTC, version Base64. Không thay contract order/quote/payment đang chạy.

| Method | Path (tiền tố /api) | Quyền / tác dụng |
| --- | --- | --- |
| POST | /stores/{storeId}/product-groups | Chủ shop; tạo cả nhóm và 2–30 món trong một transaction; 201 lần đầu, 200 khi replay |
| GET | /stores/{storeId}/product-groups?page=1&pageSize=12 | Public; danh sách nhóm còn món đang bán |
| GET | /product-groups/{groupId} | Public; bài, ảnh chung và các món published theo thứ tự |
| GET | /product-groups/mine?page=1&pageSize=10 | Chủ shop; danh sách riêng, gồm bài ẩn/hết hàng |
| GET | /product-groups/{groupId}/manage | Chủ shop; toàn bộ bài/món, version và khả năng chỉnh sửa |
| PUT | /product-groups/{groupId} | Chủ shop; cập nhật nguyên tử nội dung/thành viên/món; version + ClientRequestId bắt buộc |

GET phân trang: page 1–100000, pageSize 1–24. Thứ tự mới nhất CreatedAt desc, Id desc; response { items, totalCount, page, pageSize, totalPages }. GET riêng tư và response ghi dùng Cache-Control: no-store. Route groupId dùng :int để không trùng /mine.

### CreateProductGroupRequest

- clientRequestId: GUID khác rỗng, bắt buộc.
- title, description, sharedImageUrls: theo giới hạn mục 1–2.
- items: mảng 2–30 phần tử theo thứ tự; mỗi phần tử { clientItemId: GUID khác rỗng, product: ProductWriteRequest }. ClientItemId không trùng trong body.
- Không nhận productId cho món mới, StoreId/ownerId từ body, status, reservedOrderId, quantity hoặc isPublished của món. Thông tin shop lấy từ route, quyền lấy từ JWT + DB.

### UpdateProductGroupRequest

- clientRequestId, version (Group.RowVersion), title, description, sharedImageUrls, isPublished (trạng thái của nhóm).
- items: danh sách thành viên cuối cùng theo thứ tự, tổng 2–30, gồm một trong ba dạng:
  - KEEP: { operation: "KEEP", productId }. Giữ nguyên trường kinh doanh, ảnh, status và publication của món; chỉ có thể thay thứ tự hiển thị. Không yêu cầu version món cho thao tác KEEP.
  - UPDATE: { operation: "UPDATE", productId, version, product: ProductWriteRequest }. Bắt buộc version món và AVAILABLE, ReservedOrderId=null; giữ Product.Id và mọi liên kết đơn.
  - NEW: { operation: "NEW", clientItemId, product: ProductWriteRequest }. Tạo thêm món mới; không gắn Product có sẵn từ ngoài nhóm. Món mới AVAILABLE/published=true, kể cả nhóm đang ẩn; UI phải nói rõ hành vi này.
- removedItems: [{ productId, version }]. Chỉ gỡ món AVAILABLE, ReservedOrderId=null, cùng shop và đang thuộc nhóm. Gỡ là ProductGroupId/GroupPosition=null; không xóa Product, ảnh hoặc OrderItem. Giữ IsPublished của món, nên món có thể tiếp tục bán độc lập.
- Hợp của KEEP/UPDATE/removedItems phải bằng toàn bộ thành viên hiện tại, mỗi ID đúng một lần; không coi việc thiếu ID trong body là lệnh xóa. NEW không mang productId, KEEP không nhận product/version, UPDATE không nhận clientItemId. Server từ chối trường/dạng mâu thuẫn.
- LOCKED/SOLD chỉ được KEEP, không đổi tên/giá/ảnh/status/publication qua PUT nhóm và không tháo khỏi nhóm. Có thể sắp xếp vị trí vì đây là metadata hiển thị; RowVersion Product có thể đổi, quote cũ cần tải lại, nhưng không đổi dữ liệu tiền/trạng thái/ID.
- Số thành viên lưu vẫn phải >=2 kể cả món đã bán. Không tháo tất cả hoặc còn một món trong MVP; có thể ẩn bài, từng món vẫn có trang riêng. Chưa có thao tác giải thể bài.
- Product.Version kiểm riêng cho UPDATE/REMOVE. Group.Version bảo vệ nội dung chung/thành viên/thứ tự; không thay thế version từng món. Sửa riêng một món không cần làm đổi Group.Version.

DTO mới dùng allowlist và JsonUnmappedMemberHandling.Disallow. Product lồng trong request dùng GroupProductWriteRequest kế thừa ProductWriteRequest và gắn Disallow trên kiểu mới; không đổi semantics nhận JSON của API sản phẩm đơn hiện có. Validator ở cả API và BLL phải kiểm DataAnnotations, custom validation và nested ProductListingDetails; không chỉ trông chờ model binding. Không thắt dữ liệu cũ ở thao tác KEEP. Category phải tồn tại; giữ nguyên quy tắc ProductWriteRequest/giá/ảnh hiện có.

## 5. Response

- ProductGroupSummaryDto: id, storeId, title, coverImageUrl, availableCount, visibleProductCount, minAvailablePrice (null nếu không có món khả dụng), createdAt, updatedAt. Public chỉ tính số/giá từ món published được phép hiển thị.
- ProductGroupPublicDto: thông tin nhóm, sharedImages [{ id, imageUrl, displayOrder }], store public summary và products dùng public Product DTO (id, trạng thái, giá, ảnh, category/details...), theo GroupPosition. Không có receipt, ClientItemId hoặc dữ liệu owner riêng tư.
- ProductGroupManageDto: thêm isPublished, version nhóm và toàn bộ món, mỗi món có productId, clientItemId nếu có, groupPosition, Product.Version, status, isPublished, canEdit/canDetach. Trả rõ món bị khóa để FE gửi KEEP.
- Create/Update trả data: { group: ProductGroupManageDto, replayed: boolean }. Lần đầu replayed=false; replay trả trạng thái nhóm hiện tại, không cố khôi phục nội dung cũ.
- ProductDto, ProductDetailDto, ProductCatalogItemDto bổ sung nullable productGroupId. Owner DTO luôn trả quan hệ thật; public chỉ trả link nhóm nếu nhóm cũng public. Nhóm ẩn không làm món đang bán bị mất khỏi catalog.

Danh mục sản phẩm hiện tại tiếp tục hiển thị từng món, không gộp lại làm thay đổi phân trang. FE thêm mục bài nhiều món ở shop và liên kết “Thuộc bài đăng…” trên trang món; không trộn hai danh sách đã phân trang rồi tự suy ra totalCount.

## 6. Transaction, retry và khóa đồng thời

### Tạo nhóm

Trong transaction: khóa Store (UPDLOCK/HOLDLOCK), kiểm quyền/điều kiện hiện tại, tra receipt; nếu chưa có thì validate toàn bộ body, category, GUID và ảnh, tạo nhóm/ảnh/Products/ProductImages/receipt. Chỉ commit khi tất cả thành công. Có thể SaveChanges nhiều lần để lấy ID nhưng phải trong cùng transaction. Không gọi vòng lặp CreateProductAsync vì phương thức đó tự mở transaction và có semantics retry khác.

### Sửa nhóm

Code hiện tại OrderService.PurchasableAsync khóa Product trước rồi mới giữ khóa đọc Store/Owner/Profile. Vì vậy không dùng thứ tự Store→Products khi sửa bài có món tồn tại.

1. Đọc trước ID shop/nhóm/thành viên để xác định tập khóa; precheck quyền sở hữu. Chưa thực hiện ghi, không giữ range lock dài ở lần đọc này.
2. Mở transaction, khóa các Product hiện có liên quan theo Product.Id tăng dần, sau đó Store, sau đó ProductGroup. Làm mới dữ liệu dưới khóa; không tin entity đã tracked từ lần đọc trước.
3. Kiểm quyền, receipt và version. Nếu tập thành viên đổi trong lúc đợi khóa thì rollback 409 để tải lại, không lấy thêm khóa Product ngoài thứ tự ở cuối transaction.
4. Kiểm toàn bộ UPDATE/REMOVE/KEEP/NEW, điều kiện LOCKED/SOLD và version, rồi mới Apply. Tăng UpdatedAt nhóm để RowVersion nhóm đổi khi PUT thành công, kể cả PUT chỉ sửa nội dung món.
5. Lưu thay đổi và receipt cùng transaction. Không lấy khóa Orders hoặc sửa OrderItem trong luồng này. Không gọi UpdateProductAsync có transaction riêng.

Giữ nguyên thứ tự khóa của các API đơn và Product đang hoạt động; kiểm thử cuộc đua với quote/create-escrow/publication/edit. SQL deadlock 1205 hoặc optimistic conflict chuyển thành 409, rollback và hướng dẫn tải lại; không retry bằng UUID/payload mới một cách âm thầm. Đây là yêu cầu thiết kế phải xác nhận bằng test SQL thật khi làm 4.3.2, không phải khẳng định hiện tại đã kiểm chứng.

### Biên nhận idempotency

- Khóa unique (StoreId, ClientRequestId) dùng chung CREATE/UPDATE. PayloadHash SHA-256 của DTO đã chuẩn hóa: kind, route store/group ID, trường nghiệp vụ, thứ tự mảng, expected versions và ClientItemId; bỏ chính clientRequestId và timestamp sinh ở server. Canonicalize decimal/optional string theo quy tắc xác định.
- Kiểm receipt sau kiểm quyền, trước việc reject expectedVersion cũ. Cùng mã + đúng operation/group + cùng hash: trả group hiện tại, replayed=true, không ghi lại món hoặc giá cũ.
- Cùng mã nhưng nội dung/route/kind khác: 409 IDEMPOTENCY_CONFLICT. Cùng key gửi đồng thời chỉ một transaction tạo receipt và dữ liệu; unique index là chốt cuối.
- Receipt cũ sau các lần sửa mới vẫn không được áp dụng lại. Không dùng chỉ LastRequestId trên nhóm vì sẽ mất thông tin retry của các lần trước.
- Upload cloud nằm ngoài DB transaction. FE giữ cache URL đã upload; chỉ gửi POST/PUT khi đủ URL. Sau khi bắt đầu gửi, giữ cùng UUID/body để retry nếu timeout/5xx, không sửa body rồi dùng key cũ.
- FE có thể lưu pending intent đã có đủ URL ở sessionStorage theo user/store/group (không token, không Blob) để sống qua reload; đây chỉ là draft/retry, không phải nguồn dữ liệu bài đã đăng. Xóa intent khi xác nhận thành công hoặc logout; kiểm session epoch trước/sau upload và trước khi gửi. Không phục hồi intent của tài khoản khác.

## 7. Mã lỗi và phụ thuộc ProductService

- 400 VALIDATION_ERROR: trường lạ, mảng/ảnh/URL/GUID/version sai định dạng, loại operation mâu thuẫn, quantity/status/ownerId bị gửi vào body.
- 401: chưa đăng nhập. 403 NOT_OWNER/STORE_INELIGIBLE: không phải chủ shop hoặc shop không đủ điều kiện ghi.
- 404: không có bài hoặc bài không được phép xem công khai.
- 409: GROUP_VERSION_CONFLICT, PRODUCT_VERSION_CONFLICT, PRODUCT_NOT_EDITABLE, MEMBERSHIP_CHANGED, IDEMPOTENCY_CONFLICT, GROUP_MEMBER_DELETE_BLOCKED hoặc xung đột đồng thời. FE tải lại, không fallback local.
- 500: lỗi không dự kiến; không lộ SQL. FE coi kết quả gửi chưa xác định và dùng lại intent/UUID để kiểm tra/retry.

Tách validation/apply/mapping dùng chung từ ProductService thành helper/BLL component (ProductWriteRules), không sao chép lệch rule vào group service. ProductService vẫn sở hữu transaction của API sản phẩm đơn. ProductGroupService tự sở hữu transaction nhóm và dùng phần rule không tự commit. Chặn DELETE Product còn thuộc nhóm; giữ API publication từng món và các guard hiện có. Các query/public DTO thêm group ID nhưng không mở rộng quyền hiển thị.

## 8. Migration và triển khai 4.3.2

- Thêm 3 bảng ProductGroups/ProductGroupImages/ProductGroupMutations, 2 cột nullable vào Products, FK/index/check/rowversion như trên. Không sửa IDs hoặc chuyển dữ liệu local. Product hiện có vẫn groupId=null.
- Không thay Orders, OrderItems, EscrowTransactions, giá/phí hoặc data thanh toán. Không đổi connection string, isolation setting toàn DB, đưa queue/microservice hoặc thư viện mới vào.
- Đọc migration Up/Down trước khi áp dụng; xác nhận chỉ bổ sung schema cần thiết, EF snapshot khớp và build không warning/error. Down không tự xóa group có dữ liệu thật trong quá trình vận hành.
- Viết IProductGroupService/ProductGroupService và controller theo 3 tầng API/BLL/DAL hiện có. Không cần thay controller Admin.
- 4.3.2 hoàn tất BE trước. 4.3.3 mới nối Axios, form CreateShopBatch/EditShopBatch, ShopBatchDetail, lựa chọn đăng đơn/nhiều món và badge/liên kết nhóm trong Product/owner view. Các ID local cũ hiển thị thông báo, không tự map sang bài BE.

## 9. Kiểm tra bắt buộc khi triển khai

1. Chủ shop hợp lệ tạo 2/30 món; 1/31 món bị từ chối; đầy đủ metadata/ảnh reload đúng; mỗi món có ID riêng và checkout theo chính ID đó.
2. Guest/người khác/Shopper chưa KYC/shop inactive không được ghi; không gắn món của shop/bài khác; composite FK thực sự bảo vệ quan hệ.
3. Một món/ảnh/category không hợp lệ hoặc lỗi SaveChanges sau SQL ghi phải rollback toàn bộ group, Product, ảnh và receipt; không còn bài một phần.
4. Retry CREATE/UPDATE sau timeout, cùng mã gửi đồng thời, khác body, và retry cũ sau cập nhật mới: không nhân đôi/ghi đè lùi; trả đúng replay/conflict.
5. UPDATE giữ ID và đơn cũ; KEEP LOCKED/SOLD không thay trường kinh doanh; UPDATE/REMOVE LOCKED/SOLD bị chặn. Gỡ AVAILABLE chỉ đổi quan hệ, không xóa món/ảnh/đơn.
6. Hai admin không liên quan; hai phiên của chủ shop sửa cùng group version thì một bên conflict. Sửa giá riêng một món cạnh tranh PUT nhóm phải kiểm Product.Version; KEEP không ghi đè giá mới.
7. Mua món trong lúc sửa nhóm: một kết quả nhất quán, quote cũ cần tải lại khi version đổi; không bán cả bài, không deadlock không xử lý hoặc món có order bị sửa giá ngầm.
8. DELETE trực tiếp member không phá nhóm 2–30; publication vẫn chỉ tác động món được chọn; ẩn nhóm không ẩn tất cả món.
9. Public list/detail không lộ món ẩn, giá/tổng từ món ẩn, bài private hoặc shop mất điều kiện; LOCKED/SOLD vẫn hiện đúng trạng thái trong detail theo policy Product hiện tại.
10. Sản phẩm đơn, catalog, map, chat, order/payment và review shop hiện có không bị regress. Tệp cloud đã upload không bị xóa khi rollback DB; retry dùng lại URL thành công.

Kết quả 4.3.1: đã chốt mô hình, payload, response, endpoint và điều kiện triển khai; chưa có migration/code runtime mới và chưa chạy các kiểm tra BE ở mục 9.

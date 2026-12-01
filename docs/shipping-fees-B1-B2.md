# B1/B2 — Phí ship theo shop và chốt giá trước thanh toán

Ngày 07/11/2026. Áp dụng cho checkout sản phẩm shop, cả PAYOS và COD. PASS COD giữ hợp đồng/phí hiện có; giữ đồ rồi nhận tại shop không thu phí ship từ cấu hình này.

## B1 — Cấu hình của shop

- Quản lý shop → Cấu hình giao hàng: bật/tắt nhận đơn giao tận nơi, tỉnh/thành gửi, địa chỉ gửi chi tiết, phí cùng tỉnh và khác tỉnh.
- Phí là tiền nguyên từ 0 đến 1.000.000đ. 0đ là miễn ship. Không mặc định gán phí mới cho shop cũ; chưa cấu hình/bị tắt thì không nhận đơn giao mới.
- Chỉ chủ shop có role Shopper hiện tại được đọc/ghi cấu hình. Save dùng rowversion để chặn ghi đè cấu hình cũ, khóa Store để đồng bộ với tạo đơn.
- Địa chỉ gửi là địa chỉ lấy hàng riêng, không tự sửa vị trí shop trên bản đồ hoặc bỏ qua quy trình duyệt đổi địa chỉ shop.
- Shop trả cước cho hãng và chịu chênh lệch với phí đã niêm yết; không thu thêm ship ngoài tổng tiền đơn khi giao.
- Danh mục dùng chung tại BE gồm 34 mã tỉnh/thành, giữ số 0 đầu. Nguồn dữ liệu: [Quyết định 19/2025/QĐ-TTg](https://chinhphu.vn/?classid=1&docid=214409&orggroupid=3&pageid=27160), [bảng mã](https://xaydungchinhsach.chinhphu.vn/bang-danh-muc-va-ma-so-cua-34-tinh-thanh-moi-cac-don-vi-hanh-chinh-cap-xa-moi-11925070418263625.htm). Không tự suy ra tỉnh từ địa chỉ chữ hoặc ánh xạ mã cũ sang tỉnh mới.

## B2 — Báo giá và tạo đơn

1. Checkout tải sản phẩm, yêu cầu chọn tỉnh nhận từ cùng danh mục với shop. Địa chỉ chi tiết phải ghi số nhà/đường/phường xã; không chỉ ghi tỉnh.
2. Khi tỉnh nhận thay đổi, FE hủy/loại kết quả cũ, ẩn tổng chưa đủ dữ liệu và khóa nút đặt trong khi chờ. Form nhận hàng vẫn hiển thị nếu báo giá lỗi để sửa địa chỉ/tải lại.
3. BE lấy cấu hình shop, so sánh chính xác mã tỉnh. Cùng mã dùng SameProvinceFee, khác dùng OtherProvinceFee. Không có API hãng hoặc tính khoảng cách.
4. Báo giá trả ShippingReady, ShippingConfigured, thông tin nơi gửi/nhận và ShippingQuoteVersion gắn phiên bản cấu hình, sản phẩm, tỉnh nhận, tổng tiền. Khi chưa chọn tỉnh, dữ liệu chỉ là preview, không phải giá đủ điều kiện đặt hàng.
5. Tạo đơn yêu cầu ReceiverProvinceCode, ShippingQuoteVersion, ExpectedTotalAmount. BE tính lại dưới transaction/khóa sản phẩm và shop, so sánh báo giá/tổng khách đã xem; phí/địa chỉ/config thay đổi trả 409. FE không gửi shippingFee để quyết định giá.
6. PAYOS: giá hàng + ship + phí ký quỹ 2,5% làm tròn hiện có. COD: giá hàng + ship, không phí ký quỹ. ShippingQuoteVersion lấy từ báo giá chung; ExpectedTotalAmount phản ánh hình thức đã chọn.
7. Order lưu snapshot tỉnh/tên/địa chỉ gửi, tỉnh/tên nhận, địa chỉ nhận, phí và tổng. Đổi cấu hình không ảnh hưởng đơn cũ hoặc QR PayOS được tạo từ tổng đã chốt.
8. Retry cùng ClientRequestId và cùng nội dung trả đúng đơn cũ kể cả cấu hình đã đổi/tắt. Dùng lại ID với người nhận/địa chỉ/tỉnh/hình thức/báo giá/tổng khác bị từ chối. FE giữ ID khi retry cùng nội dung và đổi ID khi nội dung thay đổi.

Các API:

| Route | Mục đích |
|---|---|
| GET /api/shipping/provinces | Danh mục công khai |
| GET /api/shipping/stores/{storeId} | Chủ shop đọc cấu hình |
| PUT /api/shipping/stores/{storeId} | Chủ shop lưu cấu hình kèm version |
| GET /api/Orders/quote/{productId}?receiverProvinceCode=79 | Báo giá do BE tính |
| POST /api/Orders/create-escrow | Kiểm giá lại và tạo đơn PAYOS/COD |

## Kiểm chứng

- 22 kiểm tra phí ship trên SQL DB DoosiiShippingFeeTest_GUID riêng, tự xóa: quyền, mã tỉnh, phí hợp lệ, cấu hình trống, cùng/khác tỉnh, phí 0, sửa tổng/tỉnh, config thay đổi, snapshot và retry.
- 79 kiểm tra thanh toán hồi quy, gồm 39 HTTP/JWT/validation/controller (thêm API cấu hình, danh mục và tạo đơn theo hợp đồng mới).
- 37 kiểm tra migration/nguồn sản phẩm/snapshot/rollback và 220 kiểm tra HTTP/SQL giữ đồ tại shop đều đạt. Fixtures được cập nhật hợp đồng mới, không nới yêu cầu BE để giữ test cũ.
- FE 157 tests, lint và build đạt. SSR xác nhận form hai phí, tỉnh có mã 01, miễn ship 0 và checkout chưa có báo giá khóa đặt hàng. Chưa kiểm tra tương tác trình duyệt; build còn cảnh báo bundle lớn hiện có.
- BE build 0 warnings/errors; model khớp migration được xác nhận trong DB thử. Không gọi hãng, chuyển tiền hoặc ghi đơn thành công giả lên DoosiiDb.

Chạy từ BE:

```powershell
dotnet build tests/Doosii.ShippingFeeChecks --no-restore -p:OutputPath=D:/Summer26/EXE101/CheckPoint3MVP/BE/.build-part7/shipping-fees-checks/
dotnet .build-part7/shipping-fees-checks/Doosii.ShippingFeeChecks.dll
```

## Cập nhật local

- Migration `20261107090009_AddStoreShippingSettings`: bảng store.StoreShippingSettings và 6 cột snapshot nullable trên Orders. Đơn cũ giữ nguyên tiền/địa chỉ, không đoán tỉnh cho dữ liệu chữ cũ.
- Backup COPY_ONLY/CHECKSUM + RESTORE VERIFYONLY thành công trước cập nhật; đường dẫn tại BE/.build-part7/backups/latest-shipping-fees-backup.txt.
- BE chạy từ BE/.build-part7/shipping-fees-live trên HTTPS 7117, tiếp tục ép PayOSPayouts__Enabled=false. Không thay appsettings, token hoặc connection string của người dùng.
- Sau cập nhật, chủ shop tự điền cấu hình tại FE /shop-management trước khi mở đặt hàng giao tận nơi. Không tự bật giao hàng hoặc đặt mức cước thay shop.

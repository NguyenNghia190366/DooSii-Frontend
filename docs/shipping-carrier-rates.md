# Phí ship riêng theo đơn vị vận chuyển — 07/11/2026

Mở rộng cấu hình B1/B2 tại `/shop-management`. Mỗi shop có danh sách bảng phí theo hãng: GHN, GHTK, Viettel Post, Vietnam Post, J&T, SPX, BEST hoặc Shop tự sắp xếp vận chuyển. Đây là danh sách lựa chọn cho giá shop niêm yết, không khẳng định shop có tài khoản/hợp đồng hay tự kết nối API hãng.

- Mỗi hãng có phí cùng tỉnh, khác tỉnh và công tắc cho phép khách chọn. Cho phép thêm/xóa bảng phí, không trùng mã hãng. Khi giao hàng bật phải có ít nhất một hãng bật. Phí vẫn là tiền nguyên 0–1.000.000đ.
- Các hãng dùng chung tỉnh/địa chỉ gửi của cấu hình shop. Nếu cần địa chỉ lấy hàng khác nhau cho mỗi hãng thì cần mở rộng thêm.
- FE gửi `carriers: [{code, enabled, sameProvinceFee, otherProvinceFee}]` cùng provinceCode/senderAddress/enabled/version. BE xác thực toàn bộ trước ghi transaction và tăng rowversion khi thay đổi. Client cũ không gửi carriers bị từ chối khi cấu hình đã chuyển sang nhiều hãng để tránh xóa nhầm danh sách.
- Cấu hình cũ chưa có carriers được đọc thành một lựa chọn SHOP, giữ nguyên hai mức phí cũ, không tự gán cho GHN/GHTK. Các cột phí cũ giữ lại phục vụ tương thích và không được dùng báo giá khi danh sách hãng đã được lưu.
- Checkout chọn tỉnh nhận và hãng. Nếu chỉ một hãng bật thì tự chọn; nhiều hãng thì khách phải chọn rõ. Từng lựa chọn hiển thị phí tương ứng tỉnh nhận. Trong khi tải giá mới không được tạo đơn bằng báo giá cũ.
- API quote bổ sung query `shippingOptionCode`; response có `shippingOptions`, `shippingOptionCode`, `shippingOptionName`. ShippingQuoteVersion gắn cả mã hãng, phiên bản cấu hình và tổng tiền. Không được dùng giá GHN để tạo đơn GHTK, kể cả tự sửa expectedTotalAmount.
- Tạo đơn lưu ShippingOptionCode/ShippingOptionName cùng snapshot phí/địa chỉ. Retry giữ hãng và báo giá cũ; thay hãng cần báo giá và request ID mới. Xóa/tắt hãng sau đó không đổi đơn đã tạo. Chi tiết đơn hiển thị hãng được chọn khi đặt, tách với hãng/mã vận đơn thực tế do shop khai báo lúc gửi; chưa tự tạo vận đơn.
- PASS COD và giữ đồ nhận tại shop giữ nguyên luồng hiện có.

## Kiểm chứng và local

- 32 kiểm tra SQL phí ship, gồm 10 ca mới cho nhiều hãng, phí khác nhau/cùng-khác tỉnh, thiếu lựa chọn, hãng sai/bị tắt, đổi hãng khi tạo đơn, snapshot, retry và trùng hãng.
- 79 kiểm tra thanh toán/API hồi quy đạt, trong đó 39 HTTP/JWT/model binding. DB thử tách riêng, tự xóa, không gọi hãng hoặc chuyển tiền thật.
- FE 158 tests, lint/build và kiểm tra render SSR đạt. Chưa kiểm thử tương tác trình duyệt; cảnh báo bundle lớn hiện có vẫn còn.
- BE build 0 warnings/errors. Model/migration khớp được kiểm trong SQL suite.
- Migration `20261107091629_AddCarrierShippingRates` chỉ thêm CarriersJson nullable và hai cột snapshot hãng nullable cho Orders; không đổi tiền đơn cũ.
- Sao lưu COPY_ONLY/CHECKSUM + RESTORE VERIFYONLY trước cập nhật, đường dẫn tại BE/.build-part7/backups/latest-carrier-rates-backup.txt. BE local chạy từ BE/.build-part7/carrier-rates-live, tiếp tục ép PayOSPayouts__Enabled=false. Không thay khóa hoặc connection string.

Sử dụng: Quản lý shop → Cấu hình giao hàng → Thêm đơn vị vận chuyển → chọn hãng, bật hãng, nhập hai mức phí → Lưu. Bật cả giao tận nơi để khách có thể đặt.

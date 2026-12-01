# Trả hàng cho đơn online

Hoàn thiện 10/11/2026 cho cả sản phẩm shop và PASS thanh toán PayOS.

## Cách sử dụng

1. Khách xác nhận đã nhận hàng, sau đó gửi yêu cầu trả trong **24 giờ** với lý do và bằng chứng. Có thể mở hồ sơ từ khiếu nại đang chờ xử lý nếu đã có xác nhận nhận hàng. Hệ thống kiểm tra phiên bản đơn và thanh toán hợp lệ, chuyển đơn sang DISPUTED để đóng băng tiền. Mỗi đơn chỉ có một hồ sơ trả.
2. Người bán chấp nhận, nhập người nhận hàng trả, điện thoại, tỉnh/thành, địa chỉ, bên chịu cước và cước gửi trả. Phương án được lưu riêng trong hồ sơ, không thay đổi khi sửa bài/sản phẩm hoặc nơi gửi ban đầu.
3. Khách xem phương án và nhập hãng/mã vận đơn sau khi gửi. Sau bước này không thể thay nơi trả hoặc từ chối để bỏ dở kiện hàng; bất đồng chuyển Admin.
4. Người bán xác nhận đã nhận lại, ghi tình trạng kiểm tra và đề nghị Admin duyệt hoàn. Chỉ nhận lại kiện chưa đủ để duyệt hoàn nếu chưa có ghi nhận kiểm tra.
5. Admin duyệt hoàn trong hồ sơ trả hàng. Khách gửi tài khoản nhận hoàn ở mục hoàn tiền ngân hàng trong chi tiết đơn; lệnh chi vẫn qua kiểm tra/duyệt của luồng ngân hàng hiện có.
6. Sau khi cổng chi xác nhận SUCCEEDED, bấm **Đối chiếu kết quả hoàn ngân hàng** để chốt hồ sơ. Không có nút xác nhận thủ công đã nhận tiền cho đơn online. Người bán có thể giữ món chưa bán hoặc mở lại trạng thái bán; sản phẩm/bài PASS vẫn ẩn để kiểm tra trước khi công khai.

Luồng COD giữ thời hạn 48 giờ và quy trình bằng chứng/chấp nhận hoàn tiền riêng như trước.

## Chính sách tiền và hàng

- Giai đoạn này hoàn **toàn bộ tổng đơn gốc**, gồm phí ship đi đã thanh toán. Không hỗ trợ hoàn một phần trong hồ sơ trả online này.
- Cước gửi trả được hai bên chốt riêng, ghi rõ bên chịu phí và số tiền; bên đó thanh toán trực tiếp khi gửi/nhận trả. Hệ thống không tự cộng hoặc trừ cước này vào khoản hoàn qua PayOS.
- Người bán đề nghị từ chối không tự giải ngân: hồ sơ chuyển Admin. Admin có thể từ chối trước khi hàng được gửi trả; quyết định đó phân xử và giải phóng ký quỹ cho người bán. Sau khi có vận đơn trả, Admin chỉ có thể cho tiếp tục xử lý hoặc duyệt hoàn khi đã nhận/kiểm tra hàng.
- Route phân xử khiếu nại và route chi tiền hoàn cũng kiểm tra hồ sơ trả. Không thể đi vòng qua màn hình khiếu nại để duyệt hoàn trước khi nhận/kiểm tra, hoặc giải ngân khi hàng đang trả.
- Trong khi chờ ngân hàng hoàn thành, món tiếp tục giữ riêng cho hồ sơ trả và không công khai. PASS giữ khóa theo đơn; sản phẩm shop giữ trạng thái SOLD/quyền giữ theo đơn. Chỉ mở lại sau hoàn thành và hành động rõ ràng của người bán; không mở món thuộc đơn/lượt giữ mới.
- Thay đổi trạng thái trả hàng, phân xử tiền và quản lý món dùng chung giao dịch SQL. Ghi lịch sử lỗi thì toàn bộ quyết định rollback. Gửi lại thao tác cũ bị kiểm tra phiên bản/trạng thái; lệnh chi dùng cơ chế idempotency hiện có.
- Hồ sơ và nơi nhận trả chỉ được API cung cấp cho hai bên và Admin hiện tại; quyền truy cập tệp bằng chứng theo cấu hình kho ảnh hiện có.

## Nghiệm thu

| Bộ kiểm tra | Kết quả |
| --- | ---: |
| Online PASS/B5 + trả online shop/PASS, rollback và chặn downgrade | 138 đạt |
| Trả COD, thời hạn, quyền và bảo toàn dữ liệu qua migration | 35 đạt |
| Hoàn tiền/chi trả SQL, HTTP/JWT và SDK giả lập | 67 đạt |
| Online shop, webhook và giao nhận SQL/HTTP/JWT | 128 đạt |
| FE unit/API | 172 đạt |

Build BE 0 warnings / 0 errors. FE lint và production build qua; cảnh báo bundle lớn vẫn còn. Đã thử trả sau khi hoàn tất nhưng còn trong hạn, thiếu địa chỉ/cước, hoàn một phần bị chặn, giả xác nhận tiền, nhận mà chưa kiểm tra, kiện đang trả không được từ chối, từ chối của người bán không mở tiền, hoàn thật qua gateway TEST một lần, và giữ món tới khi xác nhận tiền hoàn.

Toàn bộ dữ liệu nghiệm thu nằm trong DB tạm dùng một lần, gateway PayOS/chi tiền giả lập; không chuyển tiền thật. Không phải một lượt nghiệm thu trình duyệt hay giao dịch ngân hàng thật.

## Cơ sở dữ liệu

Migration `20261109175037_AddOnlineReturnDestination` thêm 5 cột nullable vào `dbo.ReturnRequests` cho nơi nhận và cước trả. Bản cũ không bị đổi dữ liệu. Đã backup COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY trước khi áp dụng DB local. Down chặn xóa khi còn dữ liệu trả online hoặc địa chỉ/cước cần bảo toàn.

**Khởi động lại BE bằng code mới** để dùng các action trả online. Không tự bật kênh chi tiền thật.

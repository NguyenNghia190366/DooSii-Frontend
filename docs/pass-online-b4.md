# B4 — PASS online qua PayOS

Triển khai 10/11/2026. Dùng báo giá nơi gửi/nhận và snapshot theo đơn đã có; không cần migration mới.

## Đặt và thanh toán

Trang bài PASS dẫn tới checkout, khách chọn Online qua QR hoặc COD. API mới `POST /api/Orders/pass` nhận phương thức COD/PAYOS; đường dẫn COD cũ tiếp tục chỉ nhận COD. Mã yêu cầu tạo đơn không được dùng lại cho nội dung hoặc phương thức khác.

PASS online tạo đơn PENDING_PAYMENT và giữ món trong 15 phút. Không yêu cầu hay giữ ví phí COD. Tổng tiền vẫn là giá web (giá gốc + hoa hồng 2,5%) cộng phí ship đã chốt. Đơn lưu EscrowFee bằng hoa hồng để khi giải ngân người bán nhận giá gốc + ship; không cộng phí lần thứ hai. Giá có phần lẻ VND bị chặn khi chọn PayOS để tránh giữ một đơn không thể thanh toán.

QR dùng SDK/cấu hình PayOS hiện có. Trang return/cancel không tự xác nhận đã trả tiền. Webhook phải có chữ ký hợp lệ, link/tài khoản/số tiền khớp và món PASS còn thuộc đúng đơn. Webhook gửi lại không cộng ký quỹ lần hai. Thiếu quyền giữ món, sai số tiền, tiền về trễ hoặc giao dịch thêm sau đối soát sẽ được ghi nhận REVIEW_REQUIRED theo cơ chế hiện có, không tự mở lại đơn hay tăng ví người bán.

## Vòng đời món PASS

- Hết hạn hoặc hủy chưa thanh toán: đóng lượt giữ đúng đơn, mở lại món; không đụng lượt giữ của đơn mới.
- Đã thanh toán: dùng gửi hàng thủ công, nhập hãng/mã vận đơn. Chỉ người mua xác nhận nhận hàng; ngày gửi không tự chứng minh giao thành công.
- Khách xác nhận hoàn tất hoặc tự hoàn tất sau 72 giờ từ xác nhận nhận hàng hợp lệ: giải phóng ký quỹ, đánh dấu PASS SOLD và đóng khóa món trong cùng giao dịch.
- Khiếu nại: đóng băng như shop; không hoàn tất khi đang chờ phân xử. Có thể yêu cầu hủy trước gửi sau thanh toán; không được duyệt ghi tiền cho người bán trong nhánh này.
- Admin duyệt cho người bán: giải phóng ký quỹ, xử lý PASS SOLD.
- Admin duyệt hoàn tiền: ghi REFUNDED, đóng khóa của đơn và ẩn bài PASS để kiểm tra. Hoàn tiền không chứng minh hàng đã quay về và không tự đăng bán lại. Nhánh khiếu nại trong hạn sau khi khách đã hoàn tất cũng xử lý được dù khóa món đã đóng.

Tiền hoàn đơn đã thu hợp lệ dùng luồng ngân hàng hiện có: khách cung cấp tài khoản, admin duyệt, theo dõi kết quả lệnh chi. Tiền thanh toán trễ/sai được xử lý qua đối soát thanh toán hiện có. Duyệt hoàn chưa đồng nghĩa ngân hàng đã chuyển thành công.

## Ví cá nhân và rút tiền

Ví bán hàng ghi nhận doanh thu từ PASS online đã hoàn tất. Chỉ tiền ký quỹ hợp lệ, đã giải ngân và hết hạn khiếu nại 24 giờ mới khả dụng để rút. Không lấy tiền nạp phí COD làm tiền bán hàng; không nâng tài khoản cá nhân thành shop.

Quyền ví/rút vẫn yêu cầu CCCD PASS được duyệt. Rút tiền dùng kiểm tra ngân hàng riêng từng yêu cầu và phiên bản CCCD của B1; kiểm tra lại trước lệnh chi. Gửi lại yêu cầu/xử lý lại lệnh không chuyển tiền hai lần.

## Nghiệm thu

Kết quả: 38 checks PASS online; hồi quy 45 checks PASS COD, 39 HTTP/JWT + 89 online shop và 36 ví cá nhân đều qua. Build BE 0 warnings / 0 errors; FE 170 tests, lint và build qua.

- PASS online SQL + SDK giả lập: tạo/retry/đổi phương thức, QR cache, chữ ký sai, webhook đồng thời, giao/nhận/hoàn tất, thời hạn rút, ví và lệnh rút cá nhân, hủy đã trả tiền, phân xử hai hướng, hoàn tổng gốc, hết hạn, tiền trễ sau tranh mua, số tiền sai, thiếu khóa món và khiếu nại sau hoàn tất.
- Hồi quy PASS COD, online shop (SQL/HTTP/JWT) và ví/ngân hàng cá nhân.
- FE: 170 tests, lint và production build. Cảnh báo bundle lớn vẫn có như trước.
- Toàn bộ dữ liệu test trong DB dùng một lần, SDK nhận HTTP giả lập và gateway chi giả lập; không gửi tiền hay gọi ngân hàng thật. Không sửa cấu hình PayOS hay bật kênh chi.

Cần khởi động lại BE bằng code mới để có endpoint và xử lý PASS online mới. Kiểm thử chuyển khoản thật chỉ thực hiện khi có người dùng thao tác ngân hàng; chưa thực hiện trong nghiệm thu này.

Nghiệm thu chéo COD/online, tranh số dư và rút tiền đồng thời: [kết quả B5](pass-b5-acceptance.md).

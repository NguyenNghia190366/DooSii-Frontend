# B2 — Hoa hồng PASS COD

Triển khai ngày 09/11/2026. Dùng chung sổ ví phí và cơ chế HOLD / CHARGE / RELEASE của shop; không đổi schema hoặc thu phí hồi tố cho đơn cũ.

## Hành vi

- Người PASS vẫn cần CCCD được duyệt và tài khoản cá nhân còn hợp lệ.
- Hoa hồng = giá gốc người bán nhập × 2,5%, làm tròn VND như giá niêm yết. Không tính phí trên tiền ship hay tính thêm trên giá đã cộng hoa hồng.
- Ví dụ: giá gốc 100.000đ, giá khách mua 102.500đ, ship 30.000đ → khách trả COD 132.500đ; giữ 2.500đ từ ví phí của người PASS. Khi hoàn tất, thu đúng 2.500đ đã giữ. Tiền COD do người bán/đơn vị giao hàng thu; không cộng tiền COD vào ví bán hàng DooSii để rút lần nữa.
- Thiếu phí: API trả 409, không tạo đơn, không để lại khóa món hoặc biến động phí. Người bán nhận thông báo dẫn tới ví phí, được chống thông báo lặp trong 24 giờ khi chưa đọc.
- Đủ phí: tạo đơn, khóa món PASS và giữ phí cùng một giao dịch SQL. Khóa tài khoản theo thứ tự ID trước khóa bài PASS, đồng bộ với cơ chế ví của shop. Hai khách tranh món chỉ có một đơn thắng; nhiều món cùng tranh số dư cũng không chi vượt ví.
- Gửi lại cùng mã yêu cầu và nội dung trả đơn đã tạo, không giữ thêm phí. Mã trùng nhưng nội dung khác bị từ chối.
- Hoàn tất COD: chốt khoản giữ cùng trạng thái đơn và món SOLD. Chạy lại không thu thêm.
- Hủy trước gửi hợp lệ: trả khoản giữ và mở khóa món. Chạy lại không trả thêm.
- Giao lỗi / đang hoàn: vẫn giữ phí. Chỉ xác nhận đã nhận lại hàng hợp lệ mới trả khoản giữ; bài PASS được ẩn để kiểm tra trước khi bán lại. Không vừa CHARGE vừa RELEASE một khoản giữ.
- Đơn cũ không có HOLD sẽ không tự sinh phí hoặc tiền hoàn.

## Giao diện

Ví phí giải thích áp dụng cho cả shop và PASS; người PASS có cảnh báo thiếu phí và đường dẫn nạp như shop. Checkout PASS nói rõ người bán chịu trách nhiệm nạp ví phí, khách không phải nạp thay.

## Nghiệm thu

- Bộ SQL PASS COD riêng: 32 checks đã qua, gồm thiếu phí, notification / HTTP 409, giá mua không cộng phí hai lần, retry, tranh món, tranh ví, nhiều đơn cùng giữ phí, thu và trả phí, hủy đồng thời, hoàn hàng và chống trả trùng.
- Gây lỗi tại HOLD, CHARGE và RELEASE để kiểm tra rollback đồng bộ đơn / khóa món / ví phí.
- Hồi quy shop COD: 43 checks. Nguồn đơn / snapshot / migration: 44 checks.
- FE: 169 tests, lint, hai kiểm tra SSR ví, production build đều qua. Build BE không warning/error. Cảnh báo bundle FE lớn vẫn còn như trước.
- Toàn bộ tiền và đơn nghiệm thu nằm trong DB dùng một lần, không gọi ngân hàng thật. Không cần migration mới.

Cần khởi động lại BE bằng code mới. PASS online chưa bật trong B2 này.

Cập nhật sau B2: [PASS online đã hoàn tất ở B4](pass-online-b4.md).

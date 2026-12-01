# Bước 4 — Rà soát hủy, khiếu nại, hoàn tiền và chi trả

07/11/2026. Tiếp nối B3/B4 hoàn tiền và payout đã có; không kích hoạt kênh chi thật.

## Các điểm đã kiểm tra và hoàn thiện

- Hủy khi chưa trả tiền không tạo lệnh hoàn; trả tiền rồi nhưng chưa gửi phải qua yêu cầu hủy/khiếu nại, đóng băng đơn và admin phân xử. Không ghi tiền cho seller khi đơn chưa gửi đang yêu cầu hủy.
- Bổ sung guard trước phán quyết: đơn phải PAYOS, có PaidAt, đúng một escrow và số tiền escrow khớp TotalAmount. Nếu lệch thì chặn cả quyết định hoàn và giải phóng tiền, yêu cầu đối soát.
- REFUNDED là quyết định hoàn nội bộ. Buyer gửi tài khoản, admin duyệt lệnh hoàn; chỉ SUCCEEDED từ cổng mới thể hiện kết quả chuyển khoản. Kiểm chứng thu APPLIED và escrow REFUNDED tiếp tục được kiểm ở bước tạo lệnh chi.
- Chi trả seller tiếp tục lấy tiền đủ điều kiện qua ví, duyệt withdrawal và xếp lệnh trong cùng transaction; APPROVED giữ khoản tiền, không trừ lần hai khi chi thành công.
- Timeout tra cứu lại cùng reference, không tạo lệnh mới; FAILED giữ khoản tiền để hỗ trợ. Không tự giải phóng tiền hoặc thử tài khoản mới khi kết quả không rõ.
- Giao diện wallet/admin dùng chung trạng thái lệnh chi, không hiển thị raw status gây nhầm lẫn. Yêu cầu APPROVED nhưng chưa có BankTransfer (đặc biệt bản cũ thiếu BIN) hiện rõ chưa có xác nhận chuyển khoản và cần đối soát.
- FAILED/REVIEW_REQUIRED hướng dẫn cung cấp mã withdrawal/transfer cho hỗ trợ, không tạo yêu cầu lặp cho cùng khoản chi.

## Kiểm chứng

- 50 kiểm tra refund/payout, gồm 13 HTTP/JWT và 4 SDK bằng fake HTTP. Thêm 6 ca nối hủy đã trả tiền → dispute → từ chối release chưa gửi → chặn escrow lệch → phán quyết hoàn → gửi tài khoản → duyệt → PROCESSING → SUCCEEDED có nhãn TEST.
- 81 kiểm tra thanh toán/gửi–nhận hồi quy đạt, gồm 39 HTTP/JWT. DB thử tự tạo/xóa, không đọc khóa ứng dụng và không có giao dịch bên ngoài.
- FE 159 tests, lint/build đạt; SSR kiểm tra APPROVED chưa lệnh chi, PROCESSING, FAILED, TEST SUCCEEDED và quyền admin/refund. Chưa kiểm thử tương tác trình duyệt; cảnh báo bundle lớn hiện có vẫn còn.
- BE build 0 warnings/errors. Không đổi entity/schema, không có migration mới.
- Local BE chạy từ BE/.build-part7/settlement-live; tiếp tục ép PayOSPayouts__Enabled=false. Không tạo tiền/đơn trả thành công giả trên DB ứng dụng và không thay appsettings/connection string.

## Giới hạn còn giữ

Kênh chi thật chưa được kích hoạt/kiểm chứng. Hoàn từng phần, tiền về muộn/chuyển thừa, tự xác thực chủ tài khoản, xử lý lệnh FAILED bằng mã mới và đảo chiều sau SUCCEEDED vẫn cần quy trình hỗ trợ/đối soát riêng. Không tự thêm nút đánh dấu đã trả tiền thủ công hoặc giả lập thành công trên dữ liệu thật.

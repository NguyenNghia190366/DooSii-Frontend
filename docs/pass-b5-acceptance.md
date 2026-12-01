# B5 — Nghiệm thu chung PASS

Ngày 10/11/2026. Kết quả: **đạt các kịch bản mô phỏng bên dưới** trên code hiện tại. Không phát hiện lỗi nghiệp vụ cần sửa trong các ca đã chạy; bổ sung ca kiểm thử vào `BE/tests/Doosii.PassOnlineChecks/Program.cs` để chạy lại được.

## Kết quả theo kịch bản

| Kịch bản | Cách thử | Kết quả |
| --- | --- | --- |
| COD tranh online cùng món | 12 lượt đồng bộ thời điểm bắt đầu; đảo người mua/phương thức | Mỗi lượt đúng một đơn tồn tại và một khóa món; chỉ COD thắng mới giữ 2.500đ phí |
| Cả hai hướng thắng | Cho COD giữ trước rồi thử online, và ngược lại | Yêu cầu sau bị chặn; không phát sinh giữ phí thừa |
| Nhiều đơn tranh số dư phí | 4 yêu cầu COD và 2 online cho 6 món, ví phí chỉ 2.500đ | Đúng 1 COD và 2 online thành công; 3 COD còn lại không tạo đơn; không âm ví |
| Webhook thanh toán trùng | Gửi đồng thời cùng giao dịch hợp lệ | Một khoản ký quỹ và một log giao dịch, không ghi tiền hai lần |
| Tiền online về muộn | Online hết hạn, món được giữ bởi COD mới; gửi webhook cũ hai lần | Tiền cũ chờ đối soát; không lấy khóa món hay thay đổi phí đang giữ của COD mới |
| Sai tiền / mất khóa món | Webhook hợp lệ về chữ ký nhưng số tiền hoặc quyền giữ món không khớp | Chờ đối soát, không cộng ký quỹ/tiền bán hàng; gửi thêm tiền không tự vượt nhánh đối soát |
| Hủy | Hủy đơn thắng ở từng lượt tranh mua; hủy các online trong nhóm | COD trả đúng khoản giữ; online không sinh khoản trả phí COD; món mở lại đúng đơn |
| Giao lỗi COD | Ghi thất bại → đang hoàn → nhận lại; gửi nhận lại lần nữa | Chưa nhận lại thì vẫn giữ phí và không thu COD; nhận lại trả phí đúng một lần |
| Giao lỗi online | Thanh toán, gửi hàng, ghi lỗi giao, khiếu nại và duyệt hoàn | Hoàn ký quỹ, không sinh RELEASE từ ví phí COD |
| Trạng thái giao mâu thuẫn | Có ngày nhận đã cũ nhưng trạng thái vận chuyển DELIVERY_FAILED | Không tự hoàn tất / giải ngân |
| Khiếu nại và hoàn tiền | Hủy đã trả tiền trước gửi; phân xử hoàn khách / trả người bán; khiếu nại trong hạn sau hoàn tất | Chặn giải ngân khi đang khiếu nại; hoàn đúng tổng gốc; PASS hoàn tiền được ẩn để kiểm tra |
| Rút tiền cá nhân | Tiền PASS đủ hạn; duyệt ngân hàng riêng; xử lý lệnh chi lại | Một lệnh chi giả lập, không gửi trùng; CCCD thay đổi/bị thu hồi chặn chi |
| Hai yêu cầu rút tranh số dư | Gửi đồng thời hai yêu cầu 150.000đ | Chỉ một yêu cầu PENDING; giữ tiền một lần; từ chối trả lại đúng số dư, không tạo chuyển tiền |
| Nạp ví phí | Webhook trùng, tiền muộn và SDK lỗi/thử lại | Chỉ ghi tiền nạp hợp lệ một lần, tách khỏi tiền bán hàng |
| Lỗi ghi phí / lỗi cổng chi | Gây lỗi HOLD/CHARGE/RELEASE; timeout sau nhận lệnh, phản hồi sai tiền | Rollback món/đơn/phí đồng bộ; đối soát lệnh chi, không gửi lại tiền tùy tiện |

## Bộ kiểm tra đã chạy

| Bộ | Số kiểm tra đạt |
| --- | ---: |
| PASS online + B5 kiểm thử chéo | 106 |
| PASS COD và báo giá / rollback / hoàn hàng | 45 |
| Hoàn tiền / chi trả SQL, HTTP/JWT và SDK | 67 |
| Nạp phí PayOS SQL, webhook và HTTP | 43 |
| Ví cá nhân, CCCD và duyệt ngân hàng riêng | 36 |
| **Tổng BE** | **297** |
| FE unit / API | 170 |

Các project BE build với 0 warnings / 0 errors. FE lint và production build qua; cảnh báo bundle lớn còn như trước.

## Phạm vi và dữ liệu

Dùng SQL Server thật với DB tạm có tên GUID; SDK PayOS chạy qua HTTP handler giả lập, lệnh chi qua gateway TEST. Không đọc khóa PayOS để gửi giao dịch thật, không chuyển tiền, không sửa cấu hình hoặc dữ liệu DoosiiDb. Các DB dùng một lần được xóa trong `finally` và đã kiểm tra dọn sạch sau khi chạy.

Đây là nghiệm thu tự động SQL/HTTP/SDK và FE unit/build, không phải một lượt thao tác toàn bộ bằng trình duyệt hay nghiệm thu chuyển khoản ngân hàng thật. Không cần migration hoặc khởi động lại ứng dụng do B5 chỉ bổ sung kiểm thử/tài liệu.

Chạy lại các project kiểm thử từ thư mục BE sau khi build; mỗi executable tự tạo và dọn DB riêng. Cần quyền SQL tạo/xóa DB test. Chi tiết B4: [PASS online](pass-online-b4.md).

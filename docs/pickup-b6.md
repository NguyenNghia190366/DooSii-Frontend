# B6 — Nghiệm thu chung giữ đồ và đặt cọc

Ngày 10/11/2026. Kết quả: **699 kiểm tra BE và 186 kiểm tra FE đạt**; lint, build và SSR đạt. Các số là tổng của từng bộ, không cộng lại nhóm con HTTP/SDK. Không phát hiện lỗi nghiệp vụ mới trong ma trận đã chạy; thay đổi B6 bổ sung bộ nghiệm thu và bằng chứng kết quả.

## Ma trận đã chạy

| Nhóm | Cách thử và kết quả |
| --- | --- |
| Tranh cùng món | 24 vòng, mỗi vòng 3 yêu cầu đồng thời: pickup/COD/PayOS, 12 vòng bật cọc và 12 vòng tắt cọc. Mỗi vòng đúng một yêu cầu thành công, một con trỏ giữ món, hủy xong không sót phí. |
| Đủ mọi bên giữ trước | 6 ca có thứ tự chủ động: từng loại pickup/COD/PayOS giữ trước, trong cả hai chính sách cọc. Hai yêu cầu còn lại dùng báo giá cũ đều bị từ chối, không đổi chủ món. Đây là ca thứ tự có kiểm soát, không tính là vòng tranh đồng thời. |
| Đổi cấu hình | Bật cọc sau khi có lượt giữ miễn cọc không làm thay đổi cam kết hoặc quyền giữ món cũ. |
| Tranh số dư phí | 3 pickup miễn cọc và 3 COD trên 6 món khác nhau, cùng dùng 2.500đ cuối cùng. Chỉ một đơn/lượt được tạo, giữ đúng 2.500đ; các món thua vẫn AVAILABLE; hủy giải phóng đúng phí. |
| Tiền muộn qua hai luồng | Pickup hết hạn rồi COD giữ; online hết hạn rồi pickup giữ; pickup hủy rồi COD giữ. Webhook cũ vào REVIEW_REQUIRED, không giành lại món và không ghi nhận doanh thu/escrow hợp lệ. |
| Webhook trùng | 8 bản webhook tiền muộn đồng thời tạo đúng một khoản thu. Hồi quy thêm webhook hợp lệ trùng, sai chữ ký, sai tài khoản/link/số tiền, tiền dư và nạp ví trùng. |
| Nhận món và tất toán | Giá gốc 100.000đ → giá web 102.500đ → cọc 20.500đ + tiền tại quầy 82.000đ. Xác minh mã trước, xác nhận tiền và giao món sau. Sau hạn 24 giờ, 3 lượt thành công chỉ đưa 54.000đ ròng vào ví, không cộng tiền mặt. |
| Tranh tiền rút | Hai yêu cầu rút 50.000đ đồng thời trên 54.000đ: đúng một yêu cầu thành công; còn 4.000đ khả dụng và 50.000đ chờ rút. |
| Lỗi chi | Timeout sau khi cổng đã nhận lệnh → REVIEW_REQUIRED; tra cứu trả sai số tiền không được đánh dấu hoàn; kết quả thành công khớp mới tất toán. Chỉ gửi một lệnh gốc. Hồi quy thêm FAILED và tra cứu cùng mã, không tự gửi lại. |
| Khiếu nại và hoàn cọc | Đóng băng đúng khoản; chặn rút tiền đang tranh chấp; hai quyết định Admin trái nhau; ranh giới 24 giờ; sửa ngân hàng tranh với gửi lệnh chi; phiên bản cũ bị chặn; lịch sử và che tài khoản đúng quyền. |
| Lỗi DB và chạy lại | Hồi quy lỗi ghi HOLD/CHARGE/RELEASE, nhận webhook, đóng băng và ghi audit sau khi cổng đã trả thành công. Transaction rollback; retry/đối soát không thu, trả hoặc gửi chi hai lần. |

Shop chỉ có một chính sách cọc tại một thời điểm, nên kiểm tra có cọc và không cọc được tách thành hai nhóm. Lượt chạy đồng thời cuối cùng có COD và PayOS mỗi loại thắng 6 vòng trong mỗi nhóm; không suy luận pickup thắng từ các vòng đó. Các ca giữ trước và hồi quy pickup kiểm tra chiều pickup sở hữu món.

## Số lượng và bằng chứng

| Bộ | Kiểm tra đạt |
| --- | ---: |
| PickupAcceptanceChecks — mới ở B6 | 122 |
| PickupDepositChecks — gồm B3/B4/B5 SQL/HTTP | 193 |
| PickupFeeChecks — gồm chính sách, giao nhận và tranh món | 163 |
| BankTransferChecks — đã gồm HTTP/SDK | 50 |
| OnlinePaymentChecks — 89 SQL + 39 HTTP | 128 |
| CodFeeTopUpChecks | 43 |
| **Tổng BE** | **699** |
| FE unit/API | 186 |

Chi tiết 122 assertion và phân bố bên thắng được lưu tại [pickup-b6-results.json](pickup-b6-results.json). Build các bộ BE đạt 0 warnings/errors. FE còn cảnh báo bundle trên 500 kB đã có trước; SSR kiểm tra giao nhận, sửa tài khoản hoàn, tra cứu lệnh lỗi, nhãn audit và bảo vệ mã nhận.

## Chạy lại bộ B6 mới

Từ thư mục BE, với SQL Server local và quyền tạo/xóa database thử:

```powershell
dotnet build tests/Doosii.PickupAcceptanceChecks --artifacts-path .build-part7/pickup-b6
dotnet .build-part7/pickup-b6/bin/Doosii.PickupAcceptanceChecks/debug/Doosii.PickupAcceptanceChecks.dll
```

Chương trình tạo DB `DoosiiPickupAcceptance_<GUID>`, migrate, seed dữ liệu riêng và tự xóa trong `finally`; kiểm tra prefix/GUID trước khi xóa. Mỗi tác vụ tranh chấp có DbContext riêng, cùng chờ gate rồi mới chạy. Lỗi SQL ngoài các xung đột nghiệp vụ dự kiến làm bài thử thất bại. PayOS SDK đi qua HTTP handler mô phỏng; yêu cầu ngoài các đường dẫn được cho phép bị chặn, không ra ngân hàng thật.

## Dữ liệu thật và giới hạn

Không thay cấu hình, không thêm migration B6, không ghi dữ liệu mô phỏng vào DoosiiDb. Kiểm tra read-only sau các bộ hồi quy: migration vẫn `20261110070337_AddPickupDepositResolutionAudit`, 1 pickup lịch sử, 0 ý định cọc, 0 khoản thu cọc, 0 audit cọc, 0 hoàn cọc. Các DB nghiệm thu đã được dọn; DB B6 cuối cũng xác nhận dọn thành công.

Đây là nghiệm thu tự động bằng SQL thật và cổng thanh toán/chi trả mô phỏng. Chưa kiểm tra chuyển khoản, webhook từ PayOS qua tunnel và chi tiền thật, hoặc thao tác toàn luồng trình duyệt với tài khoản thật. Kết quả không thay thế kiểm thử tải lớn hoặc mọi cách sắp lịch đồng thời có thể xảy ra.

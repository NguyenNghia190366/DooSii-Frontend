# B3 — Dùng tiền bán hàng khả dụng để giữ phí

Phần chốt phí đã được siết thêm ở [B4](unified-wallet-b4.md), gồm liên kết terminal với HOLD gốc, ràng buộc duy nhất và điều kiện giải phóng. Báo cáo này ghi nhận đợt triển khai B3 trước đó.

Ngày triển khai: 18/11/2026. Áp dụng cho COD shop, COD PASS cá nhân và giữ món miễn cọc tại shop. Không tạo giữ phí ví cho đơn PayOS hoặc pickup có cọc.

## Hành vi đã triển khai

1. BE khóa các chủ tiền theo cùng thứ tự UserId trước khi xử lý nguồn hàng, đọc lại số dư và kiểm tra quyền hiện tại.
2. Phí lấy **tiền nạp trước**, chỉ lấy phần còn thiếu từ tiền bán hàng đã giải ngân. Tiền chờ giải ngân, tranh chấp và rút PENDING/APPROVED không được dùng lại.
3. Đơn/lượt giữ, quyền giữ món, HOLD và FeeHoldFunding được ghi trong cùng transaction. Thiếu tổng tiền hoặc lỗi ghi phân bổ thì chưa tạo đơn và không để lại khóa món/phí.
4. Phần tiền bán đã đưa vào HOLD lập tức bị loại khỏi tiền có thể rút. Tạo yêu cầu rút và tạo COD/pickup dùng chung khóa chủ ví và bộ tính số dư, nên không tiêu trùng một khoản.
5. Phân bổ được lưu cố định. Thu phí chỉ chốt khoản đã giữ, không trừ lần hai; hủy đủ điều kiện trả đúng từng nguồn dù người bán đã nạp thêm sau đó. Giữ lại kiểm tra source/version và replay hiện có.

Ví dụ có 1.000đ tiền nạp và 10.000đ tiền bán: phí 2.500đ được giữ thành 1.000đ + 1.500đ; còn 8.500đ có thể rút. Nếu sau đó nạp thêm 5.000đ rồi hủy đơn, số dư trở về 6.000đ tiền nạp và 10.000đ tiền bán. Không trả toàn bộ 2.500đ vào nguồn đang có nhiều tiền hơn lúc hủy.

Trong B3 đã nối validation nguồn ở các nhánh thu/trả phí để khoản giữ mới có thể kết thúc an toàn; không chỉ mở tạo HOLD rồi để settlement dùng giả định tiền nạp cũ.

## API và bảo vệ dữ liệu

- `earningsFeeFundingEnabled=true` ở API ví chung.
- `feeSpendableBalance` = tiền nạp khả dụng không âm + tiền bán khả dụng không âm. Khi cần đối soát, cờ `canHoldFee`/`canWithdraw` vẫn false và writer từ chối chi mới.
- `availableBalance` ở API ví bán hàng vẫn là tiền có thể rút, đã loại phần EARNINGS đang giữ/đã thu phí.
- `availableBalance` ở API ví phí vẫn chỉ là tiền nạp còn lại, giữ tương thích; số dư trả phí tổng nằm ở `feeSpendableBalance`.
- Client không gửi hoặc quyết định nguồn phân bổ. KYC/CCCD/ngân hàng và điều kiện rút cá nhân giữ nguyên.
- COD thu tiền mặt không cộng tiền bán online giả vào ví; pickup chỉ có phần cọc đủ điều kiện mới vào tiền bán như trước.

HOLD mới có `FundingRequired=true`. Thiếu bản phân bổ hoặc sai chủ/tổng tiền thì cần đối soát và chặn thu/trả theo suy đoán; không tự coi là 100% tiền nạp. Chỉ bản ghi legacy chưa đánh dấu mới có fallback tiền nạp, nhằm đọc lịch sử và tương thích các fixture cũ; mọi HOLD thực tế có sẵn được migration niêm phong, mọi HOLD mới qua service đều bắt buộc có nguồn.

Migration `20261117234739_RequireFeeFundingAllocation` thêm marker, ghi bù phân bổ tiền nạp cho HOLD cũ còn thiếu và đánh dấu các HOLD lịch sử. Trước khi kích hoạt, migration từ chối nguồn cũ sai chủ/sai tổng hoặc EARNINGS không bằng 0 (SQL 51063) để đối soát trước. Down bị chặn khi có bất kỳ lịch sử EARNINGS nào (SQL 51060), kể cả đã giải phóng, để tránh mất bảo vệ nguồn.

Không chạy API/worker cũ cùng phiên bản B3 khi đã phát sinh mixed funding. Khởi động lại toàn bộ tiến trình BE bằng code mới sau cập nhật. FE vẫn có hai trang ví; việc gộp giao diện/lịch sử và cập nhật toàn bộ nhãn thuộc B5. API ví phí cũ có thể vẫn hiển thị riêng tiền nạp, không đại diện tổng sức mua phí mới.

## Nghiệm thu

| Bộ | Kiểm tra đạt |
| --- | ---: |
| UnifiedFundingChecks mới | 80 |
| UnifiedWalletChecks cập nhật theo chính sách B3 | 46 |
| PassCodFeeChecks | 45 |
| PersonalWalletChecks | 36 |
| PickupFeeChecks, đã gồm nhóm con | 163 |
| PickupDepositChecks, đã gồm nhóm con | 193 |
| BankTransferChecks, đã gồm HTTP/SDK | 50 |
| **Tổng BE** | **613** |
| FE API ví bán/phí/PASS access | 3 |

Build BE cuối cùng 0 warnings/errors, whitespace check qua. Các bộ cũ là hồi quy; không cộng lại các nhóm con vào tổng. Báo cáo B2 là lịch sử của lúc mixed funding chưa bật; bộ kiểm tra hiện hành đã đổi kỳ vọng sang tổng có thể trả phí mới.

80 assertion mới và phân bố bên thắng lưu ở [unified-wallet-b3-results.json](unified-wallet-b3-results.json). Ma trận mới:

- Tổng 2.000đ không đủ phí 2.500đ: cả COD và pickup bị từ chối, không có đơn/lượt/khóa món sót lại.
- Tiền nạp ưu tiên trước EARNINGS; mixed/earnings-only; nạp thêm rồi hủy vẫn hoàn đúng nguồn; replay không trả hai lần.
- Pickup nhận thành công và COD thu tiền: charge một lần, không ghi tiền mặt vào ví, không trừ available lần hai.
- Giao lỗi COD giữ tiền tới khi xác nhận nhận hàng hoàn; nhận lại/replay giải phóng EARNINGS đúng một lần.
- Xóa phân bổ của HOLD bắt buộc: summary cảnh báo, hủy bị chặn WALLET_FUNDING_INVALID; sửa dữ liệu trong fixture rồi mới cho tiếp tục.
- Gây lỗi insert funding sau khi đã ghi source/HOLD, thử cả COD và pickup: rollback toàn bộ và số dư không đổi.
- 3 COD + 3 pickup trên các món khác nhau tranh 2.500đ EARNINGS cuối cùng khi 55.000đ đã chờ rút: đúng một nguồn giữ thành công; các món thua vẫn AVAILABLE.
- 12 vòng rút 50.000đ tranh giữ phí 2.500đ, gồm 6 COD và 6 pickup: mỗi vòng một bên thành công, dọn xong về đúng 50.000đ. Lượt chốt scheduler cho WITHDRAWAL thắng cả 12; không suy luận COD/pickup thắng từ vòng đồng thời. Bốn ca thứ tự có kiểm soát kiểm thêm cả chiều COD/pickup giữ trước và rút trước.
- PASS cá nhân: 4 món tranh 1.000đ tiền nạp + 8.000đ EARNINGS, đúng 3 đơn phí 2.500đ được tạo, còn 1.500đ tiền bán. Hủy khôi phục hai nguồn; không nâng role/tạo shop.
- Các bộ hồi quy kiểm HTTP/JWT/CCCD/ngân hàng, migration/Down/Up và bảo toàn ledger, tranh món, hạn giữ, cọc/hoàn cọc và lỗi chi.

Các thao tác đồng thời dùng DbContext riêng và async gate chung; lỗi SQL ngoài xung đột nghiệp vụ dự kiến làm test thất bại. Test dùng SQL tạm, PayOS/ngân hàng mô phỏng, không chuyển tiền thật. Không coi đây là kiểm thử tải lớn hoặc tất cả cách sắp lịch có thể xảy ra.

## DB local và backup

Backup COPY_ONLY/CHECKSUM đã qua RESTORE VERIFYONLY:

`C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\DoosiiDb_before_UnifiedWalletB3_20261118_5D44814E6EF64052A6AC3455B6CF1931.bak`

Baseline trước cập nhật: migration B2, 0 fee entries/tổng tiền 0, 0 funding, 0 withdrawals/tổng tiền 0. Migration B3 đã áp dụng bằng design factory DAL, không chạy seeders/API hoặc sửa cấu hình thanh toán. Đối chiếu sau cập nhật: đúng migration B3, các số lượng/tổng tiền trên giữ nguyên, thiếu funding bắt buộc = 0. Kiểm tra SQL cuối không còn database thử DooSii. Tất cả tiền thử nằm trong DB tạm; không tạo tiền giả trong DoosiiDb.

Chạy lại từ BE:

```powershell
dotnet build tests/Doosii.UnifiedFundingChecks --artifacts-path .build-part7/unified-b3-checks
dotnet .build-part7/unified-b3-checks/bin/Doosii.UnifiedFundingChecks/debug/Doosii.UnifiedFundingChecks.dll
```

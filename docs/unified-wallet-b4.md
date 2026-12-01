# B4 — Thu hoặc giải phóng khoản phí đang giữ

Hoàn thành triển khai ngày 18/11/2026. Áp dụng cho phí COD shop/PASS và giữ món miễn cọc tại shop. Giữ nguyên cơ chế riêng của PayOS và pickup có cọc, không thu thêm phí ví cho các luồng đó.

## Quy tắc chốt phí

| Tình huống | Xử lý |
| --- | --- |
| COD xác nhận thu tiền và hoàn tất | CHARGE đúng toàn bộ phí HOLD gốc |
| Pickup miễn cọc đã xác minh mã, thu tiền và giao món | CHARGE đúng HOLD gốc |
| COD hủy hợp lệ trước thanh toán/gửi hàng | RELEASE về đúng từng nguồn |
| COD giao thất bại hoặc đang hoàn | Tiếp tục giữ phí, chưa RELEASE |
| COD đã xác nhận nhận lại hàng giao thất bại, chưa thu tiền | RELEASE; cần trạng thái RETURNED và sự kiện receive |
| Pickup bị từ chối/hủy/hết hạn/mất điều kiện hợp lệ | RELEASE theo lifecycle hiện tại |
| Gửi lại cùng kết quả | Không thêm lần thu hoặc trả |
| Đã chốt theo hướng khác hoặc thiếu/sai nguồn | Từ chối/đối soát; không đổi CHARGE thành RELEASE |

Theo quy tắc đã chốt ở B1, RELEASE giải phóng **khoản phí còn đang giữ**. Trả hàng sau khi COD đã thu tiền/hoàn tất là quy trình hoàn tiền mua hàng riêng; B4 không tự đảo hoa hồng đã CHARGE thành một RELEASE. Nếu muốn hoàn hoa hồng sau bán thành công, cần chính sách và chứng từ hoàn phí riêng, không tái sử dụng khoản giữ đã chốt.

## Thay đổi BE và DB

- `CodFeeReservation` kiểm tra điều kiện hủy/nhận lại hàng và thông tin hoàn tất trước khi chốt phí. Trạng thái đơn/hồ sơ nhận lại hàng được thay đổi trong cùng transaction với fee entry.
- `DeliveryIssueService` chỉ gọi giải phóng sau khi đã ghi nhận RETURNED và sự kiện receive trong transaction. Replay xác nhận nhận lại kiểm tra chứng từ hiện có, không thêm RELEASE hoặc sự kiện lần hai.
- `PickupFeeReservation` tiếp tục kiểm tra trạng thái và số phí snapshot; thêm kiểm tra kết quả chốt phải tham chiếu đúng HOLD.
- `CodFeeEntry.SettlesHoldEntryId` là tham chiếu tới HOLD gốc. CHARGE và RELEASE do BE tạo luôn điền trường này. FK + unique filtered index bảo đảm cùng HOLD chỉ có một bản ghi chốt có liên kết; CHECK chỉ cho loại CHARGE/RELEASE và cấm tự tham chiếu.
- Bộ tính ví nhận biết terminal liên kết sai HOLD và chuyển ví sang cần đối soát, chặn chi mới. Nguồn tiền của HOLD vẫn lấy từ FeeHoldFundings, không phân bổ lại khi thu/trả.
- Trường mới nằm ở entity nội bộ, không phải tham số để client tự chỉ định khoản giữ hoặc số tiền.

Ví dụ HOLD 2.500đ gồm 1.000đ tiền nạp và 1.500đ tiền bán: CHARGE giảm khoản đang giữ, không giảm available thêm lần nữa. RELEASE khôi phục đúng 1.000đ và 1.500đ, kể cả sau đó người bán đã nạp thêm tiền.

Tiền bán dùng giữ phí đã bị loại khỏi available ngay từ B3. Rút chỉ lấy phần còn lại; tạo/duyệt/chi rút và chốt phí tiếp tục dùng khóa chủ ví. B4 kiểm chứng cụ thể: 150.000đ tiền bán, 3 HOLD giữ tổng 4.500đ từ tiền bán thì chỉ rút được 145.500đ; khoản 4.500đ không bị đưa vào yêu cầu rút.

## Migration và lịch sử

Migration `20261118010646_LinkFeeSettlementToHold` thêm trường, CHECK/FK/index và liên kết các CHARGE/RELEASE lịch sử với HOLD khớp source, chủ tiền và số tiền. Giữ nguyên ID, OperationId, số tiền, loại, thời điểm và nội dung chứng từ gốc.

Trước cập nhật, migration dừng với SQL 51064 nếu gặp terminal không có đúng một HOLD khớp, nhiều HOLD cùng source hoặc nhiều terminal cùng source. Không chọn ngẫu nhiên một kết quả, không xóa lịch sử để ép migrate. Down bị chặn với SQL 51060 khi có lịch sử dùng EARNINGS, tránh làm mất bảo vệ nguồn.

Các bản ghi legacy không đánh dấu và không có liên kết chỉ được đọc theo nhánh tương thích cũ. Dữ liệu thật có sẵn được migration kiểm tra và liên kết; mọi terminal mới qua service đều có liên kết. Không chạy writer phiên bản cũ song song với BE mới.

## Nghiệm thu

| Bộ đã chạy | Đạt |
| --- | ---: |
| UnifiedSettlementChecks mới | 94 |
| UnifiedWalletChecks, thêm ca migration từ chối dữ liệu mâu thuẫn | 49 |
| UnifiedFundingChecks B3 | 80 |
| PassCodFeeChecks | 45 |
| PickupFeeChecks, đã gồm nhóm con | 163 |
| PickupDepositChecks, đã gồm nhóm con | 193 |
| BankTransferChecks, đã gồm HTTP/SDK | 50 |
| **Tổng BE** | **674** |
| FE API ví phí/ví bán/PASS access | 3 |

Build BE cuối cùng 0 warnings/errors; whitespace check qua. Không cộng lại các nhóm con HTTP/SDK vào tổng.

94 assertion mới lưu tại [unified-wallet-b4-results.json](unified-wallet-b4-results.json), bao gồm:

- 3 khoản giữ hai nguồn và rút hết phần bán hàng còn lại; từ chối rút lấn tiền giữ; giải phóng một khoản trong khi yêu cầu rút còn chờ; trả đúng nguồn và số tiền.
- COD hủy đồng thời từ khách/shop, thu tiền đồng thời, giao lỗi/đang hoàn chưa được trả phí, nhận lại và replay chỉ RELEASE một lần.
- Pickup bị từ chối, hủy PENDING/ACCEPTED, hết hạn PENDING/ACCEPTED bằng worker lặp, hoàn tất đồng thời: mỗi source đúng một terminal và số dư chính xác.
- Lỗi SQL khi CHARGE/RELEASE cho cả COD và pickup: không sót terminal, trạng thái món/đơn và HOLD rollback; retry thành công một lần.
- 6 vòng pickup hoàn tất tranh hủy; 6 vòng COD thu tiền tranh ghi giao thất bại. Mỗi vòng một nhánh thắng; nhánh giao lỗi tiếp tục hoàn/nhận lại để kiểm RELEASE. Lượt chốt pickup CHARGE thắng 6/6, COD CHARGE thắng 2 và nhánh hoàn hàng thắng 4. Các ca hủy/reject/expire/complete riêng kiểm các hướng không được scheduler chọn trong lượt tranh.
- Liên kết nhầm sang HOLD hợp lệ của source khác: ví bị cảnh báo, replay thu phí bị chặn WALLET_SETTLEMENT_INVALID; khôi phục nguồn đúng mới xử lý tiếp.
- Chèn trực tiếp terminal ngược hướng với cùng HOLD bị unique index SQL từ chối. Kết thúc không còn phí giữ/yêu cầu rút chờ/khóa món đang hoạt động. Con trỏ của món SOLD được giữ theo cơ chế trả hàng hiện tại, không coi là khóa đang hoạt động.

49 kiểm tra ví/migration xác minh dữ liệu gốc qua Up/Down, API JWT/no-store/quyền PASS và hai ca lịch sử lỗi: số terminal không khớp HOLD, CHARGE và RELEASE cùng source. Cập nhật bị từ chối và lịch sử gốc được giữ nguyên sau thử lại. Các bộ còn lại hồi quy tiền cọc, hoàn/chi ngân hàng giả, snapshot và tranh số dư của B3.

Toàn bộ kiểm thử tài chính dùng SQL database tạm riêng và provider mô phỏng, không chuyển tiền thật. Đây không phải kiểm thử tải lớn, toàn bộ cách sắp lịch hoặc nghiệm thu ngân hàng thật. FE chưa gộp trang ví; phần đó thuộc B5.

## DB local và sử dụng

Backup COPY_ONLY/CHECKSUM đã qua RESTORE VERIFYONLY trước migration:

`C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\DoosiiDb_before_UnifiedWalletB4_20261118_9E111E5812EA41E4BE838B5D545D5132.bak`

Baseline: migration B3, 0 fee entries/tổng tiền 0, 0 funding/tổng EARNINGS 0, 0 withdrawals/tổng tiền rút 0. Đã áp dụng migration B4 bằng design factory DAL; không chạy API/seeders hoặc thay cấu hình thanh toán. Đối chiếu sau cập nhật: đúng migration B4, các số lượng/tổng tiền giữ nguyên, unique index hoạt động, terminal thiếu liên kết = 0. Không còn database thử DooSii sau nghiệm thu. Không ghi tiền giả vào DB ứng dụng.

Khởi động lại BE bằng code mới để sử dụng. Không khởi động writer cũ khi B4 đang vận hành; không xóa liên kết/nguồn phí để thử lại một giao dịch lỗi, phải đối soát chứng từ gốc.

Chạy lại bộ mới từ BE:

```powershell
dotnet build tests/Doosii.UnifiedSettlementChecks --artifacts-path .build-part7/unified-b4-checks
dotnet .build-part7/unified-b4-checks/bin/Doosii.UnifiedSettlementChecks/debug/Doosii.UnifiedSettlementChecks.dll
```

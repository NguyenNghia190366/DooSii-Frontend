# B2 — Bộ xử lý số dư ví dùng chung ở BE

Cập nhật sau đó: [B3](unified-wallet-b3.md) đã bật dùng tiền bán hàng khả dụng để giữ phí. Các mô tả chưa bật mixed funding dưới đây ghi nhận trạng thái khi hoàn thành B2, không phải chính sách mới nhất.

Hoàn thành ngày 18/11/2026 cho shop và cá nhân PASS đã xác minh. Hai API ví dùng chung cách tính tiền; dữ liệu giao dịch gốc và các route hiện có được giữ lại. Chưa gộp giao diện, chưa bật lấy tiền bán hàng để tạo khoản giữ phí mới (B3/B4).

## Thay đổi BE

- `UnifiedWalletBalanceService` tính số dư tiền bán hàng và phí từ cùng nguồn chứng từ, một thời điểm UTC. Summary công khai chạy trong transaction Serializable và khóa chủ ví; caller đang có transaction được dùng lại, không mở transaction lồng nhau.
- `WalletService.CalculateAsync` dùng bộ tính chung. Tạo/duyệt rút tiền, kiểm tra trước chi ngân hàng, phí sự kiện, giữ phí COD shop/PASS và giữ món tại shop đều dùng kết quả mới. Không dùng tiền nạp để che thiếu hụt tiền bán hàng.
- Giữ nguyên điều kiện giải ngân đơn online/cọc, số tiền rút tối thiểu, CCCD và kiểm tra ngân hàng cá nhân. Tiền mặt COD và trả tại quầy không thành tiền có thể rút trong ví.
- `order.FeeHoldFundings` ghi một phân bổ cho mỗi HOLD: tổng phí, phần tiền nạp, phần tiền bán và chủ tiền. HOLD mới ở B2 ghi toàn bộ từ tiền nạp trong cùng transaction với đơn, khóa món và sổ phí. Lỗi ghi phân bổ rollback cả giao dịch.
- Reader đã nhận biết phần phí giữ/thu từ EARNINGS để không tính hai lần. Nếu gặp dữ liệu mixed funding trong B2, số dư vẫn được phản ánh theo nguồn nhưng đánh dấu cần đối soát và chặn chi mới, vì tính năng này chưa được bật.

## Contract API

### GET `/api/seller/wallet`

Giữ nguyên `ApiResponse`, quyền hiện tại trong DB và `Cache-Control: no-store`.

| Trường | Ý nghĩa |
| --- | --- |
| `availableBalance` | Tiền bán hàng có thể rút, sau khi loại tiền giữ/thu phí từ nguồn bán hàng; giữ nghĩa cũ |
| `topUpAvailableBalance` | Tiền nạp phí còn khả dụng; giữ số âm nếu cần đối soát |
| `feeSpendableBalance` | Tiền được dùng tạo khoản giữ phí ở phiên bản hiện tại; **B2 chỉ gồm tiền nạp khả dụng** |
| `feeHeldBalance` | Tổng phí đang giữ, không gồm đã CHARGE/RELEASE |
| `topUpFeeHeldBalance`, `earningsFeeHeldBalance` | Phần đang giữ theo từng nguồn |
| `deficitAmount`, `topUpDeficitAmount` | Thiếu hụt riêng của nguồn bán hàng và tiền nạp |
| `requiresReconciliation` | Thiếu hụt, tiền bán lẻ chưa xử lý, nguồn sai chủ/sai số tiền hoặc mixed funding chưa được hỗ trợ |
| `canWithdraw` | Quyền xét theo số dư, trạng thái đối soát, tối thiểu 50.000đ và không có khoản rút đang chờ; action vẫn kiểm tra ngân hàng/CCCD |
| `canHoldFee` | Ví hợp lệ và có tiền trả phí; action vẫn kiểm tra đủ phí của đơn cụ thể |
| `earningsFeeFundingEnabled` | `false` ở B2, không thể bật từ client |
| `serverTime` | Thời điểm UTC dùng xét số dư/đủ hạn |

Giữ các field lịch sử, doanh thu, ký quỹ, chờ giải ngân và chờ rút. Các khoản này không được cộng lại thành số dư có thể tiêu. Khi cần đối soát, `canWithdraw`/`canHoldFee` là false dù một nguồn vẫn còn tiền.

### GET `/api/seller/cod-fee-wallet?page=1`

Giữ `availableBalance` là tiền nạp khả dụng, `heldBalance`, `chargedFees`, tổng nạp/hoàn và `items` phân trang cũ. Bổ sung `withdrawableBalance`, `feeSpendableBalance`, hai phần giữ phí, thiếu hụt từng nguồn, `earningsFeeFundingEnabled` và `serverTime`. Các con số tương ứng khớp API ví bán hàng khi dữ liệu không thay đổi giữa hai request.

Ví dụ có 100.000đ tiền bán khả dụng và 20.000đ tiền nạp: B2 trả `availableBalance=100000`, `topUpAvailableBalance=20000`, `feeSpendableBalance=20000`, `earningsFeeFundingEnabled=false`. Sau khi B3 và B4 được triển khai/kiểm thử cùng nhau mới đổi chính sách dùng tiền bán để trả phí, khi đó tổng có thể trả phí là 120.000đ. Không hiển thị 120.000đ như số tiền đã tiêu được trong B2.

## Bảo toàn dữ liệu và migration

Migration: `20261117175133_AddFeeHoldFundings` (mã thời gian UTC). Chỉ thêm bảng/index/FK/CHECK và ghi phân bổ cho HOLD cũ: TopUpAmount = TotalAmount = số tiền gốc, EarningsAmount = 0. Không đổi các entry gốc, đơn, yêu cầu rút, PayOS namespace, receipt hoặc lệnh ngân hàng. Down bị chặn với SQL 51060 nếu có bất kỳ lịch sử lấy phí từ EARNINGS.

Giữ fallback các HOLD chưa có phân bổ là tiền nạp ở giai đoạn B2 để tương thích dữ liệu cũ/writer chưa nâng cấp. Trước bật B3 phải dừng writer cũ, quét bù thiếu allocation và khóa đường fallback; không chạy writer cũ khi đã có mixed funding.

Đã backup COPY_ONLY/CHECKSUM và RESTORE VERIFYONLY trước khi áp dụng trên DB local:

`C:\Program Files\Microsoft SQL Server\MSSQL16.MSSQLSERVER\MSSQL\Backup\DoosiiDb_before_UnifiedWalletB2_20261118_EAB88C63A6AC40B8804B97CE8A552684.bak`

Đã áp dụng migration lên DoosiiDb bằng design factory DAL, không khởi động API/seeders/worker. Đối chiếu trước/sau: 0 fee entries, tổng phí 0; 0 withdrawal requests, tổng tiền rút 0; sau migration 0 funding rows. Dữ liệu lịch sử có số dư khác 0 được kiểm chứng bằng fixture riêng, không ghi tiền giả vào DB ứng dụng.

**Khởi động lại BE bằng code mới** để các API sử dụng reader mới. Không đổi cấu hình/secret, không chuyển tiền hoặc gọi PayOS/chi trả thật.

## Nghiệm thu

| Bộ đã chạy | Số kiểm tra đạt |
| --- | ---: |
| UnifiedWalletChecks mới: migration/Down/Up, số dư, lịch sử, SQL rollback và HTTP/JWT | 46 |
| CodFeeWalletChecks | 25 |
| PersonalWalletChecks | 36 |
| PassCodFeeChecks | 45 |
| PickupFeeChecks (gồm các nhóm con) | 163 |
| PickupDepositChecks (gồm các nhóm con HTTP/B5) | 193 |
| BankTransferChecks (đã gồm HTTP/SDK) | 50 |
| **Tổng BE, không cộng lặp nhóm con** | **558** |
| FE adapter ví phí/ví bán/PASS access | 3 |

Build BE cuối cùng 0 warnings/errors; git diff whitespace check qua. Bộ mới kiểm: ảnh chụp đầy đủ từng field/ID ledger trước–sau migration, HOLD đang mở/đã thu/đã trả, snapshot số dư, phí sự kiện, tiền rút PENDING/APPROVED, tiền chưa đủ hạn, phân quyền/giả userId/no-store/thu hồi CCCD, lỗi insert funding rollback đơn–món–HOLD, thiếu hụt không bù chéo, tiền lẻ không làm tròn, nguồn sai chủ, CHECK âm và Down chặn xóa mixed history. Nghiệm thu cũ tiếp tục kiểm tiền cọc, rút, hoàn, tranh mua và lỗi gateway.

Tất cả bộ SQL dùng database tạm riêng, provider mô phỏng, đã dọn sau khi chạy. Kiểm tra SQL cuối không còn database của các lượt nghiệm thu liên quan. Không chạy kiểm thử thanh toán/chi tiền thật hoặc nghiệm thu giao diện ví chung; giao diện thuộc B5.

Chạy lại bộ mới từ BE:

```powershell
dotnet build tests/Doosii.UnifiedWalletChecks --artifacts-path .build-part7/unified-b2-checks
dotnet .build-part7/unified-b2-checks/bin/Doosii.UnifiedWalletChecks/debug/Doosii.UnifiedWalletChecks.dll
```

**Tiếp theo B3/B4:** mở phân bổ phí từ hai nguồn và hoàn thiện thu/trả nguồn gốc. Hiện B2 giữ an toàn hành vi cũ trong khi thống nhất các API và chuẩn bị dữ liệu cần thiết.

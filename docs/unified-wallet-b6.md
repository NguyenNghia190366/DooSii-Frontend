# B6 — Nghiệm thu và chuyển đổi Ví DooSii

Ngày: **18/11/2026**. Kết quả: **788 kiểm tra BE / 10 bộ + 190 kiểm tra FE đạt**. Các lần build BE đều 0 warning, 0 error. Toàn bộ thanh toán/chi tiền dùng gateway giả trong DB kiểm thử riêng; không chuyển tiền thật.

## Ma trận nghiệm thu

| Bộ BE | Đạt | Phạm vi chính |
| --- | ---: | --- |
| UnifiedConversion | 69 | Chuyển đổi với COD shop/PASS, giữ món, đơn online chưa/trả tiền, escrow và yêu cầu rút đang tồn tại; đối chiếu trước–sau, tiếp tục xử lý đơn cũ |
| UnifiedWallet | 65 | Lịch sử cũ, backfill, từ chối lịch sử mâu thuẫn, quyền, phân trang, API ví thống nhất |
| UnifiedFunding | 80 | Nguồn tiền nạp, bán hàng, hỗn hợp; thiếu tiền, tranh số dư COD/giữ món/rút tiền, rollback giao dịch |
| UnifiedSettlement | 94 | Thu/trả đúng nguồn và đúng HOLD; giao lỗi/hoàn về, hết hạn, thao tác trùng và tranh thu–trả |
| CodFeeTopUp | 43 | Webhook có chữ ký, gửi đồng thời/trùng, sai tiền/tài khoản, tiền muộn và không cộng trùng |
| PassOnline | 140 | COD tranh online cùng món, nhiều đơn tranh phí, khiếu nại, hoàn tiền/trả hàng và rút tiền cá nhân |
| PersonalWallet | 36 | Quyền PASS đã xác minh, ngân hàng nhận tiền riêng, số dư/rút và quyền bị thu hồi |
| BankTransfer | 50 | Chi tiền lỗi/timeout, đối soát bằng mã gốc, chống gửi lại, duyệt không đồng nghĩa đã trả tiền |
| OnlinePayment | 89 | Thanh toán shop, webhook, giao hàng, tiền muộn và xử lý ngoại lệ |
| PickupAcceptance | 122 | Tranh món COD/online/giữ tại shop, tranh số dư, cọc, webhook trùng, hết hạn và hoàn/chi |
| **Tổng BE** | **788** | Các bộ dùng DB GUID riêng; đã dọn sau chạy |

FE chạy lại `npm test`: **190/190**, không skip/fail. B6 không sửa giao diện nên không chạy lại nghiệm thu hình ảnh B5 hoặc tuyên bố đã thử ngân hàng thật.

## Chuyển đổi và bảo toàn dữ liệu

Thêm bộ `Doosii.UnifiedConversionChecks`: tạo đơn bằng service thật trong DB riêng, đưa các khoản giữ **chỉ dùng tiền nạp** về schema trước hợp nhất rồi nâng tới migration hiện có `20261118010646_LinkFeeSettlementToHold`. Đây là diễn tập chuyển đổi, không phải khuyến nghị rollback DB thật.

So toàn bộ cột, thứ tự ổn định của đơn/chi tiết, sản phẩm/khóa, giữ món, escrow, yêu cầu rút, bài PASS/thông tin/khóa PASS và các trường sổ phí gốc. SHA-256 trước và sau cùng bằng:

```text
05DBB5B6EC79CB7E314292D6CD9C3D9D2F90A35FDD2DC174D9EFF3367EA1E774
```

Sau nâng cấp, đơn COD shop tiếp tục hủy/thu/giao lỗi–hoàn về; PASS cá nhân tiếp tục hủy/thu và giải phóng đúng khóa; giữ món tiếp tục hủy/nhận; yêu cầu rút chờ vẫn xử lý được; webhook của đơn online đã trả tiền trước nâng cấp chạy lại mà chỉ có một escrow và một chứng từ thanh toán.

## Bảo toàn tiền theo từng nguồn

Ngoài kiểm tra tổng khả dụng, kiểm tra độc lập:

- Tiền nạp khả dụng + tiền nạp đang giữ + phí đã thu từ tiền nạp = nạp ròng.
- Tiền bán khả dụng + tiền bán đang giữ phí + phí đã thu từ tiền bán + rút chờ/đã duyệt = **150.000đ tiền bán trưởng thành đã seed**.
- Tổng giữ bằng hai nguồn cộng lại; mỗi HOLD có đúng một phân bổ và tối đa một kết quả thu/trả.

Công thức thứ hai áp dụng fixture này (không có phí thông báo, tiền bán chờ trưởng thành hoặc khoản thu khác). Không dùng nó thay quy tắc tính số dư đầy đủ trong hệ thống. Tiền COD khách trả trực tiếp không tự cộng thành tiền bán trong ví; escrow/chứng từ online được kiểm tra riêng.

Ví dụ dữ liệu giả cho shop:

| Chặng | Tiền bán khả dụng | Tiền nạp khả dụng | Giữ phí | Rút chờ |
| --- | ---: | ---: | ---: | ---: |
| Trước chuyển đổi | 100.000 | 37.500 | 12.500 | 50.000 |
| Sau chuyển đổi | 100.000 | 37.500 | 12.500 | 50.000 |
| Sau xử lý các đơn cũ và từ chối rút | 150.000 | 45.000 | 0 | 0 |
| Giữ hỗn hợp 1.000 nạp + 1.500 bán | 146.000 | 0 | 2.500 | 0 |
| Trả khoản giữ hỗn hợp | 147.500 | 1.000 | 0 | 0 |

Các chặng có thêm kịch bản thu phí và hoàn nguồn thử ở giữa; bảng không mô tả một giao dịch liên tục. Toàn bộ số dư và phí đã thu theo từng chặng nằm trong JSON kết quả.

## Điều chỉnh trong B6

- Bổ sung bộ chuyển đổi 69 kiểm tra và script chạy 10 bộ, lưu log/kết quả; runner dùng kết quả tổng cuối cùng để không đếm nhầm HTTP/SDK lồng bên trong.
- Cập nhật bài test PASS cũ vốn coi tiền bán không thể trả phí: tạo một yêu cầu rút giữ toàn bộ tiền bán, rồi cho nhiều đơn tranh 2.500đ tiền nạp còn lại. Sau khi từ chối rút, tiền bán trở lại đúng số ban đầu. Giữ nguyên yêu cầu một đơn COD thắng, hai đơn online độc lập.
- Thêm SQL postflight chỉ đọc: phát hiện thiếu/sai phân bổ, nguồn/chủ sai và terminal sai/trùng. Có lỗi thì trả mã thất bại; không tự sửa dữ liệu.
- Không thay code tính tiền nghiệp vụ, không thêm migration hoặc thay connection string.

## Đối soát DB local hiện có

DB local đã ở migration đích từ B4 nên không nâng/hạ schema trong B6. Số tổng hợp trước–sau từ postflight giống nhau và **0 lỗi toàn vẹn**. Mã băm hai bản đọc:

```text
643C5CEC9D2F67A56D9EE7D0CD432B90F38C4DFB956088382D5A32B4635264B3
```

DB này có 0 bút toán phí/phân bổ/yêu cầu rút, cùng các đơn tiền mặt cũ; các tổng trạng thái đơn, escrow và giữ món không đổi. Vì vậy bằng chứng cho **khoản giữ có số dư khác 0 khi chuyển đổi** đến từ DB diễn tập ở trên, không gán cho dữ liệu local rỗng.

## Tái chạy và chuyển môi trường

Tại BE:

```powershell
./tests/run-unified-wallet-b6.ps1
sqlcmd -S localhost -E -C -d DoosiiDb -b -i documents/unified-wallet-b6-postflight.sql
```

Tại FE: `npm test`. Log từng bộ ở `BE/.build-part7/unified-b6-*.log` và bản tổng ở `BE/.build-part7/unified-b6-suite-results.json`. Với cùng lượt chạy bị gián đoạn do runner, có thể dùng `-StartAt <tên bộ>`; không dùng kết quả cũ nếu đã sửa code liên quan.

Xem [kết quả chi tiết](unified-wallet-b6-results.json) và quy trình chuyển môi trường tại `BE/documents/unified-wallet-b6-conversion-runbook.md`: baseline/backup, kiểm soát cửa sổ ghi tiền, migration, postflight rồi mở lại giao dịch. **Chưa triển khai production, chưa nghiệm thu ngân hàng thật hoặc thử tải lớn.**

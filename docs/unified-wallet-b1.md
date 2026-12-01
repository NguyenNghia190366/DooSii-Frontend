# B1 — Rà soát và chốt cấu trúc Ví DooSii

Hoàn thành thiết kế ngày 18/11/2026. Chưa thay giao diện, API hoặc số dư; chưa bật dùng tiền bán hàng trả phí COD.

## Kết luận

Một trang Ví DooSii cho shop và người bán PASS đã xác minh; tài khoản ví theo UserId. Bên trong giữ hai nguồn tiền với quyền sử dụng khác nhau:

| Nguồn | Trả phí COD / giữ món miễn cọc | Rút ngân hàng |
| --- | --- | --- |
| Tiền nạp đã được webhook xác nhận | Có, ưu tiên dùng trước | Chưa mở |
| Tiền bán hàng đã giải ngân và còn khả dụng | Có, dùng phần còn thiếu | Có, theo điều kiện rút hiện tại |
| Tiền chờ giải ngân, tranh chấp hoặc đang giữ | Không dùng lại | Không |

Phí sự kiện khui kiện vẫn lấy tiền bán hàng như hiện tại. Đơn online/giữ món có cọc giữ nguyên cách trừ hoa hồng, không bị giữ thêm phí ví. Tiền COD do người bán thu và phần trả trực tiếp tại shop không tự thành tiền trong ví web.

## Cách bảo toàn tiền

Code hiện tại lưu ví phí trong sổ CodFeeEntries; tiền bán hàng được tính từ đơn, ký quỹ/cọc, yêu cầu rút và phí sự kiện. Vì vậy không gộp bằng cách chép hoặc cộng số dư vào một dòng TOP_UP mới.

Thiết kế chọn bổ sung bảng FeeHoldFundings: mỗi khoản HOLD có một phân bổ bất biến cho biết lấy bao nhiêu từ tiền nạp và tiền bán. CHARGE/RELEASE vẫn chốt một khoản phí gốc. Hủy trả đúng nguồn; thu phí không trừ available lần hai. Bảng này mới là thiết kế, chưa được tạo ở B1.

Ví dụ 1.000đ tiền nạp + 10.000đ tiền bán, giữ phí 2.500đ:

- Giữ 1.000đ tiền nạp và 1.500đ tiền bán; còn rút được 8.500đ.
- Hủy đủ điều kiện: trả đúng 1.000đ và 1.500đ về từng nguồn.
- Hoàn tất: thu khoản giữ một lần; số có thể rút vẫn 8.500đ.

Rút, COD, giữ món và đăng sự kiện phải dùng cùng phép tính/khóa số dư để không tiêu trùng tiền. Giữ nguyên kiểm tra CCCD/ngân hàng của cá nhân. Lệnh rút đã duyệt nhưng chi thất bại/timeout không tự trả tiền vào số dư.

## Hiển thị dự kiến ở B5

- Có thể rút: chỉ tiền bán hàng còn khả dụng.
- Có thể trả phí: tiền nạp còn khả dụng + tiền bán còn khả dụng.
- Phí đang giữ, có phân bổ từng nguồn.
- Tiền chờ giải ngân, tranh chấp và yêu cầu rút hiển thị riêng.
- Một lịch sử giao dịch có nguồn và liên kết đơn/lượt giữ; giữ các chức năng nạp PayOS và rút. FE không tự tính số dư hoặc nhận quyền quyết định tiền từ dữ liệu local.

## Chuyển đổi và bước tiếp theo

HOLD lịch sử được phân bổ 100% tiền nạp, 0% tiền bán; giữ nguyên ID, số tiền và kết quả chốt. Không tạo lại chứng từ ngân hàng hoặc xóa lịch sử. Phải đối chiếu trước/sau trên bản restore, backup trước khi áp dụng DB thật, và không chạy writer cũ cùng mixed funding. Khi đã có giữ phí từ tiền bán, không rollback về cách tính cũ.

**B2:** thêm model/migration và reader dùng chung; mở rộng API mà vẫn giữ nghĩa số dư cũ. **B3/B4:** phân bổ rồi thu/trả phí đúng nguồn, kiểm tra rút/sự kiện/chi. Chỉ bật mixed funding khi cả B3 và B4 đã sẵn sàng. **B5/B6:** giao diện chung và nghiệm thu cạnh tranh, lỗi, webhook và chuyển đổi dữ liệu.

Thiết kế chi tiết, công thức, điểm tích hợp và ma trận nghiệm thu nằm ở [BE/documents/unified-wallet-b1-design.md](../../BE/documents/unified-wallet-b1-design.md). Script [preflight](../../BE/documents/unified-wallet-b1-preflight.sql) chỉ đọc schema cũ để kiểm sổ phí và mô phỏng đối chiếu backfill; chưa chạy trên DB thật, không thay thế baseline tiền bán tính bằng service.

B1 chỉ thêm tài liệu và script SQL read-only. Chưa sửa code ứng dụng, chưa chạy migration, không thay cấu hình hoặc di chuyển tiền. Chưa có tuyên bố kiểm thử chức năng ví chung đã đạt; nghiệm thu cũ của hai ví là dữ liệu tham khảo cho hồi quy sau này.

Đã kiểm tra các liên kết tài liệu và cú pháp script bằng SQL Server `SET PARSEONLY ON` trên master, exit code 0; không thực thi truy vấn preflight. Kiểm tra này chỉ xác nhận cú pháp, chưa xác nhận binding schema, dữ liệu hoặc số dư. Không chạy lại build/unit tests ở B1 vì không thay code ứng dụng.

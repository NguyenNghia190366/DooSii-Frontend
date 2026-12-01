# Báo giá và giao nhận PASS

Hoàn thiện tháng 11/2026, tiếp nối B2 PASS COD.

## Cấu hình trên bài PASS

Người bán nhập tỉnh/thành gửi, địa chỉ gửi và hai mức phí ship: cùng tỉnh/thành, khác tỉnh/thành. Cho phép 0đ; phí là số nguyên VND từ 0 đến 100.000.000đ. BE kiểm tra mã tỉnh theo danh mục hiện có, không đoán từ địa chỉ chữ. Đây là phí người bán cấu hình, không gọi API vận chuyển hay tự tạo vận đơn.

Bài cũ giữ nguyên dữ liệu. Bài chưa cấu hình đầy đủ không nhận đơn mới; người bán cần sửa bài để bổ sung. Không dùng lại phí ship toàn hệ thống làm giá mặc định cho PASS.

Địa chỉ gửi chi tiết chỉ trả cho chủ bài khi đọc bài, không công khai trong feed/detail. Báo giá mua hàng cho người đã đăng nhập có nơi gửi để kiểm tra trước khi đặt.

## Báo giá trước khi đặt

Khách chọn tỉnh/thành và nhập địa chỉ nhận. BE tính giá web (giá gốc + phí 2,5%), chọn phí ship, trả nơi gửi/nhận và tổng COD. FE tải lại báo giá khi đổi nơi nhận, chờ ngừng nhập địa chỉ 400ms trước khi gửi; không cho đặt theo địa chỉ cũ.

Yêu cầu đặt phải có phiên bản bài, mã báo giá và tổng tiền khách đã xem. BE tự tính lại trong giao dịch giữ món/giữ phí, không tin số tiền FE gửi. Mã báo giá bao gồm nơi gửi, nơi nhận, giá, ship và phiên bản bài; số tiền được chuẩn hóa định dạng để `30000` và `30000.00` có cùng ý nghĩa. Sửa địa chỉ, phí, giá hoặc bài sau báo giá thì khách phải tải lại nếu dữ liệu không còn khớp.

Mỗi đơn lưu giá sản phẩm, phí ship, tổng tiền, tỉnh/thành và địa chỉ gửi/nhận, phương thức tự gửi và phiên bản báo giá. Đọc đơn dùng dữ liệu đã lưu, không lấy lại giá/địa chỉ mới từ bài. Đơn cũ không bị ghi đè hay suy diễn thêm nơi gửi.

## Giao nhận

Người PASS tự gửi, nhập hãng và mã vận đơn như luồng hiện có. Phí ship đã nằm trong tiền COD khách trả. Giữ/thu/trả hoa hồng vẫn dùng cơ chế B2; giao lỗi chưa trả phí cho tới khi nhận lại hàng hợp lệ. Chỉnh bài sau khi hủy/hoàn không làm thay đổi đơn lịch sử.

## Nghiệm thu

Kết quả: 45 checks PASS, 44 checks nguồn đơn/snapshot, 97 HTTP/behavioral checks cộng đồng và 170 tests FE đều qua. Build BE 0 warnings / 0 errors; lint, SSR và build FE qua (cảnh báo bundle lớn vẫn như trước).

- PASS SQL: báo giá thiếu cấu hình/nơi nhận, cùng/khác tỉnh, tổng giả mạo, đổi địa chỉ/tỉnh/phí sau báo giá, lịch sử đơn bất biến; tranh mua, tranh ví và hoàn hàng vẫn được kiểm tra cùng luồng.
- Community HTTP/JWT/multipart: lưu cấu hình và mức phí 0đ, chặn mã tỉnh/phí sai, không lộ địa chỉ gửi công khai; dùng storage giả lập.
- Hồi quy nguồn đơn và snapshot; FE unit/API, lint, SSR ví và production build.
- Mọi dữ liệu nghiệm thu dùng DB tạm; không gọi ngân hàng hoặc đơn vị vận chuyển thật.

Migration: `20261109165238_AddPassShippingConfiguration`, thêm 4 cột nullable vào `forum.PassPostInfos`. Không thay schema đơn vì các cột snapshot đã có. Down chặn xóa khi còn cấu hình. Khởi động lại BE bằng code mới sau khi cập nhật DB.

Đã áp dụng migration vào DoosiiDb local sau backup COPY_ONLY + CHECKSUM và RESTORE VERIFYONLY thành công. DB nghiệm thu tạm đã được dọn; không tạo dữ liệu mô phỏng vào DB thật.

Cập nhật tiếp theo: [B4 mở PASS online qua PayOS](pass-online-b4.md), dùng lại báo giá và snapshot này.

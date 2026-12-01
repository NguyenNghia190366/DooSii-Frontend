# Nghiệm thu CCCD — 09/11/2026

## Kết quả

- BE: 48 kiểm tra đạt, gồm 17 kiểm tra HTTP/JWT/multipart/ảnh riêng tư. Build không lỗi, không cảnh báo.
- FE: 161 kiểm tra đạt; lint, build, kiểm tra render CCCD và cộng đồng đạt.
- Dữ liệu hoàn toàn tổng hợp, chạy trên database SQL riêng. Không sử dụng CCCD thật, không upload giấy tờ lên Cloudinary.

## Đã xác nhận qua trình duyệt

1. Đăng nhập tài khoản thử, mở trang xác minh chưa có hồ sơ.
2. Nhập tên/số giả, chọn hai PNG có chữ SYNTHETIC TEST / NOT A REAL ID DOCUMENT, gửi thành công.
3. Trang chuyển sang Đang chờ duyệt, số hiển thị `********0000`, không cho thay hồ sơ đang chờ.
4. Trang tạo PASS chặn hồ sơ chưa được duyệt và cung cấp liên kết xác minh hoặc đăng OTHER.
5. Admin thử mở hàng đợi, xem chi tiết và cả hai ảnh riêng tư thành công.
6. Nhập lý do và bấm từ chối mở đúng hộp xác nhận.

## Nghiệm thu tiếp — hoàn tất vòng giao diện

Đã chạy lại trên database riêng và xác nhận đầy đủ:

1. Admin từ chối, trạng thái đổi thành Hồ sơ bị từ chối kèm giải trình.
2. Người dùng tải lại, nhận đúng lý do và có form gửi lại.
3. Gửi lại hai ảnh tổng hợp thành công, trạng thái trở về Đang chờ duyệt.
4. Admin tải hồ sơ mới: nút duyệt bị khóa khi ảnh đang tải, mở sau khi hai ảnh tải đủ.
5. Admin nhập giải trình, xác nhận duyệt; cả hàng đợi và chi tiết chuyển thành Đã xác minh, được đăng PASS.
6. Người dùng nhận trạng thái duyệt, số CCCD vẫn được che; bấm Đăng PASS mở được đầy đủ form sản phẩm.
7. SQL xác nhận APPROVED, 2 SUBMITTED, 1 REJECTED, 1 APPROVED và các sự kiện VIEW_FRONT/VIEW_BACK; role người dùng vẫn CasualUser.

![Kết quả giao diện với dữ liệu tổng hợp](kyc-approved-20261109.jpg)

Không phát sinh thay đổi mã ứng dụng trong lượt nghiệm thu tiếp này. Số kiểm tra tự động phía trên là kết quả lượt chạy trước, không phải một lượt chạy mới.

## Lịch sử giới hạn công cụ — đã vượt qua

Lượt trước công cụ trình duyệt bị kẹt tại hộp xác nhận từ chối: ảnh/trạng thái báo có confirm, nhưng API dialog/click OK/bàn phím trả về “No dialog is showing”. Lượt tiếp theo đã quan sát được quyết định từ chối và duyệt được ghi nhận, đồng thời hoàn tất vòng giao diện ở trên. Không suy ra thành công chỉ từ kết quả lệnh điều khiển hộp thoại; kết luận dựa trên trạng thái UI và audit SQL sau thao tác.

Các nhánh này đã đạt qua kiểm tra BE, gồm chống duyệt phiên bản cũ, yêu cầu admin xem đủ hai ảnh của lần gửi hiện tại, chống gửi trùng, phân quyền ảnh, trạng thái bị từ chối/gửi lại/được duyệt, và quyền đăng PASS sau duyệt. Đây là xét duyệt thủ công, chưa có xác thực với cơ quan nhà nước/OCR/sinh trắc học.

## Dọn môi trường

Fixture API loopback 5259 và FE 5175 đã dừng. Truy vấn SQL sau dọn xác nhận không còn database `DoosiiPassKycTest_*`; bảng `DoosiiDb.auth.PassVerifications` vẫn có 0 hồ sơ. Không tạo hồ sơ giả được duyệt trong database ứng dụng.

Fixture tái sử dụng: BE `tests/Doosii.PassVerificationChecks/UiHost.cs`, bật bằng tham số `--ui`; chỉ phục vụ kiểm thử cô lập, không phải endpoint của ứng dụng thật.

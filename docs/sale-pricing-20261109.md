# Giá người bán nhập và giá trên web

## Công thức đã triển khai

- Giá gốc = giá người bán nhập, tiếp tục lưu ở Price của listing để không cộng dồn khi mở sửa.
- Phí dịch vụ = giá gốc × 2,5%, làm tròn đến đồng, midpoint làm tròn lên.
- Giá web = giá gốc + phí. Ví dụ 100.000 → 102.500; 10.000 → 10.250.
- Tổng đơn online mới = giá web + phí ship. EscrowFee ghi lại phí đã nằm trong giá, không cộng lần nữa.
- Số dư bán hàng online sau hoàn tất và hết thời gian khiếu nại = giá web + ship − phí = giá gốc + ship.
- Đơn đã tạo giữ nguyên snapshot và cách tính số dư của chính đơn đó; không sửa dữ liệu lịch sử.

## Phạm vi

Ô readonly cập nhật theo mỗi lần nhập ở form shop và PASS; shop nhiều món dùng chung form shop. Các đường đọc công khai sản phẩm, PASS, chat, attachment, giá tối thiểu nhóm và bộ lọc giá dùng giá web. Đường quản lý/sửa shop vẫn trả giá gốc kèm WebsitePrice. PASS trả SellerPrice cho chính tác giả để mở sửa không lấy nhầm giá đã cộng phí. BE tự tính giá đơn, không tin giá web từ FE.

Giá listing có sẵn được hiểu là giá gốc và sẽ hiển thị giá web theo công thức mới khi chạy mã mới. Không cần migration entity; không cập nhật trực tiếp dữ liệu ứng dụng. Backend cần khởi động lại từ bản build mới để FE/BE áp dụng đồng bộ.

## Giới hạn

- PASS online chưa được mở bởi thay đổi này; checkout PASS hiện vẫn COD. Đường chi trả cá nhân còn thuộc phần mở rộng PASS online đã rà soát trước đó.
- COD và đến shop nhận hàng thu tiền ngoài DooSii. Giá niêm yết/đơn mới đã dùng giá web, nhưng hệ thống chưa có cơ chế tự thu hồi khoản phí từ tiền mặt người bán thu. Không khẳng định người bán COD chỉ nhận đúng giá gốc hoặc DooSii đã thu được 2,5%; cần cơ chế đối soát/thu phí COD riêng. Các đơn COD không tạo escrow hay số dư online.
- Kiểm thử giao diện trực tiếp dùng trang harness cô lập tải đúng SalePricePreview của ứng dụng; không phải thao tác đăng sản phẩm thật.

## Kiểm tra

- FE: 164 test đạt; lint/build đạt (build có cảnh báo kích thước bundle).
- BE: build API và các project kiểm tra không lỗi/cảnh báo.
- SQL nguồn đơn/giá/snapshot/tranh mua: 44 kiểm tra đạt, gồm giá công khai/lọc giá, giá quản lý, tổng online và số dư người bán.
- Thanh toán: 89 kiểm tra đạt, gồm 39 HTTP/JWT/controller; gateway giả.
- Cộng đồng: 92 kiểm tra đạt; storage giả. Lỗi xóa được mô phỏng là tình huống kiểm thử có chủ ý.
- Giữ đồ: 246 HTTP/SQL/behavior assertions đạt. Migration guard từ chối bỏ notification đang chờ là tình huống có chủ ý.
- SSR CCCD và cộng đồng đạt.
- Trình duyệt: 100000 → 102.500đ; sửa 10000 → 10.250đ; xóa trống thì ô kết quả trống, không giữ kết quả cũ.

![Bộ hiển thị giá dùng chung trên trang thử](sale-price-preview-20261109.jpg)

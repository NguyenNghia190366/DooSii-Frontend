# B6 — Nghiệm thu xác thực, PASS/ví và form chia sẻ

Ngày nghiệm thu: 21/11/2026. Kết quả: đạt trong môi trường kiểm thử local.

## Phạm vi và môi trường

- Giao diện thật của `MainLayout`, provider xác thực, form CCCD, cổng PASS và
  quyền ví được chạy ở origin thử `http://127.0.0.1:5174` với Axios adapter giả.
  Ảnh, họ tên và số giấy tờ đều là dữ liệu tổng hợp. Không tạo hồ sơ trên DB ứng dụng.
- Bộ BE `Doosii.PassVerificationChecks` chạy service/controller thật cùng JWT,
  multipart và SQL Server trong DB mới `DoosiiPassKycTest_<GUID>`; tự xóa DB thử
  sau khi chạy. Không upload Cloudinary và không dùng hồ sơ người thật.
- Quyền PASS được kiểm tra qua gate dùng chung; quyền ví có API riêng, không
  suy ra từ kết quả duyệt CCCD. Các kiểm tra SSR còn chạy form bài viết thật.

## Kết quả theo luồng

| Hạng mục | Kết quả |
| --- | --- |
| Điều hướng | `/pass` chuyển vào `/community/new?type=pass`; sidebar chọn đúng PASS; trang hồ sơ dùng bố cục denim. Link xác thực chỉ ẩn khi APPROVED. |
| Chưa gửi | Hiện hướng dẫn, hai vùng chọn ảnh và cam đoan; chưa đủ điều kiện thì nút gửi bị khóa. |
| Chờ duyệt | Có tiến trình và nút kiểm tra kết quả; kiểm tra lại gọi API mới; chưa mở PASS. |
| Bị từ chối | Hiện góp ý admin, cho sửa/gửi lại; số CCCD và hai ảnh cần được nhập/chọn lại. |
| Đã duyệt | Mở PASS, ẩn mục xác thực trên sidebar; trang kết quả vẫn truy cập được và dẫn tới PASS/ví. |
| Đang tải / lỗi API | Hiển thị riêng, không gán thành chưa gửi hay bị từ chối, không mở nội dung PASS khi chưa có kết quả hợp lệ. |
| Ảnh CCCD | Chặn WebP, ảnh PNG hỏng; ảnh hợp lệ có preview; bỏ/chọn lại ảnh làm mất cam đoan cũ và khóa gửi cho tới khi đủ điều kiện. Kiểm tra unit có thêm tệp rỗng, quá 5 MB và đúng ngưỡng 5 MB. |
| Giữ bản nháp | Quay lại từ file picker/focus không tải lại hồ sơ editable; ảnh và thông tin đang điền được giữ. |
| Gửi lại | REJECTED → PENDING; multipart giữ số 0 đầu, version và hai tệp. Lỗi mạng giữ dữ liệu, thử lại không đổi requestId. |
| Xung đột 409 | Khóa bản nháp cũ, hiện nút kiểm tra trạng thái mới; tải lại xong có thể tiếp tục theo trạng thái mới. |
| Quyền ví | APPROVED kết hợp LOADING/ERROR/DENIED không mở ví; giá trị sai kiểu `"true"` bị coi là lỗi; chỉ boolean true mở nội dung ví. |
| Đổi tài khoản | Phản hồi APPROVED/ALLOWED trễ của tài khoản cũ không mở PASS hoặc ví của tài khoản mới. |
| Responsive | 360, 390, 768, 1366 và 1920 px không tràn ngang trang; trường nhập/ảnh xếp một cột ở màn hình hẹp, hai cột khi đủ rộng; mục xác thực trên sidebar vẫn trong vùng nhìn thấy. |
| Form chia sẻ B5 | Kiểm tra SSR bảo đảm bỏ nút đổi loại bài và link về cộng đồng ở form tạo bài; giữ lối về shop/bài viết theo ngữ cảnh, multipart và media controls. |

## Các kiểm tra đã chạy

```powershell
# FE
node --test src/lib/passVerification.test.js src/lib/walletIntegration.test.js src/lib/communityIntegration.test.js src/lib/communityWrite.test.js
node scripts/pass-verification-b2-render-check.mjs
node scripts/pass-verification-render-check.mjs
node scripts/personal-wallet-render-check.mjs
node scripts/community-part7-render-check.mjs
npm run lint
npm run build

# BE — console checks, không truyền --ui
dotnet run --project tests/Doosii.PassVerificationChecks --no-restore
```

- 17/17 kiểm tra FE đạt; bốn script SSR đạt.
- 48 kiểm tra BE đạt, trong đó có 17 kiểm tra HTTP/JWT/multipart/ảnh riêng tư.
- Lint đạt; production build đạt. Vẫn có cảnh báo bundle lớn hơn 500 kB và
  thời gian plugin của Vite; không phải lỗi build và chưa tối ưu bundle trong B6.
- Hai script SSR cũ còn kỳ vọng tiêu đề/link của UI trước B2–B4 đã được cập nhật:
  kiểm tra trạng thái LOADING đúng, không kết luận chưa gửi và không mở nội dung ví.
  Không phát hiện lỗi sản phẩm cần sửa trong các ca nghiệm thu trên.

## Bằng chứng và chạy lại UI

- `verification-b6-browser-results.json`: kết quả browser assertions và kích thước bố cục.
- `verification-b6-desktop.jpg`: trang hồ sơ bị từ chối, góp ý admin và vùng nhập/upload.
- `verification-b6-mobile-upload.jpg`: vùng nhập và upload một cột trên mobile.
- `verification-b6-wallet-mobile.jpg`: hồ sơ đã duyệt nhưng API quyền ví lỗi.
- Fixture local: `.build-part7/verification-b6-preview.html` và file JSX cùng tên.
  Chạy Vite ở 127.0.0.1:5174 rồi mở đường dẫn này để đổi trạng thái, ép lỗi mạng,
  409 hoặc phản hồi trễ. Các nút công cụ chỉ tồn tại trong fixture này.

Đây là nghiệm thu local bằng dữ liệu tổng hợp, chưa phải nghiệm thu triển khai
thật với tài khoản người dùng. Không thay migration/cấu hình BE hay dữ liệu ứng dụng.

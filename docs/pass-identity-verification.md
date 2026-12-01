# Xác minh CCCD trước khi đăng/bán PASS — 08/11/2026

## Luồng sử dụng

1. CasualUser vào `/pass-verification` (Hồ sơ cá nhân hoặc Dashboard → Xác thực để bán).
2. Nhập họ tên theo CCCD, số CCCD 12 chữ số và ảnh hai mặt JPG/PNG, tối đa 5 MB/mặt. Dữ liệu thử chỉ dùng thông tin tổng hợp; không có CCCD thật trong bộ test.
3. Gửi thành công chuyển PENDING, chưa cấp quyền PASS. Admin nhận thông báo và mở `/admin/seller-verifications`, hiện dùng API thật thay trang duyệt demo cũ.
4. Admin xem thông tin và mở đủ hai ảnh của đúng lần gửi hiện tại. Backend lưu audit đọc tài liệu; chưa mở đủ hai mặt thì không duyệt APPROVED được. FE còn yêu cầu ảnh tải/giải mã được trước khi bật nút duyệt.
5. Admin chọn APPROVED/REJECTED, nhập giải trình và xác nhận. Quyết định kiểm lại quyền Admin trong DB, version hồ sơ và chặn tự duyệt. Hai người xử lý cùng hồ sơ không được ghi đè.
6. APPROVED cho phép đăng PASS, sửa/mở bán theo quy tắc hiện hành và nhận đơn PASS COD mới, không đổi role CasualUser. REJECTED hiển thị lý do và cho gửi lại hai ảnh/hồ sơ bằng version mới; PENDING/APPROVED không được ghi đè hồ sơ.

Đây là xét duyệt thủ công tài liệu, chưa phải kết nối cơ sở dữ liệu CCCD, OCR, nhận diện khuôn mặt hoặc kiểm chứng người gửi đang sở hữu giấy tờ. Không tự coi việc upload là đã xác minh.

## Điều kiện BE, dữ liệu cũ và phạm vi

- Backend kiểm tra PassVerifications.Status=APPROVED, không tin currentUser.isAbleToSell, dữ liệu localStorage, cờ trong FE hay hồ sơ demo IndexedDB.
- Create/update PASS kiểm trước upload và trước commit. Mở lại bài PASS cũng yêu cầu chủ bài đã được duyệt. OTHER và quyền mua hàng thông thường không đòi CCCD người mua.
- Tạo/báo giá đơn PASS mới kiểm người bán đã được duyệt. Tài khoản mua không bị yêu cầu nộp CCCD chỉ để mua; thông báo ghi rõ người bán chưa xác minh khi bị chặn.
- Bài cũ không bị xóa, không tự cấp APPROVED từ dữ liệu demo. Chủ bài chưa xác minh vẫn ẩn bài được nhưng chưa nhận đơn mới hoặc mở lại bài. Đơn đã tạo trước đó tiếp tục giao/hủy/thu COD theo luồng hiện có.
- Không dùng KYC shop MerchantProfile thay hồ sơ cá nhân; Shopper vẫn không được đăng PASS theo chính sách role hiện tại.

## Bảo vệ CCCD

- Hai bảng riêng `auth.PassVerifications` và `auth.PassVerificationEvents`. Họ tên khai báo, số CCCD, bytes hai ảnh được bảo vệ bằng ASP.NET Data Protection, purpose tách theo user/field. Không có URL ảnh CCCD public hoặc upload Cloudinary trong luồng này.
- API ảnh đòi bearer token và kiểm chủ hồ sơ hoặc Admin hiện tại trong DB. Trả đúng MIME JPG/PNG, `Cache-Control: no-store, private` và `X-Content-Type-Options: nosniff`.
- FE lấy blob có xác thực, tạo object URL chỉ để xem, revoke khi rời trang/đổi hồ sơ. Không ghi CCCD/file vào store dùng chung hoặc localStorage. Ảnh multipart hợp lệ tối đa 5 MB nằm dưới ngưỡng buffer bộ nhớ 6 MB của endpoint.
- Metadata chủ hồ sơ che tám số đầu; queue admin không chứa số đầy đủ hoặc bytes ảnh. Chỉ detail admin có số đầy đủ để đối chiếu. Hồ sơ và UserDto/bài cộng đồng độc lập, không thêm CCCD vào payload công khai.
- Audit lưu người gửi, người đọc mỗi mặt, người quyết định, mốc thời gian và submission ID. Retry cùng ID/nội dung không tạo lần gửi mới; ID cũ trong lịch sử không được tái dùng để tận dụng bằng chứng đọc ảnh cũ. Sửa quyết định phải qua quy trình hỗ trợ riêng; chưa có nút đổi giấy tờ khi đã APPROVED hoặc tự thu hồi KYC ngoài khóa tài khoản hiện có.
- Ngoài Development, ứng dụng yêu cầu key ring có đường dẫn tuyệt đối bền vững và bảo vệ bằng Windows DPAPI hoặc certificate; Linux cần certificate. Giữ key ring cùng kế hoạch sao lưu/khôi phục DB, không xóa key cũ khi có hồ sơ đã mã hóa. Mất key thì không thể đọc hồ sơ và hệ thống không được tự duyệt.
- Chưa có cơ chế tự đối chiếu trùng số CCCD giữa các tài khoản hoặc lịch tự xóa giấy tờ. Việc giữ/xóa hồ sơ và xử lý đổi giấy tờ cần quy trình vận hành riêng; không tuyên bố đây là eKYC tự động.

## API

| Route | Quyền |
|---|---|
| GET/POST `/api/pass-verification/me` | CasualUser đọc trạng thái/gửi multipart |
| GET `/api/pass-verification/{userId}/images/{front\|back}` | Chủ hồ sơ hoặc Admin hiện tại |
| GET `/api/pass-verification/admin?page=1` | Admin, phân trang 20 |
| GET `/api/pass-verification/admin/{userId}` | Admin xem thông tin riêng |
| POST `/api/pass-verification/admin/{userId}/review` | Admin, version/note/decision và audit xem ảnh |

## Kiểm chứng

- 48 kiểm tra SQL/service, gồm 17 HTTP/JWT/multipart: chưa xác minh/chờ/từ chối bị chặn, được duyệt đăng và nhận đơn PASS, OTHER vẫn hoạt động; số bắt đầu bằng 0; file giả, retry, dữ liệu mã hóa, che số, quyền ảnh/cache, đọc hai mặt, version cũ, resubmit, ID lịch sử, quyền admin giả/thu hồi và Banned.
- Hồi quy đạt: community 92; nguồn đơn/PASS 37; pickup/PASS/tranh mua 247 assertions trong lượt này (số ca có thể lệch một theo nhánh thắng của cuộc đua). Fixtures được cấp trạng thái APPROVED tổng hợp trong DB thử; không nới điều kiện ứng dụng để vượt test.
- FE 161 tests, lint và build đạt; SSR kiểm tra gate PASS, OTHER không bị chặn, trang riêng tư, quyền admin, ảnh private và nút duyệt chưa bật trước khi xem ảnh. Chưa kiểm thử click toàn luồng trên trình duyệt. Cảnh báo bundle lớn hiện có vẫn còn.
- BE build 0 warnings/errors, model khớp migrations trong DB thử. Không dùng/upload CCCD thật, không tự duyệt người dùng ứng dụng.

## Local đã cập nhật

- Sao lưu COPY_ONLY/CHECKSUM + RESTORE VERIFYONLY trước cập nhật; đường dẫn ở BE/.build-part7/backups/latest-pass-verification-backup.txt.
- Migrations `20261108074936_AddPassVerifications`, `20261108075315_AddPassVerificationAuditRevision` đã áp dụng lên DoosiiDb. Sau cập nhật có 0 hồ sơ KYC, vẫn 3 bài cộng đồng và 5 đơn.
- BE chạy từ BE/.build-part7/pass-kyc-live, HTTPS 7117, kênh chi vẫn bị ép tắt. FE chạy cổng 5173; log/PID ở FE/.codex-tmp/pass-kyc. Không đổi khóa Cloudinary/PayOS hoặc connection string.
- Không chuyển hồ sơ demo sang hồ sơ được duyệt thật. Người dùng hiện có phải gửi hồ sơ và được admin đối chiếu.

Chạy test từ BE:

```powershell
dotnet build tests/Doosii.PassVerificationChecks --no-restore -p:OutputPath=D:/Summer26/EXE101/CheckPoint3MVP/BE/.build-part7/pass-kyc-release-checks/
dotnet .build-part7/pass-kyc-release-checks/Doosii.PassVerificationChecks.dll
```

# B11 — Sự kiện khui kiện của shop

## Luồng FE

- Shopper: Dashboard → Sự kiện khui kiện, hoặc Quản lý shop → Đăng và quản lý sự kiện khui kiện, route `/shop-management/events`.
- Form tiêu đề, ngày giờ, mô tả, banner tùy chọn (file JPG/PNG/WebP ≤5MB hoặc HTTPS URL). Xem lại tiêu đề/giờ/phí trước khi bấm xác nhận đăng và trừ phí.
- Context lấy shop thật, số dư ví và phí/quota từ BE. Không cho gửi khi chưa tải được dữ liệu, shop inactive, thiếu số dư hoặc hết lượt. BE vẫn kiểm tra lại KYC và số dư.
- Khách: `/events` qua navbar Khui kiện; trang chủ guest và dashboard CasualUser có 3 sự kiện gần nhất. Trang shop có tab Sự kiện khui kiện, lọc từ BE trước giới hạn 20.
- Card có ngày giờ, tên shop, địa chỉ, mô tả, banner nếu hợp lệ, link shop/bản đồ. Lịch sử chủ shop có phí, phương thức, trạng thái và ngày đăng; sự kiện qua giờ vẫn ở lịch sử.
- Resource có loading/error/retry/empty và tải lại. Đổi tài khoản/unmount hủy đọc, key theo user/epoch; mutation/ảnh gắn sessionEpoch. Không lưu dữ liệu ví hay form vào localStorage.

## API

| Method | Endpoint | Sử dụng |
|---|---|---|
| GET | `/api/announcements/upcoming?storeId=...` | Public, tối đa 20 sự kiện tương lai, xếp theo EventTime/Id |
| GET | `/api/seller/announcements` | Lịch sử riêng người bán từ JWT |
| GET | `/api/seller/announcements/options` | Phí hiện tại, giới hạn/ngày, lượt còn và thời điểm mở lượt mới |
| POST | `/api/seller/announcements` | `storeId,title,description,bannerUrl,eventTime,paymentMethod,expectedFee,clientRequestId` |

Axios publicRequest chỉ dùng cho public upcoming; history/options/write dùng auth client chung. FE nhập datetime-local theo múi giờ thiết bị, chuyển thành ISO UTC khi gửi. BE trả timestamp có Z, FE hiển thị giờ thiết bị và ghi rõ múi giờ trong form. Giới hạn hiện có 2 lượt/shop/ngày UTC; UI hiển thị mốc reset quy đổi sang giờ thiết bị (07:00 tại Việt Nam).

## Ghi dữ liệu và thu phí

- Chỉ mở WALLET; phí 50.000 VND theo chính sách BE hiện tại. FE lấy giá từ options và gửi expectedFee; lệch phí phải tải lại form.
- Nhánh PAYOS trước đây dùng URL/QR mô phỏng và tự PAID_ACTIVE đã bị chặn ở service. Public chỉ lấy các bản ghi WALLET/PAID_ACTIVE, không quảng bá PAYOS mô phỏng cũ.
- Kiểm tra role Shopper hiện tại ở DB; đúng chủ shop, shop active, hồ sơ KYC APPROVED, thời gian tương lai, title/description/URL hợp lệ.
- Dùng cùng khóa seller/order trong transaction như rút tiền. Kiểm tra quota, quỹ khả dụng đủ và lưu sự kiện PAID_ACTIVE cùng giao dịch. Ví khấu trừ bằng bản ghi phí announcement đã lưu.
- UUID ClientRequestId unique theo seller: cùng UUID/nội dung trả bản ghi cũ, không thêm phí hoặc gửi lại notification; đổi nội dung cùng UUID →409.
- FE giữ nguyên payload+UUID sau lỗi mạng/5xx để gửi lại đúng yêu cầu, khóa sửa nội dung khi chưa rõ kết quả. Sau khi chuyển trang/reload, cần xem lịch sử trước khi tạo mới vì UUID chỉ giữ trong bộ nhớ trang. Chưa có tự đối chiếu request đang chờ sau reload.
- Phát broadcast sau commit, target `/shop/{id}`, giờ trong thông báo ghi rõ giờ Việt Nam. Lỗi vận chuyển thông báo được log, không biến một giao dịch đã commit thành lỗi đăng. Chưa có outbox/retry đảm bảo giao thông báo.
- Không có chức năng sửa/hủy/hoàn phí ở bước này. Lịch sử riêng vẫn list đầy đủ, chưa phân trang. Public chưa có phân trang vượt 20 sự kiện gần nhất.
- Banner file dùng upload hiện có folder `stores`, cache kết quả upload khi retry, giữ form khi upload lỗi. Chưa kiểm thử Cloudinary thật; không upload được có thể đăng không banner hoặc dùng URL HTTPS hợp lệ. Chưa có dọn file mồ côi khi bỏ form, không tự xóa tệp cloud không rõ quyền.

## Migration và chạy BE

Migration `20261015162319_AddAnnouncementClientRequestId` thêm Guid nullable và unique filtered index `(SellerId,ClientRequestId)`. Không xóa sự kiện cũ. Đã áp dụng localhost.

`Doosii.API/Program.cs` có `await dbContext.Database.MigrateAsync()` khi khởi động. Cần build để assembly nhận migration mới, rồi chạy lại API; EF áp dụng các migration có sẵn, không tự sinh migration từ entity. Không sửa cấu hình kết nối DB.

## Kiểm thử 2026-10-15

- FE 100/100 tests, FE build thành công, lint 8 cảnh báo cũ ở prototype.
- 9 kiểm tra render SSR: form đủ/thiếu dữ liệu/số dư/quota; URL banner an toàn, link shop và role gate.
- BE build 0 warning/error; không có model changes chưa tạo migration.
- `scripts/announcement-api-smoke`: 13 nhóm BE/DB/HTTP qua, gồm quyền, fee/options, validation, KYC/inactive, idempotency đồng thời, replay khác nội dung, HTTP đọc lại, lỗi notification sau commit, quota, public visibility và rút tiền/đăng đồng thời không vượt quỹ.
- Các ca ghi gọi service với fake INotificationService để không broadcast tới tài khoản thật. Các GET kiểm tra qua Vite proxy. Chưa thực hiện POST công khai trọn luồng UI/HTTP vào service gửi thông báo thật.
- Browser: guest xem sự kiện đúng 09:00 giờ Việt Nam từ 02:00 UTC, seller tải lịch sử/fee/quota, điền form và xem xác nhận phí 50.000 VND. Dừng trước bước đăng để không phát thông báo thử tới người dùng. Ảnh `.codex-tmp/event-public.png`, `.codex-tmp/event-form-review.png`.
- Fixture API/UI được dọn ở finally, đã xóa phiên đăng nhập thử về guest; không chuyển khoản ngân hàng, không upload cloud hoặc broadcast thật trong kiểm thử.

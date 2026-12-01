# B5/B6 — tích hợp cộng đồng part 7

Ngày xác minh: 27/10/2026.

## Phạm vi đã triển khai

- FE chuyển tạo/đọc/sửa/feed/tương tác/kiểm duyệt sang `/api/community`.
  URL bài chuẩn là `/community/posts/:id`; URL typed PASS/SPOT cũ chuyển hướng.
- PASS có tiêu đề/nội dung bài riêng với tên/mô tả sản phẩm, giá, size, độ mới,
  khuyết điểm (bao gồm Không có), style tag và số đo tùy chọn. Không có giá cọc.
- OTHER có thể chỉ có chữ hoặc thêm ảnh/video. Cả hai loại hỗ trợ chú thích,
  sắp xếp, bỏ/thêm media và giữ lại media khi sửa.
- PASS không có bộ chọn shop/sản phẩm và payload cấm liên kết. CasualUser
  chọn shop/sản phẩm công khai; Shopper chỉ OTHER và chỉ shop/sản phẩm của mình.
  Bộ chọn hỗ trợ danh sách sản phẩm và mã/liên kết sản phẩm còn công khai, kể cả SOLD.
- Gallery hiển thị ảnh/video và đúng shop/sản phẩm của media đang chọn.
  Liên kết hết công khai được đánh dấu thay vì tự dựng thông tin.
- Trạng thái bán và ẩn bài tách riêng. Mutation dùng version; lỗi 409 giữ nội dung
  đang nhập và yêu cầu tải bản mới trước khi lưu tiếp. Retry tạo bài giữ request ID
  khi nội dung không đổi. Phản hồi từ phiên đăng nhập cũ không điều hướng phiên mới.
- Like, comment/reply/xóa mềm, report và trang admin dùng ID bài thống nhất.
  Admin xem đầy đủ nội dung/media trước khi quyết định. Bài bị admin ẩn không cho
  tác giả tự chỉnh sửa/mở lại; tương tác công khai biến mất khi bài ẩn.
- Tab Cộng đồng trong shop dùng feed lọc storeId. Nearby gửi latitude/longitude
  của người xem để tìm theo tọa độ shop gắn trong media; không nhập vị trí bài tự do.

## Kết quả kiểm chứng

- `npm test`: 131/131 đạt.
- `npm run lint`: đạt.
- `npm run build`: đạt. Còn cảnh báo bundle khoảng 936 kB, cần tối ưu tách bundle
  trong một thay đổi riêng nếu cần cải thiện tải trang.
- `node scripts/community-part7-render-check.mjs`: đạt (role, trường PASS/OTHER,
  video controls, số đo, quyền shop, trạng thái bán độc lập).
  `shop-spot-render-check.mjs` chuyển sang bộ kiểm tra part 7 thay cho SPOT cũ.
- `node scripts/community-part7-api-smoke.mjs`: đạt với fixture cục bộ, gọi mã
  Axios/form/DTO thật: product detail ID, tạo/retry, sửa, version cũ 409, ẩn,
  khách bị chặn, mở lại và like idempotent.
- BE console checks: 86 lượt gọi HTTP/kiểm tra hành vi đạt với SQL Server thật,
  JWT và multipart; storage ngoài được thay bằng fake.
- UI trên trình duyệt với DB dùng một lần: guest đăng nhập rồi quay lại form;
  PASS có số đo/ảnh, sửa giữ media, SOLD vẫn giữ sau sửa, like/comment, ẩn/mở;
  OTHER chỉ chữ; OTHER hai ảnh khác shop/sản phẩm, đổi thứ tự và chuyển ảnh;
  Nearby chỉ ra một bài dù gắn nhiều shop; Shopper không có PASS, chỉ thấy shop
  của mình, chặn mã sản phẩm shop khác và đăng sản phẩm của mình thành công;
  báo cáo → admin xem → xác nhận ẩn; tác giả không có nút sửa/mở bài bị admin ẩn.
- Kiểm tra gallery ở viewport 390×844 và desktop: không tràn ngang.
  Ảnh QA dùng nội dung tổng hợp, lưu trong `.codex-tmp/` (được ignore).

## Chạy lại fixture an toàn

Ở BE, build/running `tests/Doosii.CommunityChecks` theo tài liệu
`documents/community-part7-publishing.md`. Chế độ `--ui` mở host local 5257,
chạy cùng SQL schema thật trong database `DoosiiCommunityTest_GUID` riêng.

```powershell
# BE, sau khi build console checks (không dùng appsettings ứng dụng):
dotnet .build-part7/checks/Doosii.CommunityChecks.dll --ui
# FE, ở terminal khác:
$env:BACKEND_PROXY_TARGET='http://127.0.0.1:5257'
npm run dev -- --host 127.0.0.1 --port 5175 --strictPort
# FE, khi host fixture còn chạy:
node scripts/community-part7-api-smoke.mjs
```

Fixture chỉ dùng tài khoản `test0`/`test1` CasualUser, `test2`/`test3` Shopper,
`test4` Admin tại domain `example.invalid`, mật khẩu tổng hợp `community-ui-test`.
Không dùng các tài khoản này trong ứng dụng thật. Tạo file
`BE/.build-part7/community-ui.stop` để host thoát qua finally, xóa DB thử.
Không dừng cưỡng bức host nếu muốn cleanup tự động. Không build ghi đè output
console checks khi host đang chạy. Các login/media fixture chỉ nằm trong project test.

## Trước khi đưa vào môi trường thật

1. Cấu hình secrets bằng user-secrets/environment, không commit appsettings chứa secrets.
2. Kiểm tra DB mục tiêu trống phần community cũ: migration có guard chặn dữ liệu
   legacy. Backup nếu môi trường bắt đầu có dữ liệu; không bỏ guard để chạy ép.
3. Khởi động BE và FE tương thích cùng đợt. Program BE tự migrate khi khởi động;
   API đọc/tạo PASS/SPOT cũ vẫn 503. Không chạy API cũ trên schema mới.
4. Smoke test Cloudinary thật: JPG/PNG/WebP; MP4 H.264 có/không AAC, tối đa 60 giây;
   thumbnail, phát lại trên trình duyệt, tệp lỗi/quá giới hạn và cleanup sau lỗi.
5. Kiểm tra CasualUser/Shopper/Admin bằng tài khoản của môi trường tích hợp,
   nearby với tọa độ shop thật và quyền admin thu hồi.

Chưa áp dụng migration lên DB ứng dụng, chưa deploy/commit/push. Video được kiểm
tra contract/storage giả và render controls; chưa xác minh upload/transcode/playback
video thật qua Cloudinary. B6 kiểm thử local đã hoàn tất; smoke môi trường tích hợp
còn cần thực hiện trước phát hành.

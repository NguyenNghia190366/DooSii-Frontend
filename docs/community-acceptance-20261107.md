# Nghiệm thu cộng đồng, ảnh/video và kiểm duyệt — 07/11/2026

Kết quả: các nhóm dưới đây đạt. Kiểm thử HTTP/JWT/SQL và mã Axios FE dùng DB fixture riêng; kiểm Cloudinary thật dùng adapter CommunityMediaStorage hiện tại, không ghi bài vào DB ứng dụng. Không coi đây là nghiệm thu thao tác trình duyệt hoặc giải mã/phát video trong browser.

## 1. Community và kiểm duyệt — 92 kiểm tra

Bộ Doosii.CommunityChecks đã build lại từ code hiện tại, dùng SQL Server thật, JWT/controller/model binding/multipart thật, thay storage ngoài bằng fake có chủ đích để kiểm lỗi.

- PASS/OTHER, bài chỉ chữ/ảnh/video, trường thông tin sản phẩm và trạng thái bán độc lập.
- Retry tạo bài không upload lại; tạo đồng thời, version cũ, media sai bài, sắp xếp/thêm/bỏ media.
- CasualUser/Shopper/Admin/Banned, quyền gắn shop/sản phẩm, Nearby và feed không trùng.
- Like idempotent, comment/reply/xóa mềm, report không trùng khi còn chờ.
- Admin xem queue/nội dung trước khi ẩn. Sau HIDE_POST: người khác đọc/like/comment bị chặn và feed không còn bài; tác giả không được tự mở lại; admin còn xem phục vụ kiểm duyệt. JWT Admin đã bị thu quyền trong DB bị chặn.
- Upload thất bại, cleanup lỗi và retry, giới hạn PASS trong 24 giờ. Cảnh báo Simulated delete failure trong log là ca lỗi cố ý, đã được xác minh hàng đợi cleanup vẫn bền vững.

## 2. Upload Cloudinary thật — 16 kiểm tra, không có ca còn thất bại

Project Doosii.CommunityCloudChecks chỉ chạy khi có `--live-cloud`. Đọc cấu hình BE/user-secrets/environment nội bộ; không ghi hoặc in khóa. Mỗi lượt dùng prefix doosii-acceptance/GUID và chỉ xóa các public ID chính lượt đó đã khai báo, theo đúng resource type.

| Ca | Kết quả |
|---|---|
| PNG nhỏ | Upload thật, nhận URL HTTPS đúng Cloudinary, tải lại dữ liệu thành công |
| MP4 H.264 hợp lệ, 1 giây | Upload thật, tải video thành công, URL thumbnail trả dữ liệu thành công |
| MP4 tối giản không đủ media hợp lệ | BE từ chối INVALID_MEDIA sau kiểm tra metadata |
| MP4 chỉ có âm thanh | Bị từ chối khi dùng làm video cộng đồng |
| Cleanup | Cloudinary xác nhận destroy ok/not found cho toàn bộ tài nguyên của lượt thử, kể cả upload bị từ chối |

Video mẫu hợp lệ lấy từ [mẫu dog.mp4 của Cloudinary](https://cloudinary.com/documentation/ts_video_content_type_includes_codec), rút còn 1 giây/chiều rộng 160/H.264, tệp khoảng 16 KB. Hai tệp biên từ [mathiasbynens/small](https://github.com/mathiasbynens/small); PNG 1 pixel là fixture nhỏ. Đây là media kỹ thuật, không có dữ liệu người dùng.

Lượt đầu dùng MP4 tối giản làm mẫu dương tính không qua metadata; đã ghi nhận đúng lỗi và dọn tài nguyên. Lượt chốt dùng mẫu H.264 hợp lệ, đồng thời giữ tệp tối giản làm ca âm tính. Không nới validator để vượt lỗi.

Log/result.json tại BE/.build-part7/community-cloud-assets; kết quả chốt `cloud-smoke-valid.log` và result.json có `checks=16, failures=[]`. Không ghi URL/khóa ngân hàng hoặc dữ liệu ứng dụng vào log.

## 3. FE, tích hợp và render

- 159 tests FE đạt; lint sạch, production build đạt. Cảnh báo bundle lớn hiện có vẫn còn.
- Community SSR đạt: role/form PASS/OTHER, video controls, số đo, quyền shop, trạng thái bán độc lập.
- `community-part7-api-smoke.mjs` dùng module Axios/form/DTO thật tới host 127.0.0.1:5257 trong DB mới dùng một lần: ID sản phẩm, create retry, edit, stale version, hide, anonymous denial, restore và like retry đều đạt. Host này dùng fake storage và chỉ mở tài khoản test@example.invalid.
- Không đổi proxy FE ứng dụng. Host fixture đã nhận tín hiệu dừng để finally dọn DB; không dừng API ứng dụng.

## 4. Dữ liệu và giới hạn

- DoosiiDb giữ 3 bài community, 5 đơn; không đăng bài thử lên tài khoản thật.
- Các DB DoosiiCommunityTest_GUID được tự xóa sau HTTP suite và sau smoke Axios. Tài nguyên Cloudinary thử được xóa bằng chính adapter BE.
- Không sửa code ứng dụng/schema, không cần migration/deploy lại; chỉ thêm project smoke Cloudinary opt-in.
- Chưa nghiệm thu click toàn luồng trong browser, playback có/không âm thanh, tua và thiết bị di động, tất cả loại JPG/WebP hoặc tất cả giới hạn dung lượng/thời lượng trên Cloudinary thật. Upload/URL/thumbnail đạt không thay cho kiểm browser decode/playback.
- HIDE_POST kiểm soát truy cập bài/tương tác qua API; không phải cơ chế thu hồi mọi URL public Cloudinary đã được sao chép/cache. Private/signed delivery hoặc thu hồi media là phạm vi riêng nếu sản phẩm cần mức kiểm soát đó.

Chạy lại HTTP suite từ BE:

```powershell
dotnet build tests/Doosii.CommunityChecks --no-restore -p:OutputPath=D:/Summer26/EXE101/CheckPoint3MVP/BE/.build-part7/community-acceptance/
dotnet .build-part7/community-acceptance/Doosii.CommunityChecks.dll
```

Cloud smoke là phép thử có tác động ngoài, cần các fixture tại BE/.build-part7/community-cloud-assets và cấu hình Cloudinary của môi trường. Chỉ chạy có chủ đích với `--live-cloud`, không tự thêm vào CI mặc định.

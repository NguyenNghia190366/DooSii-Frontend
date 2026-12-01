# Banner Cộng đồng — bản social đã chốt

18/11/2026: thay cụm thiệp/tem cũ bằng thẻ bài đăng minh họa, đúng mẫu được chọn.

- Avatar SVG mặc định, nhãn “Thành viên”; không dùng tên Linh hoặc ảnh người.
- Thẻ chính dùng ảnh không gian shop và chú thích “Một góc shop yêu thích”; thẻ PASS dùng ảnh túi da. Các biểu tượng tim/bình luận/chia sẻ/lưu là trang trí, không có số tương tác giả hoặc hành động bấm.
- Có chú thích “Bài đăng minh họa”. Cụm minh họa được ẩn với screen reader; bảng tin thật, tác giả thật và tương tác API vẫn dùng các component hiện có.
- Thẻ dựng bằng HTML/CSS, không nhúng toàn bộ mockup thành một ảnh. Laptop hai cột, điện thoại xếp dọc; giữ vùng nội dung rộng và lưới bài viết đã triển khai.
- Lint/build đạt (còn cảnh báo bundle lớn hiện có); bộ SSR cộng đồng hiện có đạt. Kiểm tra trực quan 1440px/390px và đo tại 320px: không tràn ngang, chú thích không bị thẻ che. Hai ảnh tải được trên route thật `/community`, API trả 3 bài.
- Ảnh `community-social-desktop.jpg`, `community-social-mobile.jpg` là preview layout CasualUser với tên mẫu và dữ liệu API công khai; không tạo phiên đăng nhập hoặc sửa DB. Route thật cũng được kiểm tra ở phiên khách.

## Ảnh dùng trong dự án

Tạo bằng built-in `image_gen`, dựa trên board đã được duyệt. Ảnh mới được lưu trong workspace:

- [Không gian shop](D:/Summer26/EXE101/CheckPoint3MVP/FE/src/img/community-hero-shop.png)
- [Túi da](D:/Summer26/EXE101/CheckPoint3MVP/FE/src/img/community-hero-bag.png)

Không sử dụng các ảnh minh họa này làm dữ liệu bài đăng thật.

## Prompt ảnh shop

```text
Extract/recreate ONLY the SHOP INTERIOR PHOTOGRAPH visible in the main social post of this reference board, as a standalone square photographic website asset. Preserve the same inviting vintage secondhand shop: left tall multipane windows with warm daylight, indigo denim jackets and cream shirts on wooden rails, wooden central table with neatly folded denim, potted plants, warm cream plaster walls and dark navy curtain. Photorealistic editorial interior photography, naturally lit. Fill the entire square with the shop scene, no UI, no photo frame, no borders, no avatars, no text or logos, no people, faces, mannequins or human silhouettes. Approximately 1024x1024; opaque background. This is the image content only, not a website screenshot.
```

## Prompt ảnh túi

```text
Extract/recreate ONLY the BROWN LEATHER BAG PHOTOGRAPH visible in the small PASS social post of this reference board as a standalone square photographic website asset. Preserve the same vintage medium brown leather shoulder bag with curved flap, single brass buckle, long strap, authentic patina, on a wooden table with a softly blurred green plant and warm cream wall behind. Naturally lit editorial product photography, bag fully visible and centered, warm secondhand fashion mood. Fill the square with the scene, no UI, no photo frame, no borders, no avatars, no text/logos, no people. Approximately 1024x1024; opaque background. Image content only, not a website screenshot.
```

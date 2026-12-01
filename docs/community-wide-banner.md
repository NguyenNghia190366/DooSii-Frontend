# Banner Cộng đồng từ 1700px

18/11/2026: thêm thẻ minh họa áo denim vào khoảng giữa trên viewport từ 1700px.

- Cột chữ giới hạn 480px, cụm minh họa dùng phần chiều rộng còn lại để lấp khoảng giữa; giữ avatar mặc định và nhãn Thành viên.
- Sửa việc hai thẻ cũ bị co theo tỷ lệ: shop tối thiểu 360px, túi tối thiểu 252px khi hiện thẻ thứ ba. Ở viewport 1700px: denim/shop/túi là 289/374/272px; ở 1920px: 326/422/307px. Thẻ denim nằm về phía cột chữ thay vì ép hai thẻ cũ nhỏ đi.
- Dưới 1700px thẻ mới ẩn; picture/source chỉ chọn ảnh denim ở breakpoint này. Mobile giữ bố cục cũ.
- Kiểm tra: 1699px ẩn, 1700px hiện, 1920px đủ ảnh và thẻ không che chú thích; 390px ẩn, không chọn nguồn ảnh mới, không tràn ngang.
- Lint/build đạt. Chỉ sửa banner minh họa, không sửa API hoặc dữ liệu bài đăng. Preview dùng layout CasualUser với tên mẫu và dữ liệu public đã đọc, không tạo phiên đăng nhập.
- Ảnh kiểm tra sau khi sửa kích thước: [community-banner-fixed-card-size.jpg](./community-banner-fixed-card-size.jpg), preview CasualUser 1920px. Trang /community đang chạy cũng đã được kiểm tra CSS thực tế ở 1920px (phiên guest).

## Asset và công cụ

[Ảnh denim](D:/Summer26/EXE101/CheckPoint3MVP/FE/src/img/community-hero-denim.png), tạo bằng built-in image_gen (không dùng CLI), chỉ dùng cho banner minh họa.

Prompt:

```text
A standalone square editorial product photograph for a Vietnamese secondhand fashion social website banner: an authentic vintage indigo blue denim jacket with subtle worn seams and brass buttons, fully visible on a simple wooden hanger against a warm cream plaster wall. Soft natural window light from the left, a small trailing green plant at the upper edge, warm ivory and dark denim palette, understated tasteful secondhand shop atmosphere. Front view, jacket centered with breathing room. Photorealistic fabric texture, no person, no face, no mannequin, no branding, no logos, no text, no UI, no frame, no borders. Opaque background. Approximately 1024x1024.
```


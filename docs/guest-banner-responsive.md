# Banner responsive — 18/11/2026

- Laptop từ 1051px dùng cụm 5 ảnh: thêm túi da và giày canvas, giữ áo denim, sơ mi và góc shop.
- Dùng `picture/source` để màn hình nhỏ chỉ lấy ảnh 3 món gọn hơn. Không tải cả hai ảnh cho cùng bố cục.
- Bỏ trần 450px cho ảnh laptop, dùng tỷ lệ 3:2 và chia lại hai cột. Từ 1440px, trang chủ mở rộng tối đa 1540px; chữ Sigmar co giãn riêng cho tablet.
- Kiểm tra trình duyệt ở 390, 768, 1366, 1440 và 1920px: không tràn ngang; nguồn ảnh chuyển đúng breakpoint; cụm ảnh nằm trong banner. Lint/build đạt (còn cảnh báo bundle lớn hiện có).
- Chỉ đổi ảnh/banner và CSS trang khách. API sản phẩm vẫn giữ nguyên; tại lượt kiểm tra này BE local trả 502 nên không nghiệm thu lại dữ liệu sản phẩm.

## Asset

- Ảnh mới: `src/img/guest-hero-collage-wide.png` (1536×1024, PNG có alpha).
- Ảnh gốc cho mobile: `src/img/guest-hero-collage.png`.
- Công cụ: built-in `image_gen`, chỉnh từ ảnh collage gốc; giữ nguyên file gốc.
- Ảnh banner thực tế: `docs/guest-banner-responsive-1440.jpg`, `docs/guest-banner-responsive-mobile.jpg`.

## Prompt đã dùng

```text
Edit this transparent photographic collage into a wider, denser LANDSCAPE 3:2 collage for the right half of an existing denim-and-ivory secondhand fashion website hero. Preserve the original three photographs (indigo denim jacket, cream shirt, warm secondhand shop rack) as recognizable photographs with the same warm ivory printed photo borders, mild rotation and subtle shadows. Add TWO more matching photographic print cards: a vintage brown leather shoulder bag and a pair of clean retro off-white canvas sneakers. Arrange all FIVE photo cards in a tightly interlocking editorial scrapbook collage filling a wide landscape rectangle: bag toward upper left, large jacket near middle, rack upper right, sneakers lower left, cream shirt lower right. Minimal transparent margins, stagger outer edges gracefully, leave enough image exposed on each photo to recognize the item, no large empty holes. Large photos not tiny stickers. Same authentic vintage denim, cream, muted tan palette and gentle natural light; no saturated accent colours. Genuine alpha transparent background outside all photo frames. All five frames fully within canvas, no cut-off outer corners. NO text, letters, logos, UI, buttons, labels or watermarks. Output is the wide photo collage asset alone; do not generate a website screenshot.
```

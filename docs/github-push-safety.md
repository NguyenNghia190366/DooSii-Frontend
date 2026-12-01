# Kiểm tra an toàn trước khi đưa FE lên GitHub

Ngày thực hiện: 01/12/2026.

- Source FE hiện qua bộ quét đối chiếu với secret local của BE; output chỉ có đường dẫn/tên trường, không chứa giá trị khóa.
- `.env` local, key ring, chứng chỉ riêng tư, DB backup, thư mục `tmp/`, các build .NET trong scripts và ảnh nghiệm thu ở `docs/` bị Git ignore. Không dùng `git add -f` cho các file này.
- Ảnh giao diện trong `src/img/` và `public/` vẫn được giữ. Ảnh nghiệm thu vẫn nằm trên máy, một số liên kết ảnh trong Markdown chỉ xem được local.
- `.env.example` chỉ chứa cấu hình công khai; không đưa JWT/PayOS/Cloudinary secret hoặc connection string vào `VITE_*`.
- Không push nguyên thư mục BE cũ: lịch sử BE có secret từ trước. Dùng hai thư mục source được xuất bởi `BE/scripts/export-clean-source.mjs --local-values` để chuẩn bị repository mới không kèm `.git` cũ.
- Bản xuất chỉ là source được quét, chưa phải artifact deploy, chưa tạo repository và chưa push. Không có `node_modules`; cần cài dependency theo lockfile khi chuyển máy.

Từ BE có thể kiểm tra lại FE:

```powershell
node scripts/check-secrets.mjs ../FE --local-values
```

Từ FE:

```powershell
npm test
npm run lint
npm run build
```

Quét tự động không chứng nhận mọi dạng secret hay nội dung trong ảnh. Generated screenshot/PDF bị loại khỏi source để tránh đưa thông tin nghiệm thu lên GitHub. Đổi/thu hồi secret trên tài khoản provider và xử lý lịch sử repository cũ là các việc riêng vẫn phải hoàn tất trước khi phát hành production.

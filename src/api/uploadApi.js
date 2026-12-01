import { axiosClient, unwrap } from './axiosClient.js';

export const imageAccept = 'image/jpeg,image/png,image/webp';
export function validateUploadImage(file) {
  if (!file || !imageAccept.split(',').includes(file.type) || file.size <= 0 || file.size > 5 * 1024 * 1024) {
    throw new Error('Chọn ảnh JPG, PNG hoặc WebP không quá 5 MB.');
  }
}

export async function uploadImage(file, folder, config = {}) {
  validateUploadImage(file);
  const form = new FormData();
  form.append('file', file);
  const result = unwrap(await axiosClient.post('/uploads/image', form, { params: { folder }, timeout: 60000, ...config }));
  const url = result.secureUrl || result.url;
  if (!url) throw new Error('Máy chủ không trả về URL ảnh.');
  return { url, publicId: result.publicId };
}

export async function uploadImages(files, folder, config = {}) {
  if (!Array.isArray(files) || files.length < 1 || files.length > 5) {
    throw new Error('Mỗi lượt tải lên cần từ 1 đến 5 ảnh.');
  }
  files.forEach(validateUploadImage);
  const form = new FormData();
  files.forEach(file => form.append('files', file));
  const results = unwrap(await axiosClient.post('/uploads/images', form, { params: { folder }, timeout: 120000, ...config }));
  if (!Array.isArray(results) || results.length !== files.length || results.some(result => !(result?.secureUrl || result?.url) || !result?.publicId)) {
    throw new Error('Máy chủ trả về danh sách ảnh không đầy đủ. Vui lòng thử lại.');
  }
  return results.map(result => ({ url: result.secureUrl || result.url, publicId: result.publicId }));
}

export async function resolveImages(urls, config = {}) {
  const results = unwrap(await axiosClient.post('/uploads/resolve', { urls }, config));
  return results.map(item => ({ publicId: item.publicId, url: item.url || item.secureUrl }));
}
export async function deleteImage(publicId, config = {}) {
  if (typeof publicId !== 'string' || !publicId || publicId.length > 500 || publicId.split('/').some(part => !part || part === '.' || part === '..')) throw new Error('Mã ảnh không hợp lệ.');
  return unwrap(await axiosClient.delete('/uploads/' + publicId.split('/').map(encodeURIComponent).join('/'), { timeout: 60000, ...config }));
}

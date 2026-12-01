import { validateUploadImage } from '../api/uploadApi.js';

// Only cache complete, successful batches: BE rolls back the whole failed batch.
export async function uploadPendingImages(files, { cache, uploadMany, checkSession = () => {}, onProgress = () => {} }) {
  checkSession();
  const unique = [...new Set(files)];
  const pending = unique.filter(file => !file?.url && !cache.has(file));
  pending.forEach(validateUploadImage);
  let done = unique.length - pending.length;
  onProgress(done, unique.length);
  for (let start = 0; start < pending.length; start += 5) {
    checkSession();
    const batch = pending.slice(start, start + 5);
    const results = await uploadMany(batch);
    checkSession();
    if (!Array.isArray(results) || results.length !== batch.length || results.some(result => !result?.url)) {
      throw new Error('Máy chủ trả về danh sách ảnh không đầy đủ.');
    }
    batch.forEach((file, index) => cache.set(file, results[index]));
    done += batch.length;
    onProgress(done, unique.length);
  }
  checkSession();
  return files.map(file => {
    const saved = file?.url ? file : cache.get(file);
    return typeof saved === 'string' ? { url: saved } : saved;
  });
}

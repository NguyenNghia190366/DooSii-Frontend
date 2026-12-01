import { imageAccept, validateUploadImage } from '../api/uploadApi.js';
import { uploadPendingImages } from './imageBatchUpload.js';

export const API_PRODUCT_IMAGE_LIMIT = 5;
export function validateApiImages(items) {
  try { for (const item of items) if (item.file instanceof Blob) validateUploadImage(item.file); }
  catch (error) { return error.message; }
  return '';
}

// Cache successful uploads across retries, including when saving the product fails.
export async function buildProductRequest(details, files, { upload, uploadMany, cache, checkSession = () => {}, onProgress = () => {} }) {
  if (uploadMany) await uploadPendingImages(files.map(item => item.file), { cache, uploadMany, checkSession, onProgress });
  const urls = new Map();
  let done = 0;
  for (const item of files) {
    checkSession();
    let url = item.file?.url;
    if (!url) {
      const saved = cache.get(item.file);
      url = typeof saved === 'string' ? saved : saved?.url;
      if (!url) {
        const result = await upload(item.file);
        checkSession();
        url = result.url;
        cache.set(item.file, url);
      }
    }
    if (!url) throw new Error('Không có URL ảnh. Vui lòng chọn lại ảnh.');
    urls.set(item.id, url);
    done++;
    if (!uploadMany) onProgress(done, files.length);
  }
  checkSession();
  const gallery = [...details.media].sort((a, b) => Number(b.id === details.coverMediaId) - Number(a.id === details.coverMediaId));
  return {
    categoryId: Number(details.categoryId), title: details.name.trim(), description: details.description.trim(),
    price: Number(details.price), size: details.size?.trim() || null, conditionPercent: Number(details.conditionPercent),
    styleTags: JSON.stringify(details.tags), imageUrls: gallery.map(item => urls.get(item.id)),
    details: {
      brand: details.brand.trim(), origin: details.origin.trim(), material: details.material.trim(),
      garmentType: details.garmentType, condition: details.condition, colors: details.colors,
      styleTagIds: details.styleTagIds || [],
      hasDefects: details.hasDefects,
      measurements: details.measurements.map(({ name, unit, value }) => ({ name: name.trim(), unit: unit.trim(), value: Number(value) })),
      sizeGuideUrl: details.sizeGuide ? urls.get(details.sizeGuide.id) : null,
      defects: details.defects.map(row => ({ type: row.type, location: row.location.trim(), severity: row.severity,
        note: row.note.trim(), imageUrls: row.mediaIds.map(id => urls.get(id)) })),
    },
  };
}
export { imageAccept };

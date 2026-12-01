import { validateUploadImage } from '../api/uploadApi.js';
import { conditionLevels, garmentTypes, issueSeverities, issueTypes, styleTags } from '../data/productOptions.js';

export const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
function validateProductMedia(items) {
  if (!Array.isArray(items)) return 'Danh sách ảnh không hợp lệ.';
  for (const item of items) {
    try { validateUploadImage(item); } catch (error) { return error.message; }
  }
  return '';
}

const text = value => typeof value === 'string' ? value.trim() : '';
const validNumber = value => (typeof value === 'number' || typeof value === 'string') && String(value).trim() !== '' && Number.isFinite(Number(value));

export function validateProductListing(details) {
  if (!text(details.name) || text(details.name).length > 300) return 'Tên sản phẩm phải có từ 1 đến 300 ký tự.';
  if (!validNumber(details.price) || Number(details.price) > Number.MAX_SAFE_INTEGER || Number(details.price) <= 0) return 'Giá bán phải lớn hơn 0 và trong giới hạn cho phép.';
  if (!garmentTypes.some(item => item.id === details.garmentType)) return 'Vui lòng chọn loại trang phục.';
  if (!text(details.description) || text(details.description).length > 2000) return 'Mô tả phải có từ 1 đến 2.000 ký tự.';
  if (!text(details.material) || text(details.material).length > 100) return 'Vui lòng nhập chất liệu (tối đa 100 ký tự).';
  if ([details.brand, details.origin].some(value => text(value).length > 100)) return 'Thương hiệu và xuất xứ tối đa 100 ký tự.';
  if (!Array.isArray(details.colors) || !details.colors.length || details.colors.length > 20 || details.colors.some(value => !text(value) || text(value).length > 50)) return 'Vui lòng nhập màu sắc (tối đa 20 màu, mỗi màu 50 ký tự).';
  if (!conditionLevels.some(item => item.id === details.condition)) return 'Vui lòng chọn tình trạng tổng thể.';
  if (!Array.isArray(details.styleTagIds) || !details.styleTagIds.length || details.styleTagIds.some(id => !styleTags.some(item => item.id === id))) return 'Chọn ít nhất một style-tag có sẵn.';
  if (!Array.isArray(details.media) || !details.media.length || details.media.length > 5) return 'Chọn từ 1 đến 5 ảnh sản phẩm.';
  const mediaError = validateProductMedia(details.media);
  if (mediaError) return mediaError;
  if (details.media.some(item => !text(item.id)) || new Set(details.media.map(item => item.id)).size !== details.media.length) return 'Thông tin tệp sản phẩm không hợp lệ.';
  if (!details.media.some(item => item.id === details.coverMediaId && imageTypes.includes(item.type))) return 'Chọn một ảnh làm ảnh bìa sản phẩm.';
  if (details.sizeGuide && (!text(details.sizeGuide.id) || validateProductMedia([details.sizeGuide]))) return 'Ảnh hướng dẫn đo không hợp lệ hoặc vượt quá 5 MB.';
  if (!Array.isArray(details.measurements) || details.measurements.length > 30 || details.measurements.some(row => !text(row.name) || text(row.name).length > 80 || !text(row.unit) || text(row.unit).length > 20 || !validNumber(row.value) || Number(row.value) <= 0)) return 'Mỗi dòng số đo cần tên, đơn vị và số đo lớn hơn 0 (tối đa 30 dòng).';
  if (typeof details.hasDefects !== 'boolean') return 'Vui lòng xác nhận sản phẩm có khuyết điểm hay không.';
  if (!Array.isArray(details.defects) || details.defects.length > 30 || (details.hasDefects && !details.defects.length) || (!details.hasDefects && details.defects.length)) return 'Thêm ít nhất một khuyết điểm nếu chọn Có khuyết điểm (tối đa 30 mục).';
  if (details.defects.some(row => !issueTypes.includes(row.type) || !text(row.location) || text(row.location).length > 80 || !issueSeverities.includes(row.severity) || text(row.note).length > 200)) return 'Mỗi khuyết điểm cần loại, vị trí và mức độ hợp lệ.';
  const usedMediaIds = new Set(details.media.map(item => item.id));
  if (details.sizeGuide) usedMediaIds.add(details.sizeGuide.id);
  for (const row of details.defects) {
    if (row.mediaIds !== undefined || row.uploadedMedia !== undefined) {
      if (!Array.isArray(row.mediaIds) || !Array.isArray(row.uploadedMedia) || row.mediaIds.length > 5 || new Set(row.mediaIds).size !== row.mediaIds.length || row.mediaIds.some(id => !text(id))) return 'Mỗi khuyết điểm được có tối đa 5 ảnh, không chọn trùng tệp.';
      if (row.uploadedMedia.length > 5 || validateProductMedia(row.uploadedMedia)) return 'Ảnh khuyết điểm phải là JPG, PNG, WebP tối đa 5 MB.';
      for (const item of row.uploadedMedia) {
        if (!text(item.id) || !row.mediaIds.includes(item.id) || usedMediaIds.has(item.id)) return 'Thông tin tệp mới của khuyết điểm không hợp lệ.';
        usedMediaIds.add(item.id);
      }
      if (row.mediaIds.some(id => !row.uploadedMedia.some(item => item.id === id) && !details.media.some(item => item.id === id))) return 'Tệp minh họa phải thuộc sản phẩm hoặc được tải lên cho khuyết điểm này.';
    } else return 'Thông tin ảnh khuyết điểm không hợp lệ.';
  }
  return '';
}

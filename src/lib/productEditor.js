import { styleTags } from '../data/productOptions.js';

export function productEditorData(product) {
  const wrap = file => ({ id: file.id, file });
  const measurementNames = { daiAo: 'Dài áo', ngangVai: 'Ngang vai', ngangThan: 'Ngang thân', daiTay: 'Dài tay', vongEo: 'Vòng eo', daiQuan: 'Dài quần', rongOng: 'Rộng ống', rongDui: 'Rộng đùi' };
  return {
    form: { name: product.name, price: String(product.price), garmentType: product.garmentType || (/quần/i.test(product.category) ? 'bottom' : /khoác/i.test(product.category) ? 'outerwear' : /áo/i.test(product.category) ? 'top' : ''), description: product.description || '', brand: product.brand || '', origin: product.origin || '', material: product.material || '', colors: (product.colors || []).join(', '), condition: product.condition || '', hasDefects: typeof product.hasDefects === 'boolean' ? product.hasDefects : null },
    media: (product.media || []).map(wrap), coverId: product.coverMediaId || '', sizeGuide: product.sizeGuide ? wrap(product.sizeGuide) : null,
    measurements: (product.measurements || Object.entries(product.specs || {}).map(([name, value]) => ({ name: measurementNames[name] || name, unit: 'cm', value }))).map(row => ({ ...row, id: crypto.randomUUID() })),
    defects: (product.defects || []).map(row => ({ ...row, id: crypto.randomUUID(), mediaIds: row.mediaIds || (row.mediaId ? [row.mediaId] : []), uploadedMedia: (row.uploadedMedia || (row.image ? [row.image] : [])).map(wrap) })),
    selectedTags: product.styleTagIds || styleTags.filter(tag => product.tags?.includes(tag.label)).map(tag => tag.id),
    categoryId: product.categoryId, size: product.size || '', conditionPercent: product.conditionPercent,
  };
}

export const catalogPageSize = 12;
export const catalogSorts = ['newest', 'price-asc', 'price-desc'];

const positiveInteger = (value, max) => /^\d+$/.test(value || '') && Number(value) >= 1 && Number(value) <= max ? Number(value) : null;
const price = value => value !== null && value !== '' && /^\d+(\.\d{1,2})?$/.test(value) && Number(value) <= 1e12 ? value : '';

export function readCatalogQuery(params) {
  return {
    q: (params.get('q') || '').trim().slice(0, 100),
    categoryId: positiveInteger(params.get('categoryId'), 2147483647) || '',
    minPrice: price(params.get('minPrice')), maxPrice: price(params.get('maxPrice')),
    sort: catalogSorts.includes(params.get('sort')) ? params.get('sort') : 'newest',
    page: positiveInteger(params.get('page'), 1000000) || 1,
  };
}

export function catalogParams(query) {
  return { ...query, q: query.q || undefined, categoryId: query.categoryId || undefined,
    minPrice: query.minPrice === '' ? undefined : query.minPrice,
    maxPrice: query.maxPrice === '' ? undefined : query.maxPrice, pageSize: catalogPageSize };
}

export function updateCatalogParams(previous, patch) {
  const next = new URLSearchParams(previous);
  const values = { ...patch, ...('page' in patch ? {} : { page: 1 }) };
  for (const [key, value] of Object.entries(values)) {
    if (value === '' || value === null || value === undefined || (key === 'page' && Number(value) === 1) || (key === 'sort' && value === 'newest')) next.delete(key);
    else next.set(key, String(value));
  }
  return next;
}

export function validateCatalogPrices(min, max) {
  if ((min !== '' && price(min) === '') || (max !== '' && price(max) === '')) return 'Giá phải từ 0 đến 1.000 tỷ đồng, tối đa 2 chữ số thập phân.';
  if (min !== '' && max !== '' && Number(min) > Number(max)) return 'Giá thấp nhất phải nhỏ hơn hoặc bằng giá cao nhất.';
  return '';
}

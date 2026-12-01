// Only these fields may enter the live store. Everything else from the prototype
// is inert device history; it never supplies API identities, ratings or money.
export const LOCAL_STORAGE_VERSION = 1;
const excluded = new Set(['currentUser', 'users', 'shopApplications', 'authReady', 'authError', 'password', 'token', 'refreshToken', 'accessToken', '__proto__', 'constructor', 'prototype']);
const secrets = new Set(['password', 'token', 'refreshToken', 'accessToken', '__proto__', 'constructor', 'prototype']);
const record = value => value && typeof value === 'object' && !Array.isArray(value);

function clean(value) {
  if (Array.isArray(value)) return value.map(clean);
  if (!record(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([key, item]) => !secrets.has(key) && typeof item !== 'function').map(([key, item]) => [key, clean(item)]));
}

export function migrateLocalData(persisted) {
  const source = record(persisted) ? persisted : {};
  const old = record(source.legacyArchive?.data) ? source.legacyArchive.data : {};
  const retired = Object.fromEntries(Object.entries(source).filter(([key, value]) => !excluded.has(key) && !['legacyArchive', 'sellerVerifications'].includes(key) && typeof value !== 'function'));
  // Old merchant applications are retained for their media, never as live API data.
  if (Array.isArray(source.shopApplications) && source.shopApplications.length) retired.shopApplications = source.shopApplications;
  return {
    sellerVerifications: Array.isArray(source.sellerVerifications) ? clean(source.sellerVerifications) : [],
    legacyArchive: { data: clean({ ...old, ...retired }) },
  };
}

export function persistedLocalData(state) {
  return { sellerVerifications: state.sellerVerifications, legacyArchive: state.legacyArchive };
}

export function mergeLocalData(persisted, current) {
  return { ...current, ...migrateLocalData(persisted) };
}

export function collectMediaReferences(value, references = new Set()) {
  // Be conservative: any matching string in history protects a file, including
  // legacy mediaId arrays and shared images. Unknown file keys are never removed.
  if (typeof value === 'string') references.add(value);
  else if (Array.isArray(value)) value.forEach(item => collectMediaReferences(item, references));
  else if (record(value)) Object.values(value).forEach(item => collectMediaReferences(item, references));
  return references;
}

export function isRetiredMediaOrphan(key, references) {
  return typeof key === 'string' && /^(PRODUCT_MEDIA_|DEFECT_MEDIA_|SIZE_GUIDE_|COMMUNITY_MEDIA_)/.test(key) && !references.has(key);
}

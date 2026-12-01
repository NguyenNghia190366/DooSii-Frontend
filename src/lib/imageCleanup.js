// Resolve old URLs while ownership can still be checked against the saved record.
export function imageUrls(value, urls = new Set()) {
  if (typeof value === 'string' && /^https?:\/\//i.test(value)) urls.add(value);
  else if (Array.isArray(value)) value.forEach(item => imageUrls(item, urls));
  else if (value && typeof value === 'object' && !(value instanceof Blob)) Object.values(value).forEach(item => imageUrls(item, urls));
  return urls;
}

export async function prepareImageCleanup(previous, next, uploaded, { resolve, checkSession = () => {} }) {
  checkSession();
  const kept = imageUrls(next);
  const removed = [...imageUrls(previous)].filter(url => !kept.has(url));
  const candidates = [...uploaded].filter(item => item?.publicId && !kept.has(item.url));
  for (let start = 0; start < removed.length; start += 100) {
    checkSession();
    candidates.push(...await resolve(removed.slice(start, start + 100)));
    checkSession();
  }
  return [...new Map(candidates.filter(item => item?.publicId).map(item => [item.publicId, { publicId: item.publicId, url: item.url }])).values()];
}

const memory = new Map(), fallback = new Set(), listeners = new Set(), running = new Set();
const key = userId => `doosii-image-cleanup:${userId}`;
const emit = () => listeners.forEach(listener => listener());
function browserStorage() { try { return globalThis.localStorage; } catch { return null; } }
export function cleanupJobs(userId, storage = browserStorage()) {
  if (fallback.has(key(userId))) return memory.get(key(userId)) || [];
  try {
    const saved = storage?.getItem(key(userId));
    if (saved) {
      const jobs = JSON.parse(saved);
      if (Array.isArray(jobs)) return jobs.filter(item => typeof item.publicId === 'string' && item.publicId.length <= 500 && ['pending', 'failed'].includes(item.status));
    }
  } catch { /* A blocked or full storage uses the in-memory queue. */ }
  return memory.get(key(userId)) || [];
}
function save(userId, jobs, storage) {
  memory.set(key(userId), jobs);
  try {
    if (!storage) throw new Error('Storage unavailable');
    storage.setItem(key(userId), JSON.stringify(jobs)); fallback.delete(key(userId));
  } catch { fallback.add(key(userId)); }
  emit();
}
export function queueImageCleanup(userId, images, storage = browserStorage()) {
  if (!images?.length) return;
  const jobs = new Map(cleanupJobs(userId, storage).map(item => [item.publicId, item]));
  images.forEach(item => { if (item?.publicId && !jobs.has(item.publicId)) jobs.set(item.publicId, { publicId: item.publicId, status: 'pending' }); });
  save(userId, [...jobs.values()], storage);
}
export function retryImageCleanup(userId, storage = browserStorage()) {
  save(userId, cleanupJobs(userId, storage).map(item => ({ ...item, status: 'pending', error: '' })), storage);
}
export function subscribeImageCleanup(listener) { listeners.add(listener); return () => listeners.delete(listener); }

export async function drainImageCleanup(userId, { remove, checkSession, storage = browserStorage(), runKey = userId }) {
  const scope = String(runKey);
  if (running.has(scope)) return;
  running.add(scope);
  try {
    // Failed jobs wait for an explicit retry; newly queued jobs can join this run.
    for (;;) {
      const job = cleanupJobs(userId, storage).find(item => item.status === 'pending');
      if (!job) break;
      checkSession();
      let error = '';
      try { await remove(job.publicId); }
      catch (caught) {
        checkSession();
        // A shared image or order snapshot retains the cloud file as intended.
        if (!caught.response?.data?.errors?.includes('IMAGE_IN_USE')) error = caught.response?.data?.message || caught.message || 'Chưa xóa được ảnh.';
      }
      checkSession();
      const jobs = cleanupJobs(userId, storage);
      save(userId, error ? jobs.map(item => item.publicId === job.publicId ? { ...item, status: 'failed', error } : item) : jobs.filter(item => item.publicId !== job.publicId), storage);
    }
  } finally { running.delete(scope); }
}

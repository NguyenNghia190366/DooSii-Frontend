// Only app-owned routes may be opened by a notification. Old BE store URLs are mapped to FE routes.
export function notificationTarget(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || (value.includes('\\') || [...value].some(char => char.charCodeAt(0) <= 32))) return null;
  try {
    const url = new URL(value, 'https://doosii.invalid');
    if (url.origin !== 'https://doosii.invalid') return null;
    let path = url.pathname;
    if (/^\/stores\/\d+$/.test(path)) path = path.replace('/stores/', '/shop/');
    const allowed = /^\/(dashboard|orders|map|community|user-profile|open-shop|pass|holds|chat|shop-management)$/.test(path)
      || /^\/(orders|product|shop|shop-batches)\/\d+$/.test(path)
      || /^\/community\/posts\/[A-Za-z0-9_-]+$/.test(path)
      || /^\/admin\/(shop-applications|shop-relocations|seller-verifications)(\/\d+)?$/.test(path)
      || path === '/shop-management/address-change' || path === '/pass-verification' || path === '/cod-fee-wallet';
    return allowed ? path + url.search + url.hash : null;
  } catch { return null; }
}

export function adaptNotification(item) {
  return { id: item.id, title: item.title || 'Thông báo', message: item.message || '',
    read: item.isRead === true, createdAt: item.createdAt, target: notificationTarget(item.targetUrl) };
}

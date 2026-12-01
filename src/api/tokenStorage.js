const KEY = 'doosii-auth-session';
let epoch = 0;
let tokens;
const listeners = new Set();

function read() {
  if (tokens !== undefined) return tokens;
  try { tokens = JSON.parse(globalThis.localStorage?.getItem(KEY) || 'null'); }
  catch { tokens = null; }
  if (!tokens?.token || !tokens?.refreshToken) tokens = null;
  return tokens;
}

function write(next) {
  // Persist before changing memory so a storage failure cannot leave a half-login.
  if (next) globalThis.localStorage?.setItem(KEY, JSON.stringify(next));
  else globalThis.localStorage?.removeItem(KEY);
  tokens = next;
}

export const tokenStorage = {
  get: read,
  epoch: () => epoch,
  set(next) { write({ token: next.token, refreshToken: next.refreshToken }); epoch += 1; listeners.forEach(fn => fn('login')); },
  replace(next, expectedEpoch) {
    if (epoch !== expectedEpoch) throw new Error('Phiên đăng nhập đã thay đổi.');
    write({ token: next.token, refreshToken: next.refreshToken });
  },
  clear() {
    try { write(null); } finally { tokens = null; epoch += 1; listeners.forEach(fn => fn('logout')); }
  },
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};

if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('storage', event => {
    if (event.key === KEY || event.key === null) {
      tokens = undefined;
      epoch += 1;
      listeners.forEach(fn => fn('external'));
    }
  });
}

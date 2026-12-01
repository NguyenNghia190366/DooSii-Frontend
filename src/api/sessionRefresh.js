export function tokenExpiresAt(token) {
  try {
    const part = token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
    const { exp } = JSON.parse(atob(part));
    return Number.isFinite(exp) ? exp * 1000 : null;
  } catch { return null; }
}

// One coordinator per API client. SignalR receives this same instance, so both
// transports wait for the same rotation instead of consuming a refresh token twice.
export function createSessionRefresh(storage, requestRefresh, now = Date.now) {
  let pending;
  const check = epoch => {
    if (storage.epoch() !== epoch || !storage.get()) throw new Error('Phiên đăng nhập đã thay đổi.');
  };
  async function refresh(epoch, rejectedToken = storage.get()?.token) {
    check(epoch);
    if (storage.get().token !== rejectedToken) return storage.get().token;
    if (!pending || pending.epoch !== epoch) {
      const entry = { epoch };
      entry.promise = Promise.resolve().then(async () => {
        check(epoch);
        const result = await requestRefresh(storage.get().refreshToken);
        check(epoch);
        if (!result?.token || !result.refreshToken) throw new Error('Response phiên đăng nhập không hợp lệ.');
        storage.replace(result, epoch);
        return result.token;
      }).catch(error => {
        if (storage.epoch() === epoch && [400, 401, 403].includes(error.response?.status)) storage.clear();
        throw error;
      }).finally(() => { if (pending === entry) pending = undefined; });
      pending = entry;
    }
    const token = await pending.promise;
    check(epoch);
    return token;
  }
  return {
    refresh,
    async accessToken(epoch) {
      check(epoch);
      const token = storage.get().token;
      const expiry = tokenExpiresAt(token);
      return expiry !== null && expiry <= now() + 60000 ? refresh(epoch, token) : token;
    },
  };
}

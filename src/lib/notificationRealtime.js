// Events invalidate REST data. Payloads (especially broadcasts without IDs) are
// never inserted into the list or used to increment a potentially stale count.
export function connectResourceRefresh({ realtime, refresh, hub = 'notifications', events = ['ReceiveNotification', 'ReceiveBroadcast', 'NotificationsChanged'], interval = 30000, visible = () => true, schedule = setTimeout, cancel = clearTimeout }) {
  let stopped = false, dirty = false, loading = true, failed = false, timer = null;
  function flush() {
    timer = null;
    if (stopped || !dirty || loading || !visible()) return;
    dirty = false;
    // Block further reloads until React reports that the requests have settled.
    loading = true;
    refresh();
  }
  function invalidate() {
    if (stopped) return;
    dirty = true;
    if (timer === null && !loading && visible()) timer = schedule(flush, 250);
  }
  const unsubscribers = realtime ? [
    ...events.map(event => realtime.on(hub, event, invalidate)),
    realtime.onResync(hub, invalidate),
  ] : [];
  // Poll only when realtime is unavailable. REST on focus/reconnect catches up
  // missed events; polling also retries transient HTTP failures while offline.
  let fallback;
  function poll() {
    if (stopped) return;
    if (failed || realtime?.getSnapshot()[hub] !== 'connected') invalidate();
    fallback = schedule(poll, interval);
  }
  fallback = schedule(poll, interval);
  return {
    invalidate,
    update(busy, hasError = false) {
      loading = busy;
      failed = hasError;
      if (dirty && !busy) invalidate();
    },
    dispose() {
      stopped = true;
      if (timer !== null) cancel(timer);
      cancel(fallback);
      unsubscribers.forEach(unsubscribe => unsubscribe());
    },
  };
}
export const connectNotificationRefresh = options => connectResourceRefresh(options);

import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { notificationApi } from '../api/notificationApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { adaptNotification } from '../lib/notificationAdapter';
import { dateLabel } from '../lib/orderAdapter';
import { useApiResource } from '../lib/useApiResource';
import { useRealtime } from '../lib/realtimeContext';
import { connectNotificationRefresh } from '../lib/notificationRealtime';
import ApiResourceState from './ApiResourceState';

export default function NotificationsBell({ userId }) {
  const navigate = useNavigate();
  const realtime = useRealtime();
  const refreshBinding = useRef(null);
  const view = useRef(null);
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const mounted = useRef(true);
  const root = useRef(null);
  const bell = useRef(null);
  const sessionScope = `${userId}:${tokenStorage.epoch()}`;
  const loadCount = useCallback(async signal => {
    const epoch = tokenStorage.epoch();
    const count = await notificationApi.unreadCount(signal);
    if (epoch !== tokenStorage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.');
    return count;
  }, []);
  const count = useApiResource(loadCount, true, sessionScope);
  const loadList = useCallback(async signal => {
    const epoch = tokenStorage.epoch();
    const items = await notificationApi.list(unreadOnly, signal);
    if (epoch !== tokenStorage.epoch()) throw new Error('Phiên đăng nhập đã thay đổi.');
    return items.map(adaptNotification);
  }, [unreadOnly]);
  const list = useApiResource(loadList, open, sessionScope);
  const refreshCount = count.reload;
  const refreshList = list.reload;
  view.current = { open, loading: count.loading || (open && list.loading) };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const binding = connectNotificationRefresh({ realtime,
      visible: () => document.visibilityState === 'visible',
      refresh: () => { refreshCount(); if (view.current.open) refreshList(); },
    });
    refreshBinding.current = binding;
    binding.update(view.current.loading);
    // The hub may already be connected when this layout subscribes.
    if (realtime?.getSnapshot().notifications === 'connected') binding.invalidate();
    const onVisible = () => { if (document.visibilityState === 'visible') binding.invalidate(); };
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => { binding.dispose(); refreshBinding.current = null; window.removeEventListener('focus', onVisible); document.removeEventListener('visibilitychange', onVisible); };
  }, [realtime, userId, refreshCount, refreshList]);
  useEffect(() => { refreshBinding.current?.update(view.current.loading, !!count.error || (open && !!list.error)); }, [count.loading, list.loading, open, count.data, list.data, count.error, list.error]);
  useEffect(() => {
    if (!open) return;
    const onPointer = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const onKey = event => { if (event.key === 'Escape') { setOpen(false); bell.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
  async function mark(item = null) {
    if (pending.current) return;
    const epoch = tokenStorage.epoch();
    pending.current = true; setBusy(true); setError('');
    try {
      if (item && !item.read) await notificationApi.read(item.id, { sessionEpoch: epoch });
      if (!item) await notificationApi.readAll({ sessionEpoch: epoch });
      if (!mounted.current || epoch !== tokenStorage.epoch()) return;
      refreshCount(); refreshList();
      if (item?.target) { setOpen(false); navigate(item.target); }
    } catch (failure) {
      if (mounted.current && epoch === tokenStorage.epoch()) {
        setError(failure.response?.data?.message || getApiError(failure));
        if (failure.response?.status === 404) { refreshCount(); refreshList(); }
      }
    } finally { pending.current = false; if (mounted.current) setBusy(false); }
  }
  const unread = count.data;
  return <div ref={root} className="relative">
    <button ref={bell} type="button" onClick={() => { setOpen(value => !value); setError(''); refreshCount(); }} aria-label={`Thông báo${Number.isInteger(unread) ? `, ${unread} chưa đọc` : ''}`} aria-expanded={open} aria-controls={`notifications-${userId}`} className="relative text-slate-500 transition hover:text-doosii-primary">
      <Bell className="h-6 w-6" />
      {unread > 0 && <span aria-hidden="true" className="absolute -right-2 -top-2 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
      {!!count.error && <span aria-hidden="true" className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-amber-500" />}
    </button>
    {open && <section id={`notifications-${userId}`} aria-label="Danh sách thông báo" className="absolute right-0 top-10 z-[60] w-96 max-w-[90vw] space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
      <div className="flex items-center justify-between gap-3"><h2 className="font-bold text-slate-800">Thông báo</h2><button type="button" onClick={() => { refreshCount(); refreshList(); setError(''); }} disabled={busy} className="text-xs font-semibold text-indigo-600">Tải lại thông báo</button></div>
      <div className="flex flex-wrap items-center justify-between gap-2"><label className="flex items-center gap-2 text-xs text-slate-600"><input type="checkbox" checked={unreadOnly} onChange={event => setUnreadOnly(event.target.checked)} disabled={busy} />Chỉ chưa đọc</label><button type="button" onClick={() => mark()} disabled={busy || unread === 0 || count.loading || !!count.error} className="text-xs font-semibold text-indigo-600 disabled:opacity-40">Đọc tất cả</button></div>
      <ApiResourceState resource={count} />
      {error && <p role="alert" className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{error}</p>}
      <ApiResourceState resource={list} />
      {list.data && <div className="max-h-80 space-y-1 overflow-y-auto">
        {list.data.length === 0 ? <p className="py-4 text-sm text-slate-500">{unreadOnly ? 'Không có thông báo chưa đọc.' : 'Chưa có thông báo.'}</p> : list.data.map(item => <button key={item.id} type="button" disabled={busy} onClick={() => mark(item)} className={`block w-full rounded-xl px-3 py-3 text-left transition hover:bg-slate-100 disabled:opacity-60 ${item.read ? 'bg-white' : 'bg-indigo-50'}`}>
          <span className="block break-words text-sm font-bold text-slate-800">{!item.read && <span className="mr-1 text-indigo-600">●</span>}{item.title}</span>
          <span className="mt-1 block whitespace-pre-wrap break-words text-sm text-slate-600">{item.message}</span>
          <span className="mt-2 block text-xs text-slate-400">{dateLabel(item.createdAt)}{item.read ? ' · Đã đọc' : ' · Chưa đọc'}</span>
        </button>)}
      </div>}
      <p className="text-[11px] text-slate-400">Hiển thị tối đa 50 thông báo gần nhất{unreadOnly ? ' chưa đọc' : ''}.</p>
    </section>}
  </div>;
}

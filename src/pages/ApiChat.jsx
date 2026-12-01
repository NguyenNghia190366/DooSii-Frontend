import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import useStore from '../store/useStore';
import { chatApi } from '../api/chatApi';
import { shopApi } from '../api/shopApi';
import { productApi } from '../api/productApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { useApiResource } from '../lib/useApiResource';
import { chatId, chatPartner, mergeChatMessages, textMessageRequest, applyChatRead, catchUpChat } from '../lib/chatIntegration';
import { useRealtime } from '../lib/realtimeContext';
import { connectResourceRefresh } from '../lib/notificationRealtime';
import { dateLabel, money } from '../lib/orderAdapter';
import { productStatusLabels, adaptApiProductPage } from '../lib/productAdapter';
import ApiResourceState from '../components/ApiResourceState';
import UserAvatar from '../components/UserAvatar';
import ProductMedia from '../components/ProductMedia';

const errorText = error => error.response?.data?.message || getApiError(error);
export default function ApiChat() {
  const user = useStore(state => state.currentUser);
  const location = useLocation();
  if (!user) return <Navigate to="/login" state={{ from: '/chat' + location.search }} replace />;
  return <ChatInbox key={`${user.id}:${tokenStorage.epoch()}`} user={user} />;
}
function ChatInbox({ user }) {
  const realtime = useRealtime();
  const inboxSync = useRef(null);
  const inboxState = useRef(null);
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const conversationId = chatId(params.get('conversationId'));
  const shopId = chatId(params.get('shopId'));
  const productId = chatId(params.get('productId'));
  const hasContext = params.has('shopId');
  const load = useCallback(signal => chatApi.list({ page, pageSize: 20 }, signal), [page]);
  const inbox = useApiResource(load, true, `${user.id}:${tokenStorage.epoch()}`);
  inboxState.current = inbox;
  const refreshInbox = inbox.reload;
  useEffect(() => {
    const binding = connectResourceRefresh({ realtime, hub: 'chat', events: ['ConversationChanged'], interval: 10000,
      refresh: refreshInbox, visible: () => document.visibilityState === 'visible' });
    inboxSync.current = binding; binding.update(inboxState.current.loading, !!inboxState.current.error);
    if (realtime?.getSnapshot().chat === 'connected') binding.invalidate();
    const visible = () => { if (document.visibilityState === 'visible') binding.invalidate(); };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('focus', visible);
    return () => { binding.dispose(); inboxSync.current = null; document.removeEventListener('visibilitychange', visible); window.removeEventListener('focus', visible); };
  }, [realtime, refreshInbox]);
  useEffect(() => { inboxSync.current?.update(inbox.loading, !!inbox.error); }, [inbox.loading, inbox.data, inbox.error]);
  useEffect(() => { if (inbox.data && page > Math.max(1, inbox.data.totalPages)) setPage(Math.max(1, inbox.data.totalPages)); }, [inbox.data, page]);
  return <div className="space-y-5">
    <h1 className="sr-only">Tin nhắn với shop</h1>
    <div className="denim-chat-grid grid items-start gap-5 lg:grid-cols-[300px_1fr]">
      <aside className="denim-chat-inbox space-y-3 rounded-2xl border bg-white p-4">
        <div className="flex justify-between gap-2"><h2 className="font-bold">Hội thoại</h2><button onClick={refreshInbox} className="text-sm font-semibold text-indigo-600">Tải lại</button></div>
        <ApiResourceState resource={inbox} />
        {inbox.data?.items.map(item => { const partner = chatPartner(item, user.id); return <button key={item.id} onClick={() => setParams({ conversationId: item.id })} className={`flex w-full gap-3 rounded-xl p-3 text-left ${item.id === conversationId ? 'bg-indigo-50' : 'hover:bg-slate-50'}`}>
          <UserAvatar src={partner.avatarUrl} name={partner.fullName} className="h-10 w-10 shrink-0 rounded-full" />
          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{String(user.id) === String(item.buyerId) ? item.storeName || partner.fullName : partner.fullName}</span><span className="block truncate text-sm text-slate-500">{item.lastMessage?.messageType === 'PRODUCT_CARD' ? 'Thẻ sản phẩm' : item.lastMessage?.content || item.product?.title || 'Chưa có tin nhắn'}</span><span className="text-xs text-slate-400">{dateLabel(item.lastMessageAt)}</span>{item.unreadCount > 0 && <span className="ml-2 rounded-full bg-indigo-600 px-2 text-xs text-white">{item.unreadCount} chưa đọc</span>}</span>
        </button>; })}
        {inbox.data?.items.length === 0 && <p className="text-sm text-slate-500">Chưa có hội thoại. Mở một sản phẩm hoặc shop và chọn “Nhắn shop”.</p>}
        {inbox.data?.totalPages > 1 && <div className="flex justify-between text-sm"><button disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Trước</button><span>{page}/{inbox.data.totalPages}</span><button disabled={page >= inbox.data.totalPages} onClick={() => setPage(value => value + 1)}>Sau</button></div>}
      </aside>
      {hasContext ? <OpenChat key={`${shopId}-${productId}`} shopId={shopId} productId={productId} invalidProduct={params.has('productId') && !productId} onOpen={id => { setParams({ conversationId: id }, { replace: true }); refreshInbox(); }} /> : conversationId ? <ChatThread key={`${user.id}-${conversationId}`} id={conversationId} user={user} refreshInbox={refreshInbox} /> : <p className="rounded-2xl border bg-white p-6 text-slate-600">Chọn một hội thoại để bắt đầu.</p>}
    </div>
  </div>;
}
function OpenChat({ shopId, productId, invalidProduct, onOpen }) {
  const load = useCallback(async signal => {
    if (!shopId || invalidProduct) throw new Error('Shop hoặc sản phẩm không hợp lệ.');
    const epoch = tokenStorage.epoch();
    const shop = await shopApi.detail(shopId, signal);
    if (productId) { const product = await productApi.detail(productId, signal); if (String(product.store.storeId) !== String(shopId)) throw new Error('Sản phẩm không thuộc shop này.'); }
    return chatApi.create({ sellerId: shop.ownerId, productId: productId || null }, { signal, sessionEpoch: epoch });
  }, [shopId, productId, invalidProduct]);
  const resource = useApiResource(load);
  const opened = useRef(null);
  useEffect(() => { if (resource.data && opened.current !== resource.data.id) { opened.current = resource.data.id; onOpen(resource.data.id); } }, [resource.data, onOpen]);
  return <section className="rounded-2xl border bg-white p-5"><ApiResourceState resource={resource} /></section>;
}
function ChatProductCard({ product }) {
  if (!product) return <p className="text-sm text-slate-500">Sản phẩm không còn tồn tại.</p>;
  const body = <div className="flex gap-3 rounded-xl border bg-white p-3 text-slate-800"><ProductMedia src={product.thumbnailUrl} alt={product.title} className="h-16 w-16 shrink-0 rounded-lg object-cover" /><div><p className="font-semibold">{product.title}</p><p>{money(product.price)}</p><p className="text-xs text-slate-500">{product.isPublic ? productStatusLabels[product.status] || product.status : 'Không còn công khai'}</p></div></div>;
  return product.isPublic ? <Link to={`/product/${product.productId}`}>{body}</Link> : body;
}
function ChatThread({ id, user, refreshInbox }) {
  const realtime = useRealtime();
  const threadSync = useRef(null);
  const pollState = useRef({ busy: true, error: false });
  const roomDenied = useRef(false);
  const syncedCursor = useRef(null);
  const receipts = useRef(new Map());
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [older, setOlder] = useState(false);
  const [olderBusy, setOlderBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [showProducts, setShowProducts] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(null);
  const [newMessages, setNewMessages] = useState(false);
  const box = useRef(null);
  const rows = useRef([]);
  const controller = useRef(null);
  const scrollPlan = useRef(null);
  const pending = useRef(false);
  const lastRead = useRef(0);
  const reloadThread = useRef(null);
  const readBusy = useRef(false);
  const nearBottom = () => !box.current || box.current.scrollHeight - box.current.clientHeight - box.current.scrollTop < 80;
  const merge = useCallback((incoming, prepend = false) => {
    if (prepend && box.current) scrollPlan.current = { height: box.current.scrollHeight, top: box.current.scrollTop };
    else if (!scrollPlan.current) scrollPlan.current = nearBottom() ? 'bottom' : 'keep';
    const hasNew = incoming.some(item => !rows.current.some(row => row.id === item.id));
    if (hasNew && !prepend && scrollPlan.current === 'keep') setNewMessages(true);
    rows.current = mergeChatMessages(rows.current, incoming);
    for (const status of receipts.current.values()) rows.current = applyChatRead(rows.current, status, id, user.id);
    setMessages(rows.current);
  }, [id, user.id]);
  const readVisible = useCallback(async () => {
    if (!nearBottom() || document.visibilityState !== 'visible' || readBusy.current || !controller.current || controller.current.signal.aborted) return;
    const last = Math.min(rows.current.at(-1)?.id || 0, syncedCursor.current || 0);
    if (!last || last <= lastRead.current) return;
    const epoch = tokenStorage.epoch(); readBusy.current = true;
    try { await chatApi.read(id, last, { signal: controller.current.signal, sessionEpoch: epoch }); if (!controller.current.signal.aborted && epoch === tokenStorage.epoch()) { lastRead.current = last; refreshInbox(); } }
    catch (failure) { if (!controller.current.signal.aborted && epoch === tokenStorage.epoch()) setError(errorText(failure)); }
    finally { readBusy.current = false; }
  }, [id, refreshInbox]);
  useLayoutEffect(() => {
    const plan = scrollPlan.current; scrollPlan.current = null;
    if (box.current && plan === 'bottom') { box.current.scrollTop = box.current.scrollHeight; setNewMessages(false); }
    else if (box.current && plan && typeof plan === 'object') box.current.scrollTop = plan.top + box.current.scrollHeight - plan.height;
    readVisible();
  }, [messages, readVisible]);
  useEffect(() => {
    const abort = new AbortController(); controller.current = abort;
    const epoch = tokenStorage.epoch(); let busy = false;
    const valid = () => !abort.signal.aborted && epoch === tokenStorage.epoch();
    async function poll() {
      if (busy || !valid()) return;
      busy = true; pollState.current.busy = true; threadSync.current?.update(true);
      try {
        if (document.visibilityState !== 'visible') return;
        const meta = await chatApi.detail(id, abort.signal);
        if (!valid()) return;
        for (const status of meta.readStatuses || []) { const previous = receipts.current.get(status.readerId); if (!previous || status.upToId > previous.upToId) receipts.current.set(status.readerId, status); }
        setConversation(meta);
        const cursor = syncedCursor.current;
        if (cursor !== null) await catchUpChat({ cursor, load: query => chatApi.messages(id, query, abort.signal),
          accept: merge, advance: value => { syncedCursor.current = value; }, valid });
        if (!valid()) return;
        const latest = await chatApi.messages(id, { latestFirst: true, pageSize: 30 }, abort.signal);
        if (!valid()) return;
        if (syncedCursor.current === null) { setOlder(latest.hasMore); syncedCursor.current = Math.max(0, ...latest.items.map(item => item.id)); }
        merge(latest.items); setError(''); pollState.current.error = false; readVisible();
      } catch (failure) { if (valid()) { setError(errorText(failure)); pollState.current.error = true; } }
      finally { busy = false; if (valid()) { pollState.current.busy = false; setLoading(false); threadSync.current?.update(false, pollState.current.error || roomDenied.current); } }
    }
    reloadThread.current = poll;
    const focus = () => { if (document.visibilityState === 'visible') { threadSync.current?.invalidate(); readVisible(); } };
    poll(); window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus);
    return () => { abort.abort(); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus); };
  }, [id, merge, readVisible]);
  useEffect(() => {
    const epoch = tokenStorage.epoch();
    const valid = () => epoch === tokenStorage.epoch() && !controller.current?.signal.aborted;
    const binding = connectResourceRefresh({ realtime, hub: 'chat', events: [], interval: 5000,
      visible: () => document.visibilityState === 'visible', refresh: () => reloadThread.current?.() });
    threadSync.current = binding; binding.update(pollState.current.busy, pollState.current.error || roomDenied.current);
    const changed = value => { if (valid() && Number(value?.conversationId) === id) binding.invalidate(); };
    const subscriptions = realtime ? [
      ...['ReceiveMessage', 'ReceiveProductCard', 'ConversationChanged'].map(event => realtime.on('chat', event, changed)),
      realtime.on('chat', 'MessagesRead', status => {
        if (!valid() || Number(status?.conversationId) !== id) return;
        const previous = receipts.current.get(status.readerId);
        if (!previous || status.upToId > previous.upToId) receipts.current.set(status.readerId, status);
        rows.current = applyChatRead(rows.current, status, id, user.id); setMessages(rows.current);
        binding.invalidate();
      }),
      realtime.on('chat', 'RoomError', value => { if (valid() && Number(value?.conversationId) === id) { roomDenied.current = true; binding.update(pollState.current.busy, true); binding.invalidate(); } }),
      realtime.onResync('chat', () => { roomDenied.current = false; binding.invalidate(); }),
    ] : [];
    const unwatch = realtime?.watchConversation(id);
    if (realtime?.getSnapshot().chat === 'connected') binding.invalidate();
    return () => { subscriptions.forEach(unsubscribe => unsubscribe()); unwatch?.(); binding.dispose(); threadSync.current = null; };
  }, [realtime, id, user.id]);
  async function loadOlder() {
    if (olderBusy || !rows.current.length) return;
    const epoch = tokenStorage.epoch(); setOlderBusy(true);
    try { const batch = await chatApi.messages(id, { latestFirst: true, beforeId: rows.current[0].id, pageSize: 30 }, controller.current.signal); if (!controller.current.signal.aborted && epoch === tokenStorage.epoch()) { merge(batch.items, true); setOlder(batch.hasMore); } }
    catch (failure) { if (!controller.current.signal.aborted && epoch === tokenStorage.epoch()) setError(errorText(failure)); }
    finally { if (!controller.current.signal.aborted) setOlderBusy(false); }
  }
  async function send(request) {
    if (pending.current) return;
    const epoch = tokenStorage.epoch(); pending.current = true; setSending(true); setError('');
    try { const message = await chatApi[request.kind](id, request.body, { signal: controller.current.signal, sessionEpoch: epoch }); if (!controller.current.signal.aborted && epoch === tokenStorage.epoch()) { merge([message]); setFailed(null); if (request.kind === 'send') setDraft(value => value.trim() === request.body.content ? '' : value); refreshInbox(); } }
    catch (failure) { if (!controller.current.signal.aborted && epoch === tokenStorage.epoch()) { setFailed(request); setError(errorText(failure)); } }
    finally { pending.current = false; if (!controller.current.signal.aborted) setSending(false); }
  }
  function sendText(event) {
    event.preventDefault();
    try { const body = textMessageRequest(draft, failed?.kind === 'send' && failed.body.content === draft.trim() ? failed.body.clientRequestId : crypto.randomUUID()); send({ kind: 'send', body }); } catch (failure) { setError(failure.message); }
  }
  function sendCard(value) {
    const parsed = chatId(value); if (!parsed) { setError('Nhập mã sản phẩm hợp lệ.'); return; }
    send({ kind: 'card', body: { productId: parsed, clientRequestId: failed?.kind === 'card' && failed.body.productId === parsed ? failed.body.clientRequestId : crypto.randomUUID() } });
  }
  const partner = conversation ? chatPartner(conversation, user.id) : null;
  return <section className="denim-chat-thread space-y-4 rounded-2xl border bg-white p-4 sm:p-6">
    <div className="flex items-center gap-3">{partner && <UserAvatar src={partner.avatarUrl} name={partner.fullName} className="h-10 w-10 rounded-full" />}<div><h2 className="font-bold">{partner ? String(conversation.buyerId) === String(user.id) ? conversation.storeName || partner.fullName : partner.fullName : 'Hội thoại'}</h2>{conversation?.storeId && <Link to={`/shop/${conversation.storeId}`} className="text-xs text-indigo-600">Xem shop</Link>}</div></div>
    <button type="button" onClick={() => reloadThread.current?.()} className="text-sm font-semibold text-indigo-600">Tải lại hội thoại</button>
    {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
    {failed && <button disabled={sending} onClick={() => send(failed)} className="text-sm font-semibold text-indigo-600">Gửi lại {failed.kind === 'card' ? 'thẻ sản phẩm' : 'tin nhắn'}</button>}
    {conversation?.product && <div className="space-y-2"><ChatProductCard product={conversation.product} /><button disabled={sending || conversation.isClosed || !conversation.product.isPublic} onClick={() => sendCard(conversation.product.productId)} className="text-sm font-semibold text-indigo-600 disabled:opacity-40">Gửi thẻ sản phẩm này</button></div>}
    <div ref={box} onScroll={readVisible} aria-label="Lịch sử tin nhắn" className="denim-chat-history h-[420px] space-y-3 overflow-y-auto rounded-xl bg-slate-50 p-4">
      {loading && <p role="status">Đang tải tin nhắn...</p>}
      {older && <button disabled={olderBusy} onClick={loadOlder} className="block w-full text-sm font-semibold text-indigo-600">{olderBusy ? 'Đang tải…' : 'Tải tin nhắn cũ hơn'}</button>}
      {!loading && !messages.length && !error && <p className="text-sm text-slate-500">Chưa có tin nhắn. Hãy chào shop!</p>}
      {messages.map(message => <article key={message.id} className={`w-fit max-w-[90%] space-y-2 rounded-xl p-3 ${String(message.senderId) === String(user.id) ? 'ml-auto bg-indigo-100' : 'bg-white'}`}><p className="text-xs font-semibold text-slate-500">{message.senderName}</p>{!message.isDeleted && message.messageType === 'PRODUCT_CARD' ? <ChatProductCard product={message.productCard} /> : <p className="whitespace-pre-wrap break-words text-sm text-slate-800">{message.content}</p>}<p className="text-[11px] text-slate-400">{dateLabel(message.sentAt)}{String(message.senderId) === String(user.id) ? message.isRead ? ' · Đã đọc' : ' · Đã gửi' : ''}</p></article>)}
    </div>
    {newMessages && <button onClick={() => { box.current.scrollTop = box.current.scrollHeight; setNewMessages(false); readVisible(); }} className="text-sm font-semibold text-indigo-600">Có tin mới · Xem cuối hội thoại</button>}
    {conversation?.isClosed && <p className="text-sm text-slate-600">Hội thoại đã đóng; bạn vẫn có thể xem lịch sử.</p>}
    <form onSubmit={sendText} className="denim-chat-compose grid grid-cols-[minmax(0,1fr)_auto] items-stretch gap-2"><label htmlFor="chat-message" className="col-span-2 text-sm font-semibold">Tin nhắn</label><textarea id="chat-message" rows={2} maxLength={2000} value={draft} onChange={event => setDraft(event.target.value)} disabled={sending || !conversation || conversation.isClosed} placeholder="Nhập tin nhắn..." className="block w-full resize-none rounded-xl border px-3 py-2" /><button disabled={sending || !conversation || conversation.isClosed || !draft.trim()} className="rounded-xl bg-indigo-600 px-4 py-3 font-semibold text-white disabled:opacity-40">{sending ? 'Đang gửi…' : 'Gửi'}</button></form>
    <button type="button" aria-expanded={showProducts} disabled={sending || !conversation?.storeId || conversation.isClosed} onClick={() => setShowProducts(value => !value)} className="rounded-xl border bg-indigo-50 px-4 py-2 font-semibold text-indigo-600 disabled:opacity-40">{showProducts ? 'Đóng danh sách sản phẩm' : 'Gửi sản phẩm'}</button>
    {showProducts && conversation?.storeId && <ChatProductPicker key={conversation.storeId} storeId={conversation.storeId} disabled={sending || conversation.isClosed} onSend={sendCard} />}
  </section>;
}

function ChatProductPicker({ storeId, disabled, onSend }) {
  const [page, setPage] = useState(1);
  const load = useCallback(signal => productApi.listForShop(storeId, { page, pageSize: 6 }, signal).then(adaptApiProductPage), [storeId, page]);
  const resource = useApiResource(load);
  return <section aria-label="Chọn sản phẩm gửi trong hội thoại" className="space-y-3 rounded-xl border p-3">
    <h3 className="font-semibold">Sản phẩm đang bán của shop</h3><ApiResourceState resource={resource} />
    {resource.data?.items.length === 0 && <p className="text-sm">Shop chưa có sản phẩm còn bán.</p>}
    <div className="grid gap-3 sm:grid-cols-2">{resource.data?.items.map(product => <article key={product.id} className="flex items-center gap-3 rounded-lg border p-3"><ProductMedia src={product.image} alt={product.name} className="h-14 w-14 shrink-0 rounded-lg object-cover" /><div className="min-w-0 flex-1"><p className="break-words text-sm font-semibold">{product.name}</p><p className="text-sm">{money(product.price)}</p><button disabled={disabled || resource.loading} onClick={() => onSend(product.id)} className="mt-2 rounded-lg bg-indigo-600 px-3 py-1 text-sm text-white disabled:opacity-40">Gửi</button></div></article>)}</div>
    <div className="flex items-center justify-between gap-2 text-sm"><button disabled={page <= 1 || resource.loading} onClick={() => setPage(value => value - 1)}>Trang trước</button><span>Trang {page}</span><button disabled={resource.loading || !resource.data || page * 6 >= resource.data.totalItems} onClick={() => setPage(value => value + 1)}>Trang sau</button></div>
  </section>;
}

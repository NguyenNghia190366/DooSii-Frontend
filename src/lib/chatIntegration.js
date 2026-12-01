export const chatId = value => /^\d+$/.test(String(value || '')) && Number(value) > 0 && Number(value) <= 2147483647 ? Number(value) : null;
export const chatReturnPath = value => typeof value === 'string' && /^\/chat(?:\?[^\s\\#]*)?$/.test(value) ? value : '/dashboard';
export function mergeChatMessages(current, incoming) {
  const byId = new Map(current.map(item => [item.id, item]));
  for (const item of incoming) byId.set(item.id, byId.get(item.id)?.isRead ? { ...item, isRead: true } : item);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}
export const chatPartner = (conversation, userId) => String(conversation.buyerId) === String(userId) ? conversation.seller : conversation.buyer;
export function applyChatRead(messages, status, conversationId, userId) {
  if (Number(status?.conversationId) !== conversationId || !Number.isSafeInteger(status?.upToId) || status.upToId <= 0 || !Number.isSafeInteger(status?.readerId) || status.readerId === Number(userId)) return messages;
  return messages.map(message => Number(message.conversationId) === conversationId && Number(message.senderId) === Number(userId) && message.id <= status.upToId ? { ...message, isRead: true } : message);
}
// Only REST pages advance this cursor. A send response or socket arriving ahead
// of a missing page must not move it past messages we have never fetched.
export async function catchUpChat({ cursor, load, accept, advance, valid }) {
  let more = true;
  while (more && valid()) {
    const batch = await load({ afterId: cursor || undefined, pageSize: 100 });
    if (!valid()) return;
    const next = Math.max(cursor, ...batch.items.map(item => item.id));
    if (batch.hasMore && next <= cursor) throw new Error('Không thể tải tiếp lịch sử tin nhắn.');
    accept(batch.items); cursor = next; advance(cursor); more = batch.hasMore;
  }
}
export function textMessageRequest(content, clientRequestId) {
  if (!content.trim() || content.length > 2000) throw new Error('Tin nhắn cần từ 1 đến 2000 ký tự.');
  return { content: content.trim(), clientRequestId };
}

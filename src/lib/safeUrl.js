export function safeHttpsUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return trimmed;
  } catch {
    return null;
  }
}

export function isPositiveIntId(value) {
  const text = String(value ?? '');
  if (!/^[1-9]\d*$/.test(text)) return false;
  return Number.isSafeInteger(Number(text));
}

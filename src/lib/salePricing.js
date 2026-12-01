// VND platform fee is rounded once, half up, to match the backend decimal rule.
export function salePricing(value) {
  const text = String(value ?? '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (cents <= 0n || cents > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  const fee = (cents + 2000n) / 4000n;
  return { basePrice: Number(cents) / 100, fee: Number(fee), webPrice: Number(cents + fee * 100n) / 100 };
}

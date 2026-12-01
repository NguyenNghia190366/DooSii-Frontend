import { salePricing } from '../lib/salePricing';
const format = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(value) + ' ₫';
export default function SalePricePreview({ value }) {
  const price = salePricing(value);
  return <label className="block text-sm font-semibold">Giá bán trên web (đã gồm phí 2,5%)
    <input readOnly aria-label="Giá bán trên web (đã gồm phí 2,5%)" value={price ? format(price.webPrice) : ''} placeholder="Nhập giá để xem" className="mt-2 w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-indigo-900" />
    <span className="mt-1 block text-xs font-normal text-slate-500" aria-live="polite">{price ? `Giá nhập ${format(price.basePrice)} + phí ${format(price.fee)}. Chưa gồm vận chuyển.` : 'Giá nhập + 2,5%. Phí làm tròn đến đồng.'}</span>
  </label>;
}

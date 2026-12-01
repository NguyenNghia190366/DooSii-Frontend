import { Link } from 'react-router-dom';
import { money, dateLabel } from '../lib/orderAdapter.js';
import { withdrawalStatuses } from '../lib/withdrawal.js';
import { walletActivityLabels, walletActivityLink, walletSourceParts } from '../lib/unifiedWallet.js';

export default function WalletActivity({ data, onPage }) {
  if (!data.items.length) return <div className="py-6 text-slate-600"><p>Chưa có giao dịch trong nhóm này.</p>{data.page > 1 && <button onClick={() => onPage(data.page - 1)} className="mt-4 rounded-xl border px-4 py-2">Trang trước</button>}</div>;
  return <><div className="divide-y divide-slate-200">{data.items.map(row => {
    const source = walletSourceParts(row), link = walletActivityLink(row);
    const status = row.status === 'POSTED' ? 'Đã ghi nhận' : row.type === 'ORDER_PAYOUT' && row.status === 'COMPLETED' ? 'Đơn hoàn tất' : ({ REVIEW_REQUIRED: 'Cần đối soát', DISPUTED: 'Đang tranh chấp', PENDING: 'Đang chờ', COMPLETED: 'Hoàn tất', REFUND_DUE: 'Đang hoàn cho khách', REFUNDED: 'Đã hoàn cho khách', ...withdrawalStatuses }[row.status] || row.status);
    return <article key={row.id} className="space-y-3 py-5">
      <div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-bold text-slate-900">{walletActivityLabels[row.type] || row.type}</h3><p className="mt-1 text-sm text-slate-500">{dateLabel(row.createdAt)} · {status}</p></div><p className="text-lg font-bold tabular-nums">{money(row.amount)}</p></div>
      <p className="break-words text-sm text-slate-600">{row.description}</p>
      <div className={`rounded-xl px-3 py-2 text-sm ${row.source === 'UNKNOWN' ? 'bg-amber-50 text-amber-900' : 'bg-slate-50 text-slate-700'}`}><p className="font-semibold">Nguồn: {source.label}</p>{source.parts.length > 0 && <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">{source.parts.map(part => <span key={part.label}>{part.label}: <strong>{money(part.amount)}</strong></span>)}</p>}</div>
      {row.type === 'FEE_HOLD' && <p className="text-sm text-slate-500">Chuyển từ khả dụng sang đang giữ; chưa thu phí.</p>}
      {row.type === 'FEE_CHARGE' && <p className="text-sm text-slate-500">Thu từ khoản đã giữ; không trừ số dư khả dụng lần nữa.</p>}
      {row.type === 'FEE_RELEASE' && <p className="text-sm text-slate-500">Trả về đúng nguồn của khoản giữ ban đầu.</p>}
      {row.type === 'ORDER_PAYOUT' && <p className="text-sm text-slate-500">Tiền chỉ sử dụng được khi đủ điều kiện giải ngân; xem số dư khả dụng phía trên.</p>}
      {row.type === 'WITHDRAWAL' && <p className="text-sm text-slate-500">Nguồn của yêu cầu rút; số tiền âm không đồng nghĩa ngân hàng đã chuyển tiền.</p>}
      {link && <Link to={link.to} className="inline-block text-sm font-semibold text-indigo-700 underline">{link.label}</Link>}
    </article>;
  })}</div><nav aria-label="Phân trang lịch sử ví" className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4"><span className="text-sm text-slate-600">Trang {data.page} · {data.totalCount} giao dịch</span><div className="flex gap-2"><button onClick={() => onPage(data.page - 1)} disabled={data.page <= 1} className="rounded-xl border px-4 py-2 disabled:opacity-40">Trang trước</button><button onClick={() => onPage(data.page + 1)} disabled={data.page * data.pageSize >= data.totalCount} className="rounded-xl border px-4 py-2 disabled:opacity-40">Trang sau</button></div></nav></>;
}

import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import SellerWalletAccess from '../components/SellerWalletAccess';
import WithdrawalForm from '../components/WithdrawalForm';
import WithdrawalPayoutStatus from '../components/WithdrawalPayoutStatus';
import CodFeeTopUp from '../components/CodFeeTopUp';
import WalletActivity from '../components/WalletActivity';
import ApiResourceState from '../components/ApiResourceState';
import { withdrawalStatuses } from '../lib/withdrawal.js';
import { walletFilters } from '../lib/unifiedWallet.js';
import useStore from '../store/useStore';
import { tokenStorage } from '../api/tokenStorage.js';
import { walletApi } from '../api/walletApi.js';
import { useApiResource } from '../lib/useApiResource.js';
import { money, dateLabel } from '../lib/orderAdapter.js';

const panel = 'space-y-4 rounded-2xl border border-slate-200 bg-white p-5';
const amount = value => Number.isFinite(value) ? money(value) : 'Chưa có dữ liệu';
export default function Wallet() {
  const user = useStore(state => state.currentUser);
  if (!user) return <Navigate to="/login" replace />;
  return <SellerWalletAccess key={`${user.id}:${tokenStorage.epoch()}`} user={user}><WalletContent personal={user.role === 'CasualUser'} /></SellerWalletAccess>;
}
export function WalletContent({ personal }) {
  const [page, setPage] = useState(1), [filter, setFilter] = useState('ALL');
  const location = useLocation();
  const loadSummary = useCallback(signal => walletApi.summary(signal), []);
  const loadWithdrawals = useCallback(signal => walletApi.withdrawals(signal), []);
  const loadActivity = useCallback(signal => walletApi.transactions(page, filter, signal), [page, filter]);
  const summary = useApiResource(loadSummary), withdrawals = useApiResource(loadWithdrawals), activity = useApiResource(loadActivity);
  const { reload: reloadSummary } = summary, { reload: reloadWithdrawals } = withdrawals, { reload: reloadActivity } = activity;
  const refresh = useCallback(() => { reloadSummary(); reloadWithdrawals(); reloadActivity(); }, [reloadSummary, reloadWithdrawals, reloadActivity]);
  const pending = withdrawals.data?.some(row => row.status === 'PENDING' || ['READY', 'SUBMITTING', 'PROCESSING', 'REVIEW_REQUIRED'].includes(row.payoutStatus));
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => { if (!document.hidden) refresh(); }, 15000);
    return () => clearInterval(timer);
  }, [pending, refresh]);
  useEffect(() => {
    if (['#cod-fee-top-up', '#withdrawal', '#wallet-history', '#withdrawal-history'].includes(location.hash)) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [location.hash]);
  return <div className="mx-auto max-w-6xl space-y-6 pb-8">
    <Link to="/dashboard" className="text-sm font-semibold text-indigo-700">← Tổng quan</Link>
    <header className="denim-wallet-header flex flex-wrap items-start justify-between gap-4"><div><p className="mb-1 text-xs font-bold uppercase tracking-widest text-slate-500">{personal ? 'Ví người bán cá nhân' : 'Ví người bán'}</p><h1 className="text-3xl font-bold">Ví DooSii</h1><p className="mt-2 text-slate-600">Tiền bán hàng và tiền trả phí, quản lý trong một nơi.</p></div><button onClick={refresh} disabled={summary.loading || withdrawals.loading || activity.loading} className="rounded-xl border bg-white px-4 py-2 font-semibold disabled:opacity-40">Tải lại ví</button></header>
    <nav aria-label="Thao tác ví" className="flex flex-wrap gap-3"><a href="#cod-fee-top-up" className="rounded-xl bg-indigo-700 px-5 py-3 font-semibold text-white">Nạp tiền PayOS</a><a href="#withdrawal" className="rounded-xl border bg-white px-5 py-3 font-semibold">Rút về ngân hàng</a><a href="#wallet-history" className="rounded-xl border bg-white px-5 py-3 font-semibold">Lịch sử giao dịch</a></nav>
    <ApiResourceState resource={summary} missing="Không tìm thấy ví của tài khoản này." />
    {summary.data && <WalletSummary wallet={summary.data} />}
    <div className="grid items-start gap-6 xl:grid-cols-2"><CodFeeTopUp onCredited={refresh} /><WithdrawalForm personal={personal} wallet={summary.data} history={withdrawals.data} onChanged={refresh} /></div>
    <section id="wallet-history" className={`${panel} scroll-mt-6`}><div><h2 className="text-xl font-bold">Lịch sử giao dịch chung</h2><p className="mt-2 text-sm text-slate-600">Theo thời gian mới nhất. Mỗi khoản ghi rõ nguồn tiền; giữ phí và thu phí là hai bước của cùng khoản tiền, không cộng các dòng lịch sử để tính số dư.</p></div>
      <div role="group" aria-label="Lọc lịch sử ví" className="flex flex-wrap gap-2">{walletFilters.map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(1); }} className={`rounded-full border px-4 py-2 text-sm font-semibold ${filter === value ? 'border-indigo-700 bg-indigo-700 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>{label}</button>)}</div>
      <ApiResourceState resource={activity} />{activity.data && <WalletActivity data={activity.data} onPage={setPage} />}
    </section>
    <section id="withdrawal-history" className={`${panel} scroll-mt-6`}><h2 className="text-xl font-bold">Tiến trình rút tiền</h2><ApiResourceState resource={withdrawals} missing="Không tìm thấy lịch sử yêu cầu rút." />
      {withdrawals.data && (!withdrawals.data.length ? <p className="text-slate-600">Chưa có yêu cầu rút tiền.</p> : <div className="divide-y">{withdrawals.data.map(item => <article key={item.id} className="space-y-2 py-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-semibold">Yêu cầu #{item.id} · {withdrawalStatuses[item.status] || item.status}</h3><span className="font-bold">{money(item.amount)}</span></div><p className="break-words">{item.bankName} · {item.accountNumber} · {item.accountHolder}</p><p className="text-sm text-slate-500">Gửi: {dateLabel(item.createdAt)}{item.processedAt && ` · Xử lý: ${dateLabel(item.processedAt)}`}</p><WithdrawalPayoutStatus item={item} />{item.adminNote && <p className="whitespace-pre-wrap break-words">{item.adminNote}</p>}</article>)}</div>)}
    </section>
  </div>;
}
export function WalletSummary({ wallet }) {
  return <div className="space-y-4">
    {wallet.requiresReconciliation && <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950"><p className="font-bold">Ví cần đối soát</p><p className="mt-1">Tạm thời chưa thể rút hoặc giữ thêm phí. Hãy liên hệ DooSii để kiểm tra nguồn tiền.</p>{wallet.deficitAmount > 0 && <p>Thiếu hụt tiền bán hàng: {money(wallet.deficitAmount)}</p>}{wallet.topUpDeficitAmount > 0 && <p>Thiếu hụt tiền nạp: {money(wallet.topUpDeficitAmount)}</p>}</div>}
    <div className="denim-wallet-summary grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-indigo-200 bg-indigo-50 p-6"><h2 className="font-semibold text-indigo-950">Có thể rút</h2><p className="my-3 break-words text-3xl font-bold tabular-nums text-indigo-950">{amount(wallet.availableBalance)}</p><div className="text-sm text-indigo-950">Tiền bán hàng đã đủ điều kiện, sau các khoản giữ và yêu cầu rút.</div></section><section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6"><h2 className="font-semibold text-emerald-950">Có thể trả phí</h2><p className="my-3 break-words text-3xl font-bold tabular-nums text-emerald-950">{amount(wallet.feeSpendableBalance)}</p><div className="text-sm text-emerald-950">Ưu tiên tiền nạp, thiếu mới dùng tiền bán khả dụng cho COD hoặc giữ món.</div></section></div>
    <p className="text-sm text-slate-600">Hai số trên có phần tiền bán hàng dùng chung, không cộng lại thành tổng số dư. Tiền nạp chỉ trả phí, chưa được rút về ngân hàng.</p>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{[
      ['Tiền nạp còn lại', wallet.topUpAvailableBalance], ['Phí đang giữ', wallet.feeHeldBalance], ['Đang chờ duyệt rút', wallet.pendingWithdrawalAmount],
      ['Chờ giải ngân', wallet.pendingReleaseBalance], ['Ký quỹ / đang tranh chấp', wallet.escrowHoldingBalance],
    ].map(([label, value]) => <section key={label} className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="text-sm text-slate-600">{label}</h3><p className="mt-2 break-words text-xl font-bold tabular-nums">{amount(value)}</p></section>)}</div>
    <p className="text-sm text-slate-600">Phí đang giữ gồm {amount(wallet.topUpFeeHeldBalance)} tiền nạp và {amount(wallet.earningsFeeHeldBalance)} tiền bán hàng. Tiền COD và phần khách trả trực tiếp tại shop không được cộng vào ví; cọc chỉ ghi phần ròng đủ điều kiện sau hoa hồng.</p>
  </div>;
}

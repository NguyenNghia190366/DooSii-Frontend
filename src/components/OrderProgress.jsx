import { Check, PackageCheck, PackageOpen, Truck } from 'lucide-react';
import { dateLabel, serverDate } from '../lib/orderAdapter';
import './order-progress.css';

export default function OrderProgress({ order, sellerLabel = 'Shop' }) {
  const exception = ['CANCELLED', 'DISPUTED', 'REFUNDED', 'COD_RETURNED'].includes(order.status);
  const steps = [
    { title: 'Khách đã đặt hàng', done: 'Đã đặt hàng', waiting: 'Chưa có thông tin', time: order.createdAt, Icon: PackageOpen },
    { title: `${sellerLabel} gửi hàng cho đơn vị vận chuyển`, done: 'Đã gửi', waiting: `${sellerLabel} chưa gửi hàng cho đơn vị vận chuyển`, time: order.shippedAt, Icon: Truck },
    ...(order.paymentMethod === 'PAYOS' ? [{ title: 'Khách nhận hàng', done: 'Đã ghi nhận nhận hàng', waiting: 'Chờ khách xác nhận nhận hàng', time: order.deliveredAt, Icon: PackageCheck }] : []),
    { title: 'Hoàn tất đơn hàng', done: order.status === 'COD_COMPLETED' ? 'Người bán xác nhận giao hàng và thu tiền COD' : 'Đã hoàn tất', waiting: 'Chưa hoàn tất', time: ['COMPLETED_RELEASED', 'COD_COMPLETED'].includes(order.status) ? order.completedAt : null, Icon: PackageCheck },
  ];
  return <section className="order-progress" aria-labelledby="order-progress-title">
    <div className="order-progress-heading"><div><p className="order-progress-eyebrow">THEO DÕI ĐƠN HÀNG</p><h2 id="order-progress-title">Tiến trình đơn hàng</h2></div><span className="order-progress-status">{order.statusLabel}</span></div>
    <ol className="order-progress-steps">{steps.map(({ title, done, waiting, time, Icon }, index) => {
      const complete = !!serverDate(time);
      return <li key={title} className={`order-progress-step ${complete ? 'is-complete' : 'is-waiting'}`}>
        <div className="order-progress-marker" aria-hidden="true"><Icon size={21} strokeWidth={1.7} />{complete && <span><Check size={11} strokeWidth={2.5} /></span>}</div>
        <div className="order-progress-body"><span className="order-progress-number">0{index + 1}</span><h3>{title}</h3><p className="order-progress-state">{complete ? done : waiting}</p>{complete && <time dateTime={serverDate(time).toISOString()}>{dateLabel(time)}</time>}</div>
      </li>;
    })}</ol>
    {exception && <p className="order-progress-exception" role="status">Trạng thái hiện tại: <strong>{order.statusLabel}</strong></p>}
  </section>;
}

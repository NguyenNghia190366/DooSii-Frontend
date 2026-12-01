import RetiredCommerceNotice from '../components/RetiredCommerceNotice';

// The former checkout stored only local product snapshots, without a verified API identity.
// Ask the buyer to select a current listing instead of interpreting old numeric IDs as API IDs.
export default function Checkout() {
  return <RetiredCommerceNotice title="Vui lòng chọn lại sản phẩm để đặt hàng">
    <p className="text-slate-600">Trang thanh toán cũ không còn nhận đơn. Hãy mở sản phẩm đang bán để xem giá, tình trạng và thông tin thanh toán hiện tại.</p>
  </RetiredCommerceNotice>;
}

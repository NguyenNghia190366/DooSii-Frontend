import { transferLabel } from '../lib/bankTransfer';
export default function WithdrawalPayoutStatus({ item }) {
  if (item.payoutStatus) return <div className="space-y-2"><p>Lệnh chi #{item.bankTransferId}: {transferLabel({ status: item.payoutStatus, providerMode: item.payoutMode })}</p>{['FAILED', 'REVIEW_REQUIRED'].includes(item.payoutStatus) && <p className="text-amber-800">Khoản tiền vẫn được giữ để đối soát. Không tạo yêu cầu mới cho cùng khoản chi; liên hệ DooSii và cung cấp mã yêu cầu rút cùng mã lệnh chi.</p>}</div>;
  if (item.status === 'APPROVED') return <p className="rounded-xl bg-amber-50 p-3">Yêu cầu đã duyệt nội bộ nhưng chưa có lệnh chi ngân hàng.{!item.bankBin && ' Yêu cầu cũ thiếu mã BIN ngân hàng.'} Liên hệ DooSii để đối soát; chưa có xác nhận tiền đã chuyển.</p>;
  return null;
}

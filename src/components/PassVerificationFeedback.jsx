export default function PassVerificationFeedback({ resource }) {
  if (resource.status === 'LOADING') return <p role="status" className="rounded-xl bg-slate-50 p-5 text-slate-600">Đang kiểm tra trạng thái xác thực…</p>;
  if (resource.status !== 'ERROR') return null;
  return <div role="alert" className="space-y-3 rounded-xl bg-red-50 p-5 text-red-800">
    <p className="font-semibold">Chưa lấy được trạng thái xác thực.</p>
    <p className="text-sm">{resource.error || 'Dữ liệu trả về chưa hợp lệ.'}</p>
    <p className="text-sm">Chưa thể xác định kết quả hồ sơ. Cậu hãy thử kiểm tra lại.</p>
    <button type="button" onClick={resource.reload} className="font-semibold underline">Thử lại trạng thái xác thực</button>
  </div>;
}

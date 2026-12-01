import { useRef, useState } from 'react';
import useStore from '../store/useStore';
import { pruneRetiredMedia } from '../lib/shopApplicationMedia';

export default function LocalDataHistory() {
  const archive = useStore(state => state.legacyArchive);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const hasHistory = Object.values(archive.data).some(value => Array.isArray(value) ? value.length : value != null);
  function download() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(archive, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url; link.download = 'doosii-lich-su-local.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function cleanup() {
    if (pending.current) return;
    pending.current = true; setBusy(true); setMessage('');
    try { const count = await pruneRetiredMedia(); setMessage(`Đã dọn ${count} tệp không còn được tham chiếu. Lịch sử và ảnh còn dùng được giữ lại.`); }
    catch (error) { setMessage(error.message); }
    finally { pending.current = false; setBusy(false); }
  }
  return <details className="rounded-2xl border bg-white p-5">
    <summary className="cursor-pointer font-semibold text-slate-800">Dữ liệu cũ trên thiết bị</summary>
    <div className="mt-4 space-y-4 text-sm text-slate-600">
      <p>Lịch sử của phiên bản local chỉ được giữ để tham khảo trên trình duyệt này, có thể gồm dữ liệu của nhiều tài khoản từng dùng thiết bị. Không được gắn vào tài khoản hiện tại hoặc gửi lên máy chủ.</p>
      <p>{hasHistory ? 'Bạn có thể tải bản JSON chứa thông tin cũ; tệp ảnh vẫn nằm trên thiết bị, không được đóng gói trong JSON.' : 'Thiết bị chưa có lịch sử local cần lưu trữ.'} Đơn hàng và đánh giá đang sử dụng đều được tải từ máy chủ.</p>
      <div className="flex flex-wrap gap-4">{hasHistory && <button type="button" onClick={download} className="font-semibold text-indigo-600">Tải lịch sử local (JSON)</button>}<button type="button" disabled={busy} onClick={cleanup} className="font-semibold text-indigo-600 disabled:opacity-50">{busy ? 'Đang dọn tệp…' : 'Dọn tệp local không còn dùng'}</button></div>
      {message && <p role="status">{message}</p>}
    </div>
  </details>;
}

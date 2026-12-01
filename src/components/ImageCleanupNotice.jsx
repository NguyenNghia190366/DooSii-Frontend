import { useEffect, useState } from 'react';
import { cleanupJobs, drainImageCleanup, retryImageCleanup, subscribeImageCleanup } from '../lib/imageCleanup';
import { deleteImage } from '../api/uploadApi';
import { tokenStorage } from '../api/tokenStorage';
import useStore from '../store/useStore';

export default function ImageCleanupNotice({ userId }) {
  const [revision, setRevision] = useState(0);
  useEffect(() => subscribeImageCleanup(() => setRevision(value => value + 1)), []);
  const epoch = tokenStorage.epoch();
  useEffect(() => {
    const checkSession = () => {
      if (tokenStorage.epoch() !== epoch || String(useStore.getState().currentUser?.id) !== String(userId)) throw new Error('Phiên đăng nhập đã thay đổi.');
    };
    void drainImageCleanup(userId, { checkSession, runKey: `${userId}:${epoch}`, remove: publicId => deleteImage(publicId, { sessionEpoch: epoch }) }).catch(() => {});
  }, [userId, epoch, revision]);
  const failed = cleanupJobs(userId).filter(item => item.status === 'failed');
  if (!failed.length) return null;
  return <aside role="status" className="mb-5 space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
    <p>Thông tin đã lưu. Còn {failed.length} ảnh cũ chưa dọn được trên máy chủ.</p>
    <p>{failed[0].error}</p>
    <button type="button" className="font-semibold underline" onClick={() => retryImageCleanup(userId)}>Thử xóa ảnh lại</button>
  </aside>;
}

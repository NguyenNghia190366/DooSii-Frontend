import { useEffect, useState } from 'react';
import { passVerificationApi } from '../api/passVerificationApi';
import { tokenStorage } from '../api/tokenStorage';
export default function PrivateIdentityImage({ userId, side, onLoaded }) {
  const [url, setUrl] = useState(''), [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController(), epoch = tokenStorage.epoch(); let objectUrl;
    passVerificationApi.image(userId, side, controller.signal).then(blob => {
      if (controller.signal.aborted || epoch !== tokenStorage.epoch()) return;
      objectUrl = URL.createObjectURL(blob); setUrl(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [userId, side]);
  return <div className="admin-media-preview"><p>{side === 'front' ? 'CCCD mặt trước' : 'CCCD mặt sau'}</p>{failed ? <p role="alert">Không mở được ảnh. Tải lại hồ sơ trước khi duyệt.</p> : url ? <img src={url} alt={side === 'front' ? 'CCCD mặt trước' : 'CCCD mặt sau'} onLoad={() => onLoaded?.(side)} onError={() => setFailed(true)} /> : <p role="status">Đang mở ảnh riêng tư…</p>}</div>;
}

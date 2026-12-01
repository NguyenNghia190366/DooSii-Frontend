import { useEffect, useId, useRef, useState } from 'react';
import { Check, ImagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { verificationImageError } from '../lib/passVerification';

export default function IdentityPhotoPicker({ side, file, disabled, onChange, onReady }) {
  const id = useId(), input = useRef(null);
  const [preview, setPreview] = useState(''), [error, setError] = useState('');
  const label = side === 'front' ? 'Mặt trước' : 'Mặt sau';
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function choose(event) {
    const next = event.target.files?.[0];
    event.target.value = '';
    if (!next) return;
    const message = verificationImageError(next);
    setError(message);
    onChange(side, message ? null : next);
  }
  function remove() { setError(''); onChange(side, null); }
  return <div className="identity-photo-picker">
    <div className="identity-photo-heading"><strong>{label}</strong><span>Bắt buộc</span></div>
    <label htmlFor={id} className={`identity-photo-dropzone${file ? ' has-photo' : ''}`}>
      <input ref={input} id={id} type="file" accept="image/jpeg,image/png" disabled={disabled} onChange={choose} className="sr-only" aria-label={`Ảnh CCCD ${label.toLowerCase()}`} aria-required="true" aria-invalid={!!error} aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`} />
      {preview ? <img key={preview} src={preview} alt={`Xem trước CCCD ${label.toLowerCase()}`} onLoad={() => onReady(side, true)} onError={() => { setError('Không đọc được ảnh. Cậu hãy chọn ảnh JPG/PNG hợp lệ.'); onChange(side, null); }} /> : <span className="identity-photo-placeholder"><ImagePlus size={30} strokeWidth={1.4} aria-hidden="true" /><strong>Chọn ảnh {label.toLowerCase()}</strong><small>Ảnh rõ nét, đủ bốn góc</small></span>}
    </label>
    <p id={`${id}-help`} className="identity-photo-file">{file ? <><Check size={14} aria-hidden="true" /><span>{file.name}</span></> : 'JPG/PNG · Tối đa 5 MB mỗi ảnh'}</p>
    {file && <div className="identity-photo-actions"><button type="button" disabled={disabled} onClick={() => input.current?.click()}><RefreshCw size={14} aria-hidden="true" />Đổi ảnh {label.toLowerCase()}</button><button type="button" disabled={disabled} onClick={remove} aria-label={`Bỏ ảnh ${label.toLowerCase()}`}><Trash2 size={14} aria-hidden="true" />Bỏ ảnh</button></div>}
    {error && <p id={`${id}-error`} role="alert" className="verification-field-error">{error}</p>}
  </div>;
}

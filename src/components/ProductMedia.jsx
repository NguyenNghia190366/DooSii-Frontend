import { useState } from 'react';

export default function ProductMedia({ product, mediaId: _mediaId, src: directSrc, type, alt, className = '', ...props }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const src = directSrc || product?.image;
  const label = alt || product?.name || 'Ảnh sản phẩm';
  if (!src || failedSrc === src) return <div role="img" aria-label={label} className={`flex items-center justify-center bg-slate-100 p-3 text-center text-xs text-slate-500 ${className}`}>{failedSrc === src ? 'Không tải được ảnh/video' : 'Chưa có ảnh'}</div>;
  const onError = event => { setFailedSrc(src); props.onError?.(event); };
  return type?.startsWith('video/')
    ? <video src={src} controls preload="metadata" playsInline aria-label={label} className={className} {...props} onError={onError} />
    : <img src={src} alt={label} className={className} {...props} onError={onError} />;
}

export function ProductGallery({ product, thumbnailLayout = 'grid', hideSingleThumbnail = false, aspect = 'portrait' }) {
  const [selection, setSelection] = useState(null);
  const selectedId = product.media?.some(item => item.id === selection) ? selection : product.coverMediaId;
  const selected = product.media?.find(item => item.id === selectedId);
  return <div className="space-y-3">
    <div className={`${aspect === 'wide' ? 'aspect-[4/3]' : 'aspect-[4/5]'} overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-lg`}>
      <ProductMedia key={selectedId || product.id} product={product} mediaId={selectedId} src={selected?.url} type={selected?.type} className="h-full w-full object-contain" />
    </div>
    {!!product.media?.length && !(hideSingleThumbnail && product.media.length === 1) && <div className={thumbnailLayout === 'scroll' ? 'flex gap-3 overflow-x-auto pb-2' : 'grid grid-cols-4 gap-2'}>
      {product.image && !product.coverMediaId && <button type="button" onClick={() => setSelection(null)} className="overflow-hidden rounded-xl border-2 border-slate-200" aria-label="Xem ảnh bìa hiện tại"><img src={product.image} alt="Ảnh bìa hiện tại" className="aspect-square w-full object-cover" /></button>}
      {product.media.map((item, index) => <button key={item.id} type="button" onClick={() => setSelection(item.id)} aria-label={`Xem ${item.type.startsWith('video/') ? 'video' : 'ảnh'} ${index + 1}`} aria-pressed={selectedId === item.id} className={`overflow-hidden rounded-xl border-2 ${thumbnailLayout === 'scroll' ? 'w-24 shrink-0 sm:w-28' : ''} ${selectedId === item.id ? 'border-indigo-600' : 'border-slate-200'}`}>
        {item.type.startsWith('video/') ? <span className="flex aspect-square items-center justify-center bg-slate-100 text-sm font-bold text-indigo-600">▶ Video</span> : <ProductMedia mediaId={item.id} src={item.url} alt={`Ảnh ${index + 1} của ${product.name}`} className="aspect-square w-full object-cover" />}
      </button>)}
    </div>}
  </div>;
}

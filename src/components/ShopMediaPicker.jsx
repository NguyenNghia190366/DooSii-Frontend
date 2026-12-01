import { useEffect, useRef, useState } from 'react';
import { Play, Plus, X } from 'lucide-react';

function FilePreview({ file, label, onRemove, large = false }) {
  const [url, setUrl] = useState('');
  const [playing, setPlaying] = useState(false);
  const videoRef = useRef(null);

  useEffect(() => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    setPlaying(false);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  const isVideo = file.type.startsWith('video/');

  return <div className={`group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 ${large ? 'h-40' : 'aspect-[4/3]'}`}>
    {url && (isVideo
      ? <video ref={videoRef} src={url} controls={playing} preload="metadata" playsInline className="h-full w-full object-cover" aria-label={label} />
      : <img src={url} alt={label} className="h-full w-full object-cover" />)}
    {isVideo && !playing && <button type="button" onClick={async () => {
      try {
        await videoRef.current?.play();
        setPlaying(true);
      } catch { setPlaying(false); }
    }} aria-label={`Phát video ${label}`} className="absolute inset-0 flex items-center justify-center bg-black/20 text-white hover:bg-black/30">
      <span className="rounded-full bg-indigo-500 p-3 shadow-lg"><Play className="h-6 w-6 fill-current" /></span>
    </button>}
    <button type="button" onClick={onRemove} aria-label={`Xóa ${label}`} className="absolute right-2 top-2 rounded-full bg-white/95 p-1.5 text-slate-700 shadow hover:text-red-600">
      <X className="h-4 w-4" />
    </button>
    <span className="absolute bottom-0 left-0 right-0 truncate bg-black/55 px-2 py-1 text-xs text-white" title={file.name}>{file.name}</span>
  </div>;
}

function AddFileTile({ label, accept, multiple = false, onChange, large = false }) {
  return <div className={`relative flex items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-white text-slate-600 transition hover:border-indigo-500 hover:bg-indigo-50 hover:text-indigo-600 ${large ? 'h-40' : 'aspect-[4/3]'}`}>
    <Plus className="h-12 w-12" aria-hidden="true" />
    <input type="file" accept={accept} multiple={multiple} onChange={event => {
      onChange(Array.from(event.target.files || []));
      event.target.value = '';
    }} aria-label={label} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
  </div>;
}

export default function ShopMediaPicker({ shopFiles, setShopFiles, frontFile, setFrontFile, backFile, setBackFile, showIdentity = true, imagesOnly = false }) {
  return <div className="space-y-7">
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-semibold text-slate-800">{imagesOnly ? 'Ảnh shop (tối đa 8 ảnh, gồm ảnh đã lưu)' : 'Ảnh / video shop (tối đa 8 tệp)'}</h3>
        <span className="text-sm text-slate-500">{shopFiles.length}/8</span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
        {shopFiles.length < 8 && <AddFileTile label={imagesOnly ? 'Thêm ảnh shop' : 'Thêm ảnh hoặc video shop'} accept={imagesOnly ? 'image/jpeg,image/png,image/webp' : 'image/*,video/*'} multiple onChange={files => setShopFiles(previous => [...previous, ...files])} />}
        {shopFiles.map((file, index) => <FilePreview key={`${file.name}-${file.lastModified}-${index}`} file={file} label={`Tệp shop ${index + 1}`} onRemove={() => setShopFiles(previous => previous.filter((_, fileIndex) => fileIndex !== index))} />)}
      </div>
      <p className="mt-2 text-xs text-slate-500">{imagesOnly ? 'Ảnh JPG, PNG, WebP tối đa 5 MB. Có thể chọn nhiều ảnh cùng lúc.' : 'Mỗi ảnh tối đa 10 MB, video tối đa 30 MB. Có thể chọn nhiều tệp cùng lúc.'}</p>
    </div>

    {showIdentity && <div className="grid gap-5 sm:grid-cols-2">
      <div>
        <h3 className="mb-3 font-semibold text-slate-800">Mặt trước CCCD</h3>
        {frontFile
          ? <FilePreview file={frontFile} label="Mặt trước CCCD" onRemove={() => setFrontFile(null)} large />
          : <AddFileTile label="Thêm ảnh mặt trước CCCD" accept={imagesOnly ? 'image/jpeg,image/png,image/webp' : 'image/*'} onChange={files => setFrontFile(files[0] || null)} large />}
      </div>
      <div>
        <h3 className="mb-3 font-semibold text-slate-800">Mặt sau CCCD</h3>
        {backFile
          ? <FilePreview file={backFile} label="Mặt sau CCCD" onRemove={() => setBackFile(null)} large />
          : <AddFileTile label="Thêm ảnh mặt sau CCCD" accept={imagesOnly ? 'image/jpeg,image/png,image/webp' : 'image/*'} onChange={files => setBackFile(files[0] || null)} large />}
      </div>
    </div>}
  </div>;
}

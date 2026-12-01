import ProductMedia from './ProductMedia';
import { conditionLevels, garmentTypes } from '../data/productOptions';

export default function ApiProductInformation({ product }) {
  return <section className="space-y-4 rounded-2xl border bg-white p-5">
    <h2 className="text-lg font-bold">Thông tin bổ sung</h2>
    <dl className="grid grid-cols-2 gap-4 text-sm">{[
      ['Loại trang phục', garmentTypes.find(item => item.id === product.garmentType)?.label],
      ['Thương hiệu', product.brand], ['Xuất xứ', product.origin], ['Chất liệu', product.material],
      ['Màu sắc', product.colors?.join(', ')], ['Tình trạng tổng thể', conditionLevels.find(item => item.id === product.condition)?.label],
    ].map(([label, value]) => <div key={label}><dt className="text-slate-500">{label}</dt><dd className="mt-1 font-semibold">{value || 'Chưa có thông tin'}</dd></div>)}</dl>
    {!!product.measurements?.length && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="p-2">Thông số</th><th className="p-2">Đơn vị</th><th className="p-2">Số đo</th></tr></thead><tbody>{product.measurements.map((row, i) => <tr key={i} className="border-t"><td className="p-2">{row.name}</td><td className="p-2">{row.unit}</td><td className="p-2">{new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(row.value)}</td></tr>)}</tbody></table></div>}
    {product.sizeGuide && <div><h3 className="mb-2 font-semibold">Bảng size / hướng dẫn đo</h3><ProductMedia src={product.sizeGuide.url} alt="Bảng size" className="max-h-96 w-full object-contain" /></div>}
    {typeof product.hasDefects === 'boolean' && <p className="text-sm">{product.hasDefects ? 'Người bán ghi nhận các khuyết điểm sau:' : 'Người bán xác nhận không ghi nhận khuyết điểm.'}</p>}
    {product.defects?.map((row, i) => <div key={i} className="space-y-2 rounded-xl bg-amber-50 p-4"><h3 className="font-semibold">{row.type} · {row.location} · {row.severity}</h3>{row.note && <p className="text-sm">{row.note}</p>}<div className="grid grid-cols-3 gap-2">{row.uploadedMedia.map(file => <ProductMedia key={file.id} src={file.url} alt={`${row.type} tại ${row.location}`} className="aspect-square w-full object-contain" />)}</div></div>)}
  </section>;
}

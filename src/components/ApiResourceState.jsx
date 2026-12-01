export default function ApiResourceState({ resource, missing = 'Không tìm thấy dữ liệu.' }) {
  if (resource.loading) return <p role="status" className="rounded-xl bg-slate-50 p-5 text-slate-600">Đang tải dữ liệu...</p>;
  if (!resource.error) return null;
  return <div role="alert" className="space-y-3 rounded-xl bg-red-50 p-5 text-red-800">
    <p>{resource.notFound ? missing : resource.error}</p>
    <button type="button" onClick={resource.reload} className="font-semibold underline">Thử lại</button>
  </div>;
}

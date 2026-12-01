import { useEffect, useRef, useState } from 'react';
import { imageAccept, uploadImage, validateUploadImage } from '../api/uploadApi';
import { tokenStorage } from '../api/tokenStorage';
import { getApiError } from '../api/axiosClient';
import { Link, Navigate } from 'react-router-dom';
import useStore from '../store/useStore';
import UserAvatar from '../components/UserAvatar';
import LocalDataHistory from '../components/LocalDataHistory';

const roleLabels = {
  CasualUser: 'Người mua',
  CasualSeller: 'Người bán cá nhân',
  Shopper: 'Chủ shop',
  Admin: 'Quản trị viên',
};

const getProfileFields = (user) => ({
  fullname: user?.fullname || '',
  email: user?.email || '',
  avatar: user?.avatar || '',
});

const UserProfile = () => {
  const { currentUser, updateProfile } = useStore();
  const [form, setForm] = useState(() => getProfileFields(currentUser));
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [avatarFile, setAvatarFile] = useState(null);
  const [preview, setPreview] = useState('');
  const fileInput = useRef(null);
  const pending = useRef(false);
  useEffect(() => {
    if (!avatarFile) { setPreview(''); return; }
    const url = URL.createObjectURL(avatarFile); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  if (!currentUser) return <Navigate to="/login" replace />;

  const savedFields = getProfileFields(currentUser);
  const hasChanges = !!avatarFile || Object.keys(savedFields).some(key => form[key].trim() !== savedFields[key]);

  const updateField = (field, value) => {
    setForm(previous => ({ ...previous, [field]: value }));
    setFeedback(null);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    const epoch = tokenStorage.epoch();
    try {
    let avatar = form.avatar;
    if (avatarFile) {
      const uploaded = await uploadImage(avatarFile, 'avatars', { sessionEpoch: epoch });
      if (tokenStorage.epoch() !== epoch) return;
      avatar = uploaded.url;
      setForm(previous => ({ ...previous, avatar })); setAvatarFile(null);
      if (fileInput.current) fileInput.current.value = '';
    }
    const result = await updateProfile({ ...form, avatar });
    if (tokenStorage.epoch() !== epoch) return;
    if (result.success) {
      setForm(getProfileFields(result.user));
      setFeedback({ type: 'success', text: 'Đã cập nhật hồ sơ.' });
    } else {
      setFeedback({ type: 'error', text: result.error });
    }
    } catch (error) { if (tokenStorage.epoch() === epoch) setFeedback({ type: 'error', text: getApiError(error) }); }
    finally { pending.current = false; setBusy(false); }
  };

  const handleReset = () => {
    setForm(savedFields);
    setAvatarFile(null);
    if (fileInput.current) fileInput.current.value = '';
    setFeedback(null);
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8 animate-in fade-in duration-500">
      <div>
        <Link to="/dashboard" className="text-sm font-semibold text-doosii-primary hover:underline">← Về bảng điều khiển</Link>
        <h1 className="mt-3 text-3xl font-bold text-slate-900">Hồ sơ cá nhân</h1>
        <p className="mt-2 text-slate-500">Xem và cập nhật thông tin tài khoản của bạn.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <aside className="glass-card border border-white/70 p-6 shadow-lg">
          <div className="flex flex-col items-center text-center">
            <UserAvatar
              key={preview || form.avatar}
              src={preview || form.avatar}
              name={currentUser.fullname}
              className="h-24 w-24 rounded-full border-4 border-white text-3xl shadow-md"
            />
            <h2 className="mt-4 text-xl font-bold text-slate-900">{currentUser.fullname}</h2>
            <p className="mt-1 break-all text-sm text-slate-500">{currentUser.email}</p>
            <span className="mt-3 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              {roleLabels[currentUser.role] || currentUser.role}
            </span>
          </div>

          <dl className="mt-6 space-y-4 border-t border-slate-200 pt-5 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Mã tài khoản</dt>
              <dd className="font-semibold text-slate-800">#{currentUser.id}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Trạng thái</dt>
              <dd className="font-semibold text-slate-800">{currentUser.status === 'active' ? 'Đang hoạt động' : currentUser.status}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">Quyền bán hàng</dt>
              <dd className="font-semibold text-slate-800">{currentUser.role === 'CasualUser' ? <Link to="/pass-verification" className="text-indigo-600">Xem xác minh PASS</Link> : 'Theo quyền tài khoản'}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-500">CCCD</dt>
              <dd className="font-semibold text-slate-800">Chỉ xem trong hồ sơ xác minh riêng tư</dd>
            </div>
          </dl>
        </aside>

        <section className="glass-card border border-white/70 p-6 shadow-lg sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">Thông tin liên hệ</h2>
          <p className="mt-1 text-sm text-slate-500">Những thay đổi sẽ hiển thị ngay trên tài khoản của bạn.</p>

          {feedback && (
            <div
              role="alert"
              className={`mt-5 rounded-xl px-4 py-3 text-sm font-medium ${feedback.type === 'success'
                ? 'bg-green-50 text-green-700'
                : 'bg-red-50 text-red-700'}`}
            >
              {feedback.text}
            </div>
          )}

          <form onSubmit={handleSave} className="mt-6 space-y-5">
            <fieldset disabled={busy} className="space-y-5">
            <div>
              <label htmlFor="profile-name" className="mb-1 block text-sm font-semibold text-slate-700">Họ và tên</label>
              <input
                id="profile-name"
                type="text"
                required
                maxLength={100}
                autoComplete="name"
                value={form.fullname}
                onChange={event => updateField('fullname', event.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 focus:border-doosii-primary focus:outline-none focus:ring-2 focus:ring-doosii-primary/20"
              />
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-email" className="mb-1 block text-sm font-semibold text-slate-700">Email</label>
                <input
                  id="profile-email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={form.email}
                  readOnly
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 focus:border-doosii-primary focus:outline-none focus:ring-2 focus:ring-doosii-primary/20"
                />
              </div>

            </div>

            <div>
              <label htmlFor="profile-avatar" className="mb-1 block text-sm font-semibold text-slate-700">Ảnh đại diện</label>
              <input
                id="profile-avatar"
                type="file"
                ref={fileInput}
                accept={imageAccept}
                onChange={event => {
                  const file = event.target.files?.[0]; if (!file) return;
                  try { validateUploadImage(file); setAvatarFile(file); setFeedback(null); }
                  catch (error) { event.target.value = ''; setFeedback({ type: 'error', text: error.message }); }
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 focus:border-doosii-primary focus:outline-none focus:ring-2 focus:ring-doosii-primary/20"
              />
              <p className="mt-1 text-xs text-slate-500">Chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB. Ảnh được tải lên khi lưu thay đổi.</p>
              {(avatarFile || form.avatar) && <button type="button" className="mt-2 rounded-lg border px-3 py-2 text-sm" onClick={() => { setAvatarFile(null); updateField('avatar', ''); if (fileInput.current) fileInput.current.value = ''; }}>Xóa ảnh đại diện</button>}
            </div>

            <div className="flex flex-wrap gap-3 border-t border-slate-200 pt-5">
              <button
                type="submit"
                disabled={!hasChanges || busy}
                className="rounded-xl bg-doosii-primary px-6 py-3 font-bold text-white shadow-md transition hover:bg-doosii-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
              <button
                type="button"
                onClick={handleReset}
                disabled={!hasChanges || busy}
                className="rounded-xl border border-slate-200 bg-white px-6 py-3 font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Hủy chỉnh sửa
              </button>
            </div>
            </fieldset>
          </form>

          <p className="mt-6 text-xs text-slate-500">Họ tên và ảnh đại diện được lưu vào tài khoản. Email hiện chỉ xem.</p>
        </section>
      </div>
      <LocalDataHistory />
    </div>
  );
};

export default UserProfile;

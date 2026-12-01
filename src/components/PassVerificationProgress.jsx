import { Check, Clock3, FileText, LockKeyhole, ShieldCheck, TriangleAlert } from 'lucide-react';

const steps = {
  NOT_SUBMITTED: [['current', 'Chuẩn bị hồ sơ'], ['waiting', 'Chưa bắt đầu'], ['waiting', 'Chưa mở']],
  PENDING: [['done', 'Đã gửi'], ['current', 'Đang chờ kết quả'], ['waiting', 'Chưa mở']],
  REJECTED: [['done', 'Đã gửi'], ['attention', 'Cần bổ sung'], ['waiting', 'Chưa mở']],
  APPROVED: [['done', 'Hoàn tất'], ['done', 'Đã duyệt'], ['done', 'Được đăng PASS']],
};
const labels = ['Gửi hồ sơ', 'Admin xét duyệt', 'Mở quyền PASS'];
const icons = [FileText, Clock3, LockKeyhole];
export default function PassVerificationProgress({ status }) {
  if (!Object.hasOwn(steps, status)) return null;
  return <ol className="verification-progress" aria-label="Tiến trình xác thực">
    {steps[status].map(([state, description], index) => {
      const Icon = state === 'done' ? index === 2 ? ShieldCheck : Check : state === 'attention' ? TriangleAlert : icons[index];
      return <li key={labels[index]} data-step-state={state} aria-current={state === 'current' ? 'step' : undefined}>
        <span className="verification-step-icon"><Icon size={18} aria-hidden="true" /></span>
        <span><strong>{labels[index]}</strong><small>{description}</small></span>
      </li>;
    })}
  </ol>;
}

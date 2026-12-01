import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ChevronLeft, ChevronRight, Inbox, LoaderCircle, RefreshCw } from 'lucide-react';
import './admin-ui.css';

export function AdminPageHeader({ title, description, eyebrow = 'Quản trị DooSii', actions, back, level = 1 }) {
  const Heading = level === 2 ? 'h2' : 'h1';
  return <header className="admin-page-header">
    <div className="admin-page-heading">
      {back && <Link className="admin-back" to={back.to}><ArrowLeft size={15} aria-hidden="true" />{back.label}</Link>}
      <p className="admin-eyebrow">{eyebrow}</p><Heading>{title}</Heading>
      {description && <p className="admin-description">{description}</p>}
    </div>
    {actions && <div className="admin-actions">{actions}</div>}
  </header>;
}

export function AdminButton({ children, variant = 'secondary', type = 'button', busy = false, disabled, className = '', ...props }) {
  return <button {...props} type={type} className={`admin-button admin-button--${variant} ${className}`} disabled={disabled || busy} aria-busy={busy || undefined}>{busy && <LoaderCircle size={15} className="admin-spinner" aria-hidden="true" />}{children}</button>;
}

export function AdminLink({ children, variant = 'secondary', className = '', ...props }) {
  return <Link {...props} className={`admin-button admin-button--${variant} ${className}`}>{children}</Link>;
}

export function AdminToolbar({ children, actions, label = 'Bộ lọc danh sách' }) {
  return <div role="group" aria-label={label} className="admin-toolbar"><div className="admin-filters">{children}</div>{actions && <div className="admin-actions">{actions}</div>}</div>;
}

export function AdminPanel({ children, title, actions, className = '', as: Element = 'section', ...props }) {
  return <Element {...props} className={`admin-panel ${className}`}>{(title || actions) && <div className="admin-panel-heading">{title && <h2>{title}</h2>}{actions && <div className="admin-actions">{actions}</div>}</div>}{children}</Element>;
}

export function AdminDataList({ items }) {
  return <dl className="admin-data-list">{items.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value == null || value === '' ? '—' : value}</dd></div>)}</dl>;
}

export function AdminNotice({ children, tone = 'info', role = 'note' }) {
  return <div className={`admin-notice admin-notice--${tone}`} role={role}>{children}</div>;
}

export function AdminStatusBadge({ children, tone = 'neutral' }) {
  return <span className={`admin-status admin-status--${tone}`}><span aria-hidden="true" />{children}</span>;
}

export function AdminResourceState({ resource, empty = false, emptyTitle = 'Chưa có dữ liệu.', emptyDescription, missing = 'Không tìm thấy dữ liệu.' }) {
  if (!resource.loading && !resource.error && !empty) return null;
  const mode = resource.loading ? 'loading' : resource.error ? 'error' : 'empty';
  const Icon = mode === 'loading' ? LoaderCircle : mode === 'error' ? AlertCircle : Inbox;
  return <div className={`admin-resource admin-resource--${mode}`} role={mode === 'error' ? 'alert' : 'status'}>
    <Icon size={23} className={mode === 'loading' ? 'admin-spinner' : undefined} aria-hidden="true" />
    <div><p>{mode === 'loading' ? 'Đang tải dữ liệu…' : mode === 'error' ? resource.notFound ? missing : resource.error : emptyTitle}</p>{mode === 'empty' && emptyDescription && <p className="admin-muted">{emptyDescription}</p>}</div>
    {mode === 'error' && resource.reload && <AdminButton onClick={resource.reload}><RefreshCw size={15} aria-hidden="true" />Thử lại</AdminButton>}
  </div>;
}

export function AdminTable({ children, caption, minWidth = 680 }) {
  return <div className="admin-table-scroll" role="region" aria-label={caption} tabIndex={0}><table className="admin-table" style={{ minWidth }}><caption className="sr-only">{caption}</caption>{children}</table></div>;
}

export function AdminPagination({ page, totalPages, hasNext = page < totalPages, loading = false, onPageChange }) {
  return <nav className="admin-pagination" aria-label="Phân trang">
    <AdminButton disabled={loading || page <= 1} onClick={() => onPageChange(page - 1)}><ChevronLeft size={15} aria-hidden="true" />Trang trước</AdminButton>
    <p aria-live="polite">Trang <strong>{page}</strong>{totalPages != null && <> / {totalPages}</>}</p>
    <AdminButton disabled={loading || !hasNext} onClick={() => onPageChange(page + 1)}>Trang sau<ChevronRight size={15} aria-hidden="true" /></AdminButton>
    {page > 1 && <AdminButton disabled={loading} onClick={() => onPageChange(1)}>Trang đầu</AdminButton>}
  </nav>;
}

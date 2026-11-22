import { useAuth } from '@/app/providers/auth-context'
import { PageHeader } from '@/components/ui/PageHeader'

export function SettingsPage() {
  const { user } = useAuth()
  const initial = (user?.displayName || user?.email || '?').slice(0, 1).toUpperCase()

  return (
    <div className="space-y-4">
      <PageHeader title="Cài đặt" description="Thông tin tài khoản đang đăng nhập. Chưa hỗ trợ chỉnh sửa hồ sơ." />
      <section className="ui-surface max-w-2xl p-6">
        <div className="mb-6 flex items-center gap-4">
          <span className="flex size-14 items-center justify-center rounded-full bg-indigo-50 text-lg font-semibold text-indigo-700 ring-1 ring-indigo-100">
            {initial}
          </span>
          <div>
            <h2 className="text-sm font-semibold text-ink">Thông tin tài khoản</h2>
            <p className="text-sm text-muted">{user?.role === 'ADMIN' ? 'Quản trị' : 'Thành viên'}</p>
          </div>
        </div>
        <dl className="divide-y divide-line">
          <Field label="Họ và tên" value={user?.displayName ?? '—'} />
          <Field label="Email" value={user?.email ?? '—'} />
          <Field label="Vai trò" value={user?.role === 'ADMIN' ? 'Admin' : 'Thành viên'} />
          <Field label="ID người dùng" value={user?.id ?? '—'} />
        </dl>
        <p className="mt-5 text-sm text-muted">
          Đổi mật khẩu và cài đặt kênh sẽ được thêm khi hệ thống hỗ trợ. Không lưu mật khẩu trên trình duyệt.
        </p>
      </section>
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[160px_1fr] sm:items-center">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="break-all text-sm font-medium text-ink">{value}</dd>
    </div>
  )
}

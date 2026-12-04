import { cn } from '@/lib/cn'
import {
  BarChart3,
  CalendarDays,
  Clapperboard,
  FileText,
  LayoutDashboard,
  Lightbulb,
  Package,
  Settings,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

const ITEMS = [
  { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
  { to: '/ideas', label: 'Chủ đề', icon: Lightbulb },
  { to: '/scripts', label: 'Kịch bản', icon: FileText },
  { to: '/video', label: 'Video', icon: Clapperboard },
  { to: '/calendar', label: 'Lịch đăng', icon: CalendarDays },
  { to: '/products', label: 'Sản phẩm', icon: Package },
  { to: '/analytics', label: 'Phân tích', icon: BarChart3 },
  { to: '/settings', label: 'Cài đặt', icon: Settings },
] as const

export function AppSidebar({
  mobileOpen,
  onNavigate,
}: {
  mobileOpen?: boolean
  onNavigate?: () => void
}) {
  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-40 flex w-[240px] flex-col border-r border-chrome-border bg-chrome-sidebar transition-transform lg:static lg:translate-x-0',
        mobileOpen ? 'translate-x-0 shadow-lg' : '-translate-x-full lg:translate-x-0',
      )}
    >
      <div className="flex items-center gap-3 border-b border-chrome-border px-4 py-5">
        <img src="/logo.png" alt="Fishing Lab" className="h-9 w-9 rounded-full object-cover ring-1 ring-chrome-border" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">Fishing Content Studio</p>
          <p className="text-xs text-muted">Multi-platform production</p>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-0.5 p-3">
        {ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={'end' in item ? item.end : false}
              onClick={onNavigate}
              className={({ isActive }) =>
                cn(
                  'flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-chrome-nav-active-text/30 focus-visible:ring-offset-2 focus-visible:ring-offset-chrome-sidebar',
                  isActive
                    ? 'bg-chrome-nav-active text-chrome-nav-active-text'
                    : 'text-muted hover:bg-chrome-nav-hover hover:text-ink',
                )
              }
            >
              <Icon className={cn('h-[18px] w-[18px] shrink-0')} />
              {item.label}
            </NavLink>
          )
        })}
      </nav>
    </aside>
  )
}
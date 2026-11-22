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
        'fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col bg-white shadow-[0_8px_24px_rgb(15_23_42/0.08)] transition-transform lg:static lg:h-auto lg:min-h-full lg:translate-x-0 lg:rounded-l-[24px] lg:shadow-none',
        mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      )}
    >
      <div className="flex items-center gap-3 px-5 py-6">
        <img src="/logo.png" alt="Fishing Lab" className="h-10 w-10 rounded-full object-cover" />
        <div className="min-w-0">
          <p className="text-[13px] leading-5 font-semibold text-ink">Fishing</p>
          <p className="text-[13px] leading-5 font-semibold text-ink">Content Studio</p>
        </div>
      </div>
      <nav className="flex flex-1 flex-col gap-1 px-3 pb-6">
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
                  'flex items-center gap-3 rounded-full px-3 py-2.5 text-[13px] font-medium transition-colors',
                  isActive ? 'bg-navy text-white' : 'text-muted hover:bg-canvas hover:text-ink',
                )
              }
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </NavLink>
          )
        })}
      </nav>
    </aside>
  )
}

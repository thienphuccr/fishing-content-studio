import { useAuth } from '@/app/providers/auth-context'
import { ArrowLeft, LogOut, Menu, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAppHeaderBack } from './app-header-back'

export function AppHeader({ onMenu }: { onMenu: () => void }) {
  const { user, logout } = useAuth()
  const headerBack = useAppHeaderBack()
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const initial = (user?.displayName || user?.email || '?').slice(0, 1).toUpperCase()

  useEffect(() => {
    if (!open) return
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center justify-between gap-3 border-b border-shell-header-border bg-shell-header px-4 text-shell-header-text lg:px-6">
      <div className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
        <button
          type="button"
          className="shrink-0 rounded-[12px] p-2 text-shell-header-text/80 hover:bg-white/60 lg:hidden"
          onClick={onMenu}
          aria-label="Mở menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        {headerBack ? (
          <Link
            to={headerBack.to}
            relative="path"
            title={headerBack.ariaLabel ?? headerBack.label ?? 'Quay lại'}
            aria-label={headerBack.ariaLabel ?? headerBack.label ?? 'Quay lại'}
            className="relative z-10 inline-flex min-w-0 items-center gap-1.5 rounded-[12px] px-1.5 py-1 text-shell-header-text transition-colors hover:bg-white/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40 focus-visible:ring-offset-2 focus-visible:ring-offset-shell-header"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate text-sm font-medium">{headerBack.label ?? 'Quay lại'}</span>
          </Link>
        ) : null}
      </div>
      <div className="relative shrink-0" ref={menuRef}>
        <button
          type="button"
          className="flex items-center gap-2 rounded-[12px] px-1.5 py-1 hover:bg-white/60"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700 ring-1 ring-indigo-100">
            {initial}
          </span>
          <div className="hidden min-w-0 text-left sm:block">
            <p className="truncate text-sm font-semibold text-shell-header-text">{user?.displayName}</p>
            <p className="truncate text-xs text-muted">{user?.role === 'ADMIN' ? 'Quản trị' : 'Thành viên'}</p>
          </div>
        </button>
        {open ? (
          <div
            role="menu"
            className="absolute right-0 z-20 mt-2 w-52 rounded-[12px] bg-white py-1 shadow-[0_8px_24px_rgb(15_23_42/0.08)]"
          >
            <Link
              to="/settings"
              role="menuitem"
              className="flex items-center gap-2 px-3 py-2 text-sm text-ink hover:bg-canvas"
              onClick={() => setOpen(false)}
            >
              <Settings className="h-4 w-4 text-muted" />
              Cài đặt
            </Link>
            <button
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-2 text-sm text-muted hover:bg-canvas"
              onClick={() => {
                setOpen(false)
                logout()
              }}
            >
              <LogOut className="h-4 w-4" />
              Đăng xuất
            </button>
          </div>
        ) : null}
      </div>
    </header>
  )
}

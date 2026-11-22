import { useAuth } from '@/app/providers/auth-context'
import { LogOut, Menu, Settings } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

export function AppHeader({ onMenu }: { onMenu: () => void }) {
  const { user, logout } = useAuth()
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
    <header className="relative z-20 flex h-16 shrink-0 items-center justify-between gap-3 px-4 lg:px-6">
      <button
        type="button"
        className="rounded-[12px] p-2 text-muted hover:bg-canvas lg:hidden"
        onClick={onMenu}
        aria-label="Mở menu"
      >
        <Menu className="h-5 w-5" />
      </button>
      <div className="hidden min-w-0 lg:block" />
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          className="flex items-center gap-2 rounded-[12px] px-1.5 py-1 hover:bg-canvas"
          aria-expanded={open}
          aria-haspopup="menu"
          onClick={() => setOpen((value) => !value)}
        >
          <span className="flex size-9 items-center justify-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700 ring-1 ring-indigo-100">
            {initial}
          </span>
          <div className="hidden min-w-0 text-left sm:block">
            <p className="truncate text-sm font-semibold text-ink">{user?.displayName}</p>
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

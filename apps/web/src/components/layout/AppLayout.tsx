import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { AppHeaderBackProvider } from './app-header-back'
import { AppHeader } from './AppHeader'
import { AppSidebar } from './AppSidebar'

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <AppHeaderBackProvider>
    <div className="flex min-h-full w-full bg-shell-main">
      {mobileOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-ink/40 lg:hidden"
          aria-label="Đóng menu"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}
      <AppSidebar mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} />
      <div className="flex min-h-svh min-w-0 flex-1 flex-col bg-shell-main">
        <AppHeader onMenu={() => setMobileOpen(true)} />
        <main className="min-w-0 flex-1 overflow-auto bg-shell-main px-4 py-5 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
    </AppHeaderBackProvider>
  )
}
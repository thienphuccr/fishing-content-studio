import { useState } from 'react'
import { Outlet } from 'react-router-dom'
import { AppHeader } from './AppHeader'
import { AppSidebar } from './AppSidebar'

export function AppLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <div className="flex min-h-full w-full bg-canvas p-2 sm:p-3 lg:p-4">
      {mobileOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-navy/30 lg:hidden"
          aria-label="Đóng menu"
          onClick={() => setMobileOpen(false)}
        />
      ) : null}
      <div className="flex min-h-[calc(100svh-1rem)] min-w-0 flex-1 rounded-[24px] bg-surface shadow-[0_1px_2px_rgb(15_23_42/0.05)] sm:min-h-[calc(100svh-1.5rem)] lg:min-h-[calc(100svh-2rem)]">
        <AppSidebar mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} />
        <div className="flex min-h-full min-w-0 flex-1 flex-col">
          <AppHeader onMenu={() => setMobileOpen(true)} />
          <main className="min-w-0 flex-1 overflow-auto px-4 py-5 sm:px-6 lg:px-8 lg:py-6">
            <Outlet />
          </main>
        </div>
      </div>
    </div>
  )
}

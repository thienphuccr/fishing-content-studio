import { AuthProvider } from '@/app/providers/AuthProvider'
import { useAuth } from '@/app/providers/auth-context'
import { QueryProvider } from '@/app/providers/QueryProvider'
import { AppLayout } from '@/components/layout/AppLayout'
import { LoadingState } from '@/components/ui/LoadingState'
import { ToastProvider } from '@/components/ui/Toast'
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { CalendarPage } from '@/features/calendar/CalendarPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { IdeasPage } from '@/features/ideas/IdeasPage'
import { ProductsPage } from '@/features/products/ProductsPage'
import { DraftRecoveryPage } from '@/features/scripts/DraftRecoveryPage'
import { ScriptDetailPage } from '@/features/scripts/ScriptDetailPage'
import { ScriptsPage } from '@/features/scripts/ScriptsPage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { VideoDetailPage } from '@/features/video/VideoDetailPage'
import { VideoPage } from '@/features/video/VideoPage'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'

function RequireAuth() {
  const { user, ready } = useAuth()
  if (!ready) {
    return (
      <div className="flex min-h-full w-full items-center justify-center p-8">
        <LoadingState />
      </div>
    )
  }
  if (!user) return <Navigate to="/login" replace />
  return <Outlet />
}

export default function App() {
  return (
    <QueryProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route element={<RequireAuth />}>
                <Route element={<AppLayout />}>
                  <Route path="/" element={<DashboardPage />} />
                  <Route path="/ideas" element={<IdeasPage />} />
                  <Route path="/topics" element={<Navigate to="/ideas" replace />} />
                  <Route path="/scripts" element={<ScriptsPage />} />
                  <Route path="/scripts/draft-recoveries/:id" element={<DraftRecoveryPage />} />
                  <Route path="/scripts/:id" element={<ScriptDetailPage />} />
                  <Route path="/video" element={<VideoPage />} />
                  <Route path="/video/:id" element={<VideoDetailPage />} />
                  <Route path="/calendar" element={<CalendarPage />} />
                  <Route path="/products" element={<ProductsPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Route>
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryProvider>
  )
}

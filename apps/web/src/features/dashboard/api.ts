import { apiClient } from '@/lib/api'
import type { DashboardSummary } from '@/types/api'

export async function getDashboard() {
  const { data } = await apiClient.get<DashboardSummary>('/dashboard')
  return data
}

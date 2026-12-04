export type EnvironmentApplyStatus = 'applied' | 'pending' | 'processing' | 'needs_review' | 'error'

const STATUS_LABEL: Record<EnvironmentApplyStatus, string> = {
  applied: 'Đã áp dụng',
  pending: 'Chưa áp dụng',
  processing: 'Đang xử lý',
  needs_review: 'Cần kiểm tra',
  error: 'Lỗi',
}

const STATUS_TONE: Record<EnvironmentApplyStatus, string> = {
  applied: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  pending: 'bg-slate-50 text-slate-700 border-line',
  processing: 'bg-slate-50 text-slate-700 border-line',
  needs_review: 'bg-amber-50 text-amber-900 border-amber-200',
  error: 'bg-red-50 text-red-800 border-red-200',
}

export function environmentApplyStatusLabel(status: EnvironmentApplyStatus): string {
  return STATUS_LABEL[status] ?? status
}

export function environmentApplyStatusClass(status: EnvironmentApplyStatus): string {
  return STATUS_TONE[status] ?? STATUS_TONE.pending
}

const KIND_LABEL: Record<string, string> = {
  primary: 'Chính',
  technical_insert: 'Chi tiết kỹ thuật',
  no_human: 'Không người',
}

export function sceneEnvironmentKindLabel(kind: string): string {
  return KIND_LABEL[kind] ?? kind
}

export function shouldShowAutoRetry(status: EnvironmentApplyStatus, mode: 'AUTO' | 'MANUAL'): boolean {
  return mode === 'AUTO' && (status === 'error' || status === 'pending' || status === 'needs_review')
}
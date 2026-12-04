import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { getProductionPack } from './api'
import { apiClient } from '@/lib/api'
import { queryKeys } from '@/lib/query-keys'
import { deriveProductionQaUiState, type ProductionPreflightReport, type ProductionQaUiState } from '@fcs/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Copy, Lock, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { copyTextToClipboard } from './chatgpt-script-copy'

type Props = { scriptId: string }

const stateLabels: Record<ProductionQaUiState, string> = {
  unchecked: 'Chưa kiểm tra',
  needs_fix: 'Cần sửa lỗi',
  ready_to_lock: 'Sẵn sàng khóa',
  locked: 'Đã khóa',
  drift: 'Có thay đổi — cần khóa lại',
}

const stateBadgeClass: Record<ProductionQaUiState, string> = {
  unchecked: 'border-slate-200 bg-slate-50 text-slate-700',
  needs_fix: 'border-red-200 bg-red-50 text-red-800',
  ready_to_lock: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  locked: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  drift: 'border-amber-200 bg-amber-50 text-amber-950',
}

const severityClass: Record<string, string> = {
  BLOCKER: 'text-red-800',
  WARNING: 'text-amber-900',
}

export function ProductionQACard({ scriptId }: Props) {
  const client = useQueryClient()
  const [advanced, setAdvanced] = useState(false)

  const query = useQuery({
    queryKey: ['production-preflight', scriptId],
    queryFn: async () => {
      const { data } = await apiClient.get<ProductionPreflightReport>(`/scripts/${scriptId}/production-preflight`)
      return data
    },
    staleTime: 45_000,
  })

  const lock = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<{ lock: { version: number; lockedAt: string } }>(
        `/scripts/${scriptId}/production-lock`,
      )
      return data
    },
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['production-preflight', scriptId] })
      void client.invalidateQueries({ queryKey: queryKeys.script(scriptId) })
    },
  })

  const report = query.data
  const uiState = deriveProductionQaUiState(report, query.isLoading)
  const lockMeta = report?.productionLock
  const hasIssues =
    uiState === 'needs_fix' || uiState === 'drift' || (report?.blockerCount ?? 0) > 0

  const copyPack = async () => {
    const pack = await getProductionPack(scriptId)
    await copyTextToClipboard(pack.packText)
  }

  const onLockManual = () => {
    if (report && report.warningCount > 0 && report.blockerCount === 0) {
      const ok = window.confirm(`${report.warningCount} WARNING — vẫn khóa bản sản xuất?`)
      if (!ok) return
    }
    lock.mutate()
  }

  return (
    <Card>
      <CardBody className="space-y-2 p-3 text-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink">QA sản xuất (tự động)</p>
          <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${stateBadgeClass[uiState]}`}>
            {stateLabels[uiState]}
            {lockMeta ? ` · v${lockMeta.version}` : ''}
          </span>
        </div>

        <p className="text-[11px] text-muted">
          {uiState === 'locked'
            ? 'Đã khóa — Copy ChatGPT dùng Production Pack server.'
            : uiState === 'drift'
              ? 'Nội dung đổi sau khóa — khóa lại khi sửa xong (tự thử khi duyệt APPROVED).'
              : uiState === 'needs_fix'
                ? `${report?.blockerCount ?? 0} BLOCKER — sửa kịch bản trước khi duyệt.`
                : 'Preflight chạy nền khi kịch bản đổi.'}
        </p>

        {hasIssues && report?.findings.length ? (
          <ul className="max-h-28 overflow-y-auto text-[11px] text-muted">
            {report.findings
              .filter((f) => f.severity === 'BLOCKER' || f.severity === 'WARNING')
              .slice(0, 6)
              .map((f, i) => (
                <li key={`${f.code}-${i}`} className={severityClass[f.severity] ?? ''}>
                  [{f.severity}]{f.sceneOrder ? ` C${f.sceneOrder}:` : ''} {f.message}
                </li>
              ))}
          </ul>
        ) : null}

        <details
          open={advanced}
          onToggle={(e) => setAdvanced((e.target as HTMLDetailsElement).open)}
          className="text-xs"
        >
          <summary className="cursor-pointer list-none text-muted [&::-webkit-details-marker]:hidden">
            <span className="inline-flex items-center gap-1">
              Nâng cao / retry
              <ChevronDown className={`h-3.5 w-3.5 ${advanced ? 'rotate-180' : ''}`} />
            </span>
          </summary>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button type="button" size="sm" variant="ghost" disabled={query.isFetching} onClick={() => void query.refetch()}>
              <ShieldCheck className="mr-1 h-3.5 w-3.5" />
              Preflight lại
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={lock.isPending} onClick={onLockManual}>
              <Lock className="mr-1 h-3.5 w-3.5" />
              Khóa thủ công
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={uiState !== 'locked'}
              onClick={() => void copyPack()}
            >
              <Copy className="mr-1 h-3.5 w-3.5" />
              Copy pack
            </Button>
          </div>
        </details>
      </CardBody>
    </Card>
  )
}
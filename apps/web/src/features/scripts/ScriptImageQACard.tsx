import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { useToast } from '@/components/ui/Toast'
import { buildImageQaFixPrompt, type ImageQaFinding } from '@fcs/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Copy, ScanEye } from 'lucide-react'
import { useState } from 'react'
import { getImageQaSummary, runImageQaBatch } from './api'
import { copyTextToClipboard } from './chatgpt-script-copy'
import {
  isAutoImageQaAllowedForScript,
  readAutoImageQaPrefs,
  saveAutoImageQaPrefs,
} from './production-qa-prefs'

type Props = { scriptId: string; scriptTitle: string; scriptStatus: string }

const statusClass: Record<string, string> = {
  PASS: 'text-emerald-800',
  REVIEW: 'text-amber-900',
  FAIL: 'text-red-800',
  STALE: 'text-muted',
  ERROR: 'text-red-700',
  UNCHECKED: 'text-muted',
}

export function ScriptImageQACard({ scriptId, scriptTitle, scriptStatus }: Props) {
  const toast = useToast()
  const client = useQueryClient()
  const [advanced, setAdvanced] = useState(false)
  const [prefs, setPrefs] = useState(() => readAutoImageQaPrefs())

  const query = useQuery({
    queryKey: ['image-qa', scriptId],
    queryFn: () => getImageQaSummary(scriptId),
    staleTime: 60_000,
  })

  const invalidate = () => void client.invalidateQueries({ queryKey: ['image-qa', scriptId] })

  const batch = useMutation({
    mutationFn: (opts?: { force?: boolean; onlyMissing?: boolean }) =>
      runImageQaBatch(scriptId, opts?.force, opts?.onlyMissing),
    onSuccess: (payload) => {
      invalidate()
      const p = payload as { completed?: number; failed?: number; total?: number }
      toast.success(`QA xong ${p.completed ?? '?'}/${p.total ?? '?'}`)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Batch QA lỗi.'),
  })

  const data = query.data
  const needsAttention =
    (data?.summary?.fail ?? 0) > 0 ||
    (data?.summary?.review ?? 0) > 0 ||
    (data?.summary?.error ?? 0) > 0 ||
    !data?.ready

  const enableAuto = () => {
    const ok = window.confirm(
      'Bật QA ảnh tự động (Gemini Vision) sau mỗi upload? Có thể phát sinh quota/chi phí API.',
    )
    if (!ok) return
    const next = { consented: true, enabled: true }
    saveAutoImageQaPrefs(next)
    setPrefs(next)
    toast.success('Đã bật QA ảnh tự động cho video mới.')
  }

  const autoAllowed = isAutoImageQaAllowedForScript({ status: scriptStatus, title: scriptTitle })
  const autoOn = prefs.consented && prefs.enabled && autoAllowed

  const copyFix = async (
    findings: ImageQaFinding[],
    selectedIndices: number[],
    sceneNumber?: number,
    coverTitle?: string,
    contract?: Record<string, unknown>,
  ) => {
    const text = buildImageQaFixPrompt({
      lockVersion: data?.lockVersion ?? 0,
      assetKind: sceneNumber != null ? 'SCENE' : 'COVER',
      sceneNumber,
      coverTitle,
      findings,
      selectedFindingIndices: selectedIndices.length ? selectedIndices : undefined,
      contract: contract as Parameters<typeof buildImageQaFixPrompt>[0]['contract'],
    })
    await copyTextToClipboard(text)
    toast.success('Đã copy prompt sửa lỗi.')
  }

  const problemScenes =
    data?.scenes?.filter((s) => s.hasImage && ['FAIL', 'REVIEW', 'ERROR', 'STALE'].includes(s.status)) ?? []

  return (
    <Card>
      <CardBody className="space-y-2 p-3 text-sm sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-ink">Image QA (tự động)</p>
          {data?.summary ? (
            <span className="text-[11px] text-muted">
              {data.summary.pass} đạt · {data.summary.fail} lỗi · {data.summary.review} xem · {data.summary.unchecked} chờ
            </span>
          ) : null}
        </div>

        {!data?.ready ? (
          <p className="text-[11px] text-amber-900">{data?.blockMessage ?? 'Cần khóa sản xuất hợp lệ.'}</p>
        ) : autoOn ? (
          <p className="text-[11px] text-muted">Ảnh mới (chưa cache) → QA nền khi đã khóa sản xuất.</p>
        ) : autoAllowed && !prefs.consented ? (
          <Button type="button" size="sm" variant="outline" onClick={enableAuto}>
            Bật QA ảnh tự động (Gemini)
          </Button>
        ) : (
          <p className="text-[11px] text-muted">
            {autoAllowed ? 'QA tự động đang tắt.' : 'Lab #1–11 / nháp: chỉ QA thủ công.'}
          </p>
        )}

        {batch.isPending ? <p className="text-[11px] text-muted">Đang QA…</p> : null}

        {needsAttention && problemScenes.length ? (
          <ul className="space-y-1 text-[11px]">
            {data?.cover?.status === 'FAIL' || data?.cover?.status === 'REVIEW' ? (
              <li className={statusClass[data.cover.status]}>Cover — {data.cover.status}</li>
            ) : null}
            {problemScenes.slice(0, 8).map((s) => (
              <ProblemRow
                key={s.sceneId}
                label={`Cảnh ${s.sceneOrder}`}
                status={s.status}
                view={s.view}
                onCopyFix={(f, idx, c) => void copyFix(f, idx, s.sceneOrder, undefined, c)}
              />
            ))}
          </ul>
        ) : !needsAttention && data?.ready ? (
          <p className="text-[11px] text-emerald-800">Ảnh đạt contract — tiếp tục TTS/render.</p>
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
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!data?.ready || batch.isPending}
              onClick={() => batch.mutate({ force: false, onlyMissing: false })}
              icon={<ScanEye className="h-3.5 w-3.5" />}
            >
              Kiểm tra toàn bộ
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!data?.ready || batch.isPending}
              onClick={() => batch.mutate({ force: false, onlyMissing: true })}
            >
              QA còn thiếu
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={!data?.ready || batch.isPending}
              onClick={() => batch.mutate({ force: true })}
            >
              Force
            </Button>
          </div>
        </details>
      </CardBody>
    </Card>
  )
}

function ProblemRow({
  label,
  status,
  view,
  onCopyFix,
}: {
  label: string
  status: string
  view: Record<string, unknown> | null | undefined
  onCopyFix: (findings: ImageQaFinding[], indices: number[], contract?: Record<string, unknown>) => void
}) {
  const findings = (view?.findings as ImageQaFinding[]) ?? []
  const [selected] = useState(() =>
    findings
      .map((_, i) => i)
      .filter((i) => {
        const f = findings[i]!
        return f.severity === 'BLOCKER' || (f.severity === 'WARNING' && f.evidence.trim().length > 0)
      }),
  )
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className={statusClass[status] ?? 'text-muted'}>
        {label} — {status}
      </span>
      {findings[0] ? <span className="text-muted">— {findings[0].reason.slice(0, 80)}</span> : null}
      {findings.length ? (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          icon={<Copy className="h-3 w-3" />}
          onClick={() => onCopyFix(findings, selected, view?.contract as Record<string, unknown>)}
        >
          Copy sửa
        </Button>
      ) : null}
    </li>
  )
}

import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { Label, Textarea } from '@/components/ui/Field'
import { LoadingState } from '@/components/ui/LoadingState'
import { useToast } from '@/components/ui/Toast'
import { readApiErrorDetails, type ApiErrorDetails } from '@/lib/api'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  applyDraftRecovery,
  discardDraftRecovery,
  getDraftRecovery,
  updateDraftRecovery,
  validateDraftRecovery,
  type DraftRecoveryValidateResult,
} from './draft-recovery-api'

function formatEditorSource(detail: { rawGeminiText?: string; workingJson: unknown | null }) {
  if (detail.workingJson != null) {
    try {
      return JSON.stringify(detail.workingJson, null, 2)
    } catch {
      return ''
    }
  }
  return detail.rawGeminiText ?? ''
}

export function DraftRecoveryPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const client = useQueryClient()
  const [editorText, setEditorText] = useState<string | null>(null)
  const [parseError, setParseError] = useState('')
  const [validateResult, setValidateResult] = useState<DraftRecoveryValidateResult | null>(null)
  const [applyOpen, setApplyOpen] = useState(false)

  const query = useQuery({
    queryKey: ['draft-recovery', id],
    queryFn: () => getDraftRecovery(id!),
    enabled: Boolean(id),
  })

  const displayText = editorText ?? (query.data ? formatEditorSource(query.data) : '')

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error('Thiếu id recovery')
      let workingJson: Record<string, unknown> | undefined
      const trimmed = displayText.trim()
      if (trimmed) {
        try {
          workingJson = JSON.parse(trimmed) as Record<string, unknown>
          setParseError('')
        } catch {
          setParseError('JSON không hợp lệ — sửa cú pháp trước khi lưu.')
          throw new Error('JSON không hợp lệ')
        }
      }
      return updateDraftRecovery(id, { rawGeminiText: trimmed || undefined, workingJson })
    },
    onSuccess: () => {
      toast.success('Đã lưu chỉnh sửa recovery')
      void client.invalidateQueries({ queryKey: ['draft-recovery', id] })
    },
    onError: (e: unknown) => {
      if (!(e instanceof Error) || e.message !== 'JSON không hợp lệ') {
        toast.error(e instanceof Error ? e.message : 'Không lưu được')
      }
    },
  })

  const validateMutation = useMutation({
    mutationFn: () => validateDraftRecovery(id!),
    onSuccess: (result) => {
      setValidateResult(result)
      if (result.ok) toast.success(`Validate OK — ${result.sceneCount} cảnh`)
      else toast.error(result.message)
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Validate thất bại'),
  })

  const applyMutation = useMutation({
    mutationFn: () => applyDraftRecovery(id!),
    onSuccess: (script) => {
      toast.success('Đã áp dụng bản nháp vào kịch bản')
      setApplyOpen(false)
      navigate(`/scripts/${script.id}`)
    },
    onError: (e: unknown) => {
      const details = readApiErrorDetails(e) as ApiErrorDetails
      toast.error(e instanceof Error ? e.message : 'Apply thất bại')
      if (details.stage) setValidateResult({ ok: false, stage: details.stage, errorCode: details.errorCode ?? '', message: e instanceof Error ? e.message : '' })
    },
  })

  const discardMutation = useMutation({
    mutationFn: () => discardDraftRecovery(id!),
    onSuccess: () => {
      toast.success('Đã bỏ recovery')
      navigate('/scripts')
    },
  })

  const failureSummary = useMemo(() => {
    if (!query.data) return ''
    return `${query.data.failureStage} · ${query.data.failureErrorCode}`
  }, [query.data])

  if (!id) return <ErrorState message="Thiếu id recovery" />
  if (query.isLoading) return <LoadingState />
  if (query.isError || !query.data) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : 'Không tải recovery'}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const row = query.data
  if (row.status !== 'PENDING') {
    return (
      <Card>
        <CardBody className="space-y-3">
          <p className="text-sm text-muted">
            Recovery đã {row.status === 'RECOVERED' ? 'áp dụng' : 'bỏ'}.
            {row.appliedScriptId ? (
              <Button variant="ghost" className="px-1" onClick={() => navigate(`/scripts/${row.appliedScriptId}`)}>
                Mở kịch bản
              </Button>
            ) : null}
          </p>
          <Button variant="outline" onClick={() => navigate('/scripts')}>
            Về danh sách kịch bản
          </Button>
        </CardBody>
      </Card>
    )
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Sửa bản nháp AI (Recovery)</h1>
        <p className="text-sm text-muted">{row.topic}</p>
        <p className="text-sm text-amber-800" role="status">
          Lỗi: {row.failureMessage}
        </p>
          <p className="text-xs text-muted">{failureSummary}</p>
          <p className="text-xs text-muted">Lưu chỉnh sửa trước khi Validate / Apply.</p>
        </div>

      <Card>
        <CardBody className="space-y-3">
          <Label htmlFor="recovery-json">JSON bản nháp (chỉnh sửa, không gọi Gemini)</Label>
          <Textarea
            id="recovery-json"
            className="min-h-[320px] font-mono text-xs"
            value={displayText}
            onChange={(e) => {
              setEditorText(e.target.value)
              setParseError('')
              setValidateResult(null)
            }}
          />
          {parseError ? <p className="text-sm text-red-700">{parseError}</p> : null}
          {validateResult ? (
            <p className={`text-sm ${validateResult.ok ? 'text-green-800' : 'text-red-800'}`} role="status">
              {validateResult.ok
                ? `PASS — ${validateResult.sceneCount} cảnh`
                : `${validateResult.stage} / ${validateResult.errorCode}: ${validateResult.message}`}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" disabled={saveMutation.isPending} onClick={() => void saveMutation.mutate()}>
              Lưu chỉnh sửa
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={validateMutation.isPending || saveMutation.isPending}
              onClick={() => void validateMutation.mutate()}
            >
              Validate lại
            </Button>
            <Button type="button" disabled={applyMutation.isPending} onClick={() => setApplyOpen(true)}>
              Apply vào Script
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={discardMutation.isPending}
              onClick={() => void discardMutation.mutate()}
            >
              Discard
            </Button>
          </div>
        </CardBody>
      </Card>

      <ConfirmDialog
        open={applyOpen}
        title="Áp dụng bản nháp?"
        message="Chỉ áp dụng khi đã validate PASS. Sẽ tạo kịch bản mới từ JSON đã lưu."
        confirmLabel="Áp dụng"
        onClose={() => setApplyOpen(false)}
        onConfirm={() => {
          void validateMutation.mutateAsync().then((v) => {
            if (!v.ok) {
              setApplyOpen(false)
              return
            }
            void applyMutation.mutateAsync()
          })
        }}
      />
    </div>
  )
}
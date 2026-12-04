import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { Input, Label } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { apiClient } from '@/lib/api'
import { ENVIRONMENT_PRIMARY_PRESETS } from '@fcs/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronDown, RefreshCw } from 'lucide-react'
import { useEffect, useState } from 'react'
import {
  environmentApplyStatusClass,
  environmentApplyStatusLabel,
  sceneEnvironmentKindLabel,
  shouldShowAutoRetry,
  type EnvironmentApplyStatus,
} from './environment-plan-ui'

type Plan = {
  environmentMode: 'AUTO' | 'MANUAL'
  primaryEnvironment: string
  environmentDescription: string
  environmentReason: string
  warnings: string[]
}

type SceneRow = {
  sceneOrder: number
  renderMediaKind?: 'IMAGE' | 'VIDEO'
  usesVideoFootage?: boolean
  narrationPreview: string
  environment: string
  kind: string
  promptSynced: boolean
  hasSelectedImage: boolean
}

type PlanResponse = {
  plan: Plan
  stored: boolean
  applyStatus: EnvironmentApplyStatus
  applyError?: string | null
  promptsInSync: boolean
  promptsSyncedCount: number
  promptsTotal: number
  hasSelectedImages: boolean
  visualBibleConflict: string | null
  warnings: string[]
  sceneRows: SceneRow[]
}

export function EnvironmentPlanCard({ scriptId }: { scriptId: string }) {
  const toast = useToast()
  const client = useQueryClient()
  const [scenesOpen, setScenesOpen] = useState(false)
  const [mode, setMode] = useState<'AUTO' | 'MANUAL'>('AUTO')
  const [primary, setPrimary] = useState('')
  const [description, setDescription] = useState('')
  const [applyPrompts, setApplyPrompts] = useState(true)

  const query = useQuery({
    queryKey: ['environment-plan', scriptId],
    queryFn: async () => {
      const { data } = await apiClient.get<PlanResponse>(`/scripts/${scriptId}/environment-plan`)
      return data
    },
  })

  useEffect(() => {
    if (!query.data) return
    setMode(query.data.plan.environmentMode)
    setPrimary(query.data.plan.primaryEnvironment)
    setDescription(query.data.plan.environmentDescription)
  }, [query.data])

  const invalidate = () => {
    void client.invalidateQueries({ queryKey: ['environment-plan', scriptId] })
    void client.invalidateQueries({ queryKey: ['script', scriptId] })
    void client.invalidateQueries({ queryKey: ['production-preflight', scriptId] })
  }

  const autoApply = useMutation({
    mutationFn: async () => {
      const { data } = await apiClient.post<PlanResponse>(`/scripts/${scriptId}/environment-plan/auto-apply`)
      return data
    },
    onSuccess: () => {
      invalidate()
      toast.success('Đã đồng bộ bối cảnh tự động vào prompt ảnh.')
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Không áp dụng được bối cảnh.')
    },
  })

  const save = useMutation({
    mutationFn: async (confirmImpact: boolean) => {
      const { data } = await apiClient.post(`/scripts/${scriptId}/environment-plan`, {
        mode: 'MANUAL',
        primaryEnvironment: primary,
        environmentDescription: description,
        applyPrompts,
        confirmImpact,
      })
      return data as PlanResponse & { promptsUpdated?: number }
    },
    onSuccess: (data) => {
      invalidate()
      const n = data.promptsUpdated ?? 0
      toast.success(
        n > 0
          ? `Đã lưu bối cảnh thủ công và cập nhật ${n} prompt. Ảnh đã chọn được giữ.`
          : 'Đã lưu bối cảnh thủ công.',
      )
    },
    onError: (error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'Không lưu được bối cảnh.')
    },
  })

  if (query.isLoading) {
    return (
      <Card>
        <CardBody className="p-3 text-sm text-muted sm:p-4">Đang tải bối cảnh ảnh…</CardBody>
      </Card>
    )
  }

  if (query.isError) {
    return (
      <Card>
        <CardBody className="space-y-2 p-3 text-sm sm:p-4">
          <p className="font-semibold text-ink">Bối cảnh ảnh</p>
          <p className="text-xs text-red-800">
            Không tải được trạng thái bối cảnh.
            {query.error instanceof Error ? ` ${query.error.message}` : ''}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </CardBody>
      </Card>
    )
  }

  const data = query.data
  if (!data) return null

  const plan = data.plan
  const status = autoApply.isPending ? 'processing' : data.applyStatus
  const showRetry = shouldShowAutoRetry(status, plan.environmentMode)
  const displayWarnings = data.warnings.length ? data.warnings : plan.warnings

  return (
    <Card>
      <CardBody className="space-y-3 p-3 text-sm sm:p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="font-semibold text-ink">Bối cảnh ảnh</p>
            <p className="mt-0.5 text-xs text-muted">
              Chế độ: <span className="text-ink">{plan.environmentMode === 'AUTO' ? 'Tự động' : 'Thủ công'}</span>
            </p>
          </div>
          <span
            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${environmentApplyStatusClass(status)}`}
          >
            {environmentApplyStatusLabel(status)}
          </span>
        </div>

        {data.applyError ? (
          <p className="rounded-md border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800">
            Tự áp dụng thất bại: {data.applyError}
          </p>
        ) : null}

        <div>
          <p className="text-[10px] font-medium tracking-wide text-muted uppercase">
            {data.stored && plan.environmentMode === 'AUTO' ? 'Bối cảnh đang áp dụng' : 'Bối cảnh chính'}
          </p>
          <p className="mt-0.5 font-medium text-ink">{plan.primaryEnvironment}</p>
          <p className="mt-1 text-xs text-muted">{plan.environmentDescription}</p>
          <p className="mt-1 text-xs text-muted">{plan.environmentReason}</p>
        </div>

        {!data.promptsInSync && plan.environmentMode === 'AUTO' ? (
          <p className="text-xs text-muted">
            {data.promptsSyncedCount}/{data.promptsTotal} cảnh ảnh có prompt đã có mô tả bối cảnh (cảnh video MP4 không
            tính).
          </p>
        ) : null}

        <div className="rounded-md border border-line">
          <button
            type="button"
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-ink"
            onClick={() => setScenesOpen((open) => !open)}
            aria-expanded={scenesOpen}
          >
            Phân bổ theo cảnh ({data.sceneRows.length})
            <ChevronDown className={`h-4 w-4 shrink-0 transition ${scenesOpen ? 'rotate-180' : ''}`} />
          </button>
          {scenesOpen ? (
            <ul className="divide-y divide-line border-t border-line">
              {data.sceneRows.map((scene) => (
                <li key={scene.sceneOrder} className="grid gap-0.5 px-3 py-2 text-xs">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-medium text-ink">Cảnh {scene.sceneOrder}</span>
                    <span className="text-muted">{sceneEnvironmentKindLabel(scene.kind)}</span>
                    {scene.usesVideoFootage || scene.renderMediaKind === 'VIDEO' ? (
                      <span className="text-muted">· Render video MP4</span>
                    ) : (
                      <span className="text-muted">· Render ảnh</span>
                    )}
                    {scene.usesVideoFootage ? null : scene.hasSelectedImage ? (
                      <span className="text-muted">· Đã có ảnh</span>
                    ) : null}
                    {plan.environmentMode === 'MANUAL' && !scene.usesVideoFootage && !scene.promptSynced ? (
                      <span className="text-muted">· Prompt ảnh chưa đồng bộ</span>
                    ) : null}
                  </div>
                  <p className="text-ink">{scene.environment}</p>
                  {scene.narrationPreview ? (
                    <p className="text-muted line-clamp-1">{scene.narrationPreview}</p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>

        {displayWarnings.length > 0 ? (
          <ul className="space-y-1 text-xs text-amber-900">
            {displayWarnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        ) : null}

        {plan.environmentMode === 'AUTO' && mode !== 'MANUAL' ? (
          <div className="flex flex-wrap gap-2">
            {showRetry ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={autoApply.isPending}
                onClick={() => autoApply.mutate()}
                icon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Thử đồng bộ lại
              </Button>
            ) : null}
            <Button type="button" size="sm" variant="ghost" onClick={() => setMode('MANUAL')}>
              Chỉnh thủ công
            </Button>
          </div>
        ) : null}

        {mode === 'MANUAL' || plan.environmentMode === 'MANUAL' ? (
          <div className="space-y-2 border-t border-line pt-3">
            <div className="flex gap-2 text-xs">
              <button
                type="button"
                className={mode === 'AUTO' ? 'font-semibold text-ink' : 'text-muted'}
                onClick={() => {
                  setMode('AUTO')
                  if (plan.environmentMode === 'MANUAL') autoApply.mutate()
                }}
              >
                Tự động
              </button>
              <button
                type="button"
                className={mode === 'MANUAL' ? 'font-semibold text-ink' : 'text-muted'}
                onClick={() => setMode('MANUAL')}
              >
                Thủ công
              </button>
            </div>
            {mode === 'MANUAL' ? (
              <>
                <div className="space-y-1">
                  <Label htmlFor="env-primary">Bối cảnh</Label>
                  <Input
                    id="env-primary"
                    list="env-presets"
                    value={primary}
                    onChange={(e) => setPrimary(e.target.value)}
                  />
                  <datalist id="env-presets">
                    {ENVIRONMENT_PRIMARY_PRESETS.map((item) => (
                      <option key={item} value={item} />
                    ))}
                  </datalist>
                  <Input
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Mô tả ngắn (tùy chọn)"
                  />
                </div>
                {data.hasSelectedImages ? (
                  <p className="text-xs text-muted">
                    {data.sceneRows.filter((s) => s.hasSelectedImage).length} cảnh đã chọn ảnh — chỉ prompt được cập
                    nhật, ảnh giữ nguyên.
                  </p>
                ) : null}
                <label className="flex items-center gap-2 text-xs text-muted">
                  <input
                    type="checkbox"
                    checked={applyPrompts}
                    onChange={(e) => setApplyPrompts(e.target.checked)}
                  />
                  Đồng bộ vào image prompt khi lưu
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={save.isPending || !primary.trim()}
                  onClick={() => {
                    if (applyPrompts && data.hasSelectedImages) {
                      const ok = window.confirm(
                        'Ảnh đã chọn được giữ. Chỉ cập nhật mô tả bối cảnh trong prompt. Tiếp tục?',
                      )
                      if (!ok) return
                      save.mutate(true)
                      return
                    }
                    save.mutate(false)
                  }}
                >
                  Lưu bối cảnh thủ công
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
      </CardBody>
    </Card>
  )
}
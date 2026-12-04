import { Button } from '@/components/ui/Button'
import { Card, CardFooter, CardToolbar } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { FieldError, Input, Label, Select, Textarea } from '@/components/ui/Field'
import { FilterBar, FilterSelect } from '@/components/ui/FilterBar'
import { FormDialog } from '@/components/ui/FormDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { SearchInput } from '@/components/ui/SearchInput'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { useIdea, useIdeas } from '@/features/ideas/hooks'
import { LlmProviderBadge } from '@/features/llm/LlmProviderBadge'
import { formatDurationFromMs } from '@/lib/format'
import { getPublishingSettings } from '@/features/publishing/api'
import { ScriptListPlatformPublishCell } from './ScriptListPlatformPublishCell'
import { ScriptListTimeCell } from './script-timestamps'
import { POST_PLATFORM_LABEL, POST_STATUS_LABEL, SCRIPT_PRODUCTION_MODE_LABEL, SCRIPT_STATUS_LABEL } from '@/lib/labels'
import {
  DEFAULT_LIST_SORT_PRESET,
  LIST_SORT_PRESET_IDS,
  LIST_SORT_PRESET_LABEL,
  listSortFromPreset,
  type ListSortPresetId,
} from '@/lib/list-sort-presets'
import { emptyToNull, splitHashtags } from '@/lib/params'
import { useFootage } from '@/features/video/hooks'
import { POST_PLATFORMS, POST_STATUSES, SCRIPT_STATUSES, type PostPlatform, type PostStatus, type Script, type ScriptProductionMode, type ScriptStatus } from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Film, Link as LinkIcon, Plus, Sparkles } from 'lucide-react'
import {
  DEFAULT_TARGET_DURATION_SEC,
  VISUAL_STYLES,
  VISUAL_STYLE_LABELS,
  previewDraftPlan,
  extractScriptIntroductionBody,
  type VisualStyle,
} from '@fcs/shared'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import type { ApiErrorDetails } from '@/lib/api'
import { useScriptMutations, useScripts } from './hooks'
import { ScriptTableActions } from './ScriptTableActions'
import { buildScriptEditPayload } from './script-edit-payload'
import { scriptFormSchema, type ScriptFormValues } from './schema'

export function ScriptsPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const scriptsListReturn = `${location.pathname}${location.search}`
  const [searchParams, setSearchParams] = useSearchParams()
  const ideaIdFilter = searchParams.get('ideaId') ?? ''
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [publishPlatform, setPublishPlatform] = useState('')
  const [publishPostStatus, setPublishPostStatus] = useState('')
  const [sortPreset, setSortPreset] = useState<ListSortPresetId>(DEFAULT_LIST_SORT_PRESET)
  const { sort, order } = listSortFromPreset(sortPreset)
  const [editing, setEditing] = useState<Script | null | 'new'>(null)
  const [editBaseline, setEditBaseline] = useState<ScriptFormValues | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Script | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiTopic, setAiTopic] = useState('')
  const [aiDurationMode, setAiDurationMode] = useState<'auto' | 'manual'>('auto')
  const [aiTargetDuration, setAiTargetDuration] = useState(DEFAULT_TARGET_DURATION_SEC)
  const [aiMaxScenes, setAiMaxScenes] = useState<number | ''>(8)
  const [aiVisualStyle, setAiVisualStyle] = useState<VisualStyle | ''>('')
  const draftPreview = useMemo(
    () =>
      previewDraftPlan({
        targetDurationSec: aiDurationMode === 'manual' ? aiTargetDuration : DEFAULT_TARGET_DURATION_SEC,
        maxScenes: aiMaxScenes === '' ? undefined : aiMaxScenes,
        visualStyle: aiVisualStyle || undefined,
      }),
    [aiDurationMode, aiMaxScenes, aiTargetDuration, aiVisualStyle],
  )
  const [aiDraftError, setAiDraftError] = useState('')
  const [aiRecoveryId, setAiRecoveryId] = useState<string | null>(null)
  const [inputMode, setInputMode] = useState<ScriptProductionMode>('AI_GENERATED')
  const [footagePage, setFootagePage] = useState(1)
  const [footageSearch, setFootageSearch] = useState('')
  const [selectedFootageId, setSelectedFootageId] = useState('')
  const footagePicker = useFootage({
    page: footagePage,
    limit: 8,
    search: footageSearch,
    sort: 'createdAt',
    order: 'desc',
  })

  const query = {
    page,
    limit: 10,
    search,
    sort,
    order,
    status: (status || undefined) as ScriptStatus | undefined,
    ideaId: ideaIdFilter || undefined,
    publishPlatform: (publishPlatform || undefined) as PostPlatform | undefined,
    publishPostStatus: (publishPostStatus || undefined) as PostStatus | undefined,
  }
  const { data, isLoading, isError, error, refetch } = useScripts(query)
  const publishingSettings = useQuery({
    queryKey: ['publishing-settings'],
    queryFn: getPublishingSettings,
    staleTime: 60_000,
  })
  const enabledPublishPlatforms = useMemo((): PostPlatform[] => {
    const settings = publishingSettings.data
    if (!settings) return ['TIKTOK', 'FACEBOOK_REELS']
    const platforms: PostPlatform[] = []
    if (settings.platformTiktokEnabled) platforms.push('TIKTOK')
    if (settings.platformFacebookEnabled) platforms.push('FACEBOOK_REELS')
    if (settings.platformYoutubeEnabled) platforms.push('YOUTUBE_SHORTS')
    return platforms
  }, [publishingSettings.data])
  const platformColumnHeader: Record<PostPlatform, string> = {
    TIKTOK: 'TikTok',
    FACEBOOK_REELS: 'Facebook',
    YOUTUBE_SHORTS: 'YouTube',
  }
  const ideas = useIdeas({ page: 1, limit: 100, sort: 'title', order: 'asc' })
  const filteredIdeaQuery = useIdea(ideaIdFilter || null)
  const ideaFilterTitle =
    ideaIdFilter && (ideas.data?.data.find((row) => row.id === ideaIdFilter)?.title ?? filteredIdeaQuery.data?.title)

  const clearIdeaFilter = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('ideaId')
    setSearchParams(next, { replace: true })
    setPage(1)
  }

  useEffect(() => {
    setPage(1)
  }, [ideaIdFilter])
  const mutations = useScriptMutations()
  const form = useForm<ScriptFormValues>({
    resolver: zodResolver(scriptFormSchema),
    defaultValues: emptyScript(),
  })

  const openCreate = () => {
    form.reset(emptyScript())
    setEditBaseline(null)
    setEditing('new')
  }

  const openEdit = (script: Script) => {
    const values: ScriptFormValues = {
      title: script.title,
      ideaId: script.ideaId ?? '',
      hook: script.hook,
      introduction: extractScriptIntroductionBody(script.introduction ?? ''),
      mainContent: script.mainContent,
      conclusion: script.conclusion,
      caption: script.caption,
      hashtags: script.hashtags.join(' '),
      estimatedDuration: script.estimatedDuration,
      voiceStyle: script.voiceStyle,
      status: script.status,
    }
    form.reset(values)
    setEditBaseline(values)
    setEditing(script)
  }

  const toPayload = (values: ScriptFormValues) => ({
    title: values.title,
    ideaId: emptyToNull(values.ideaId),
    hook: values.hook,
    introduction: values.introduction,
    mainContent: values.mainContent,
    conclusion: values.conclusion,
    caption: values.caption,
    hashtags: splitHashtags(values.hashtags ?? ''),
    estimatedDuration: values.estimatedDuration,
    voiceStyle: values.voiceStyle,
    status: values.status,
  })

  const onSubmit = form.handleSubmit(
    async (values) => {
      try {
        if (editing === 'new') {
          const created = await mutations.create.mutateAsync(toPayload(values))
          toast.success('Đã tạo kịch bản')
          setEditing(null)
          setEditBaseline(null)
          navigate(`/scripts/${created.id}`, { state: { scriptsListReturn } })
          return
        }
        if (editing && editBaseline) {
          const payload = buildScriptEditPayload(editBaseline, values)
          if (Object.keys(payload).length === 0) {
            toast.success('Không có thay đổi.')
            setEditing(null)
            setEditBaseline(null)
            return
          }
          await mutations.update.mutateAsync({ id: editing.id, payload })
          toast.success('Đã cập nhật kịch bản')
        }
        setEditing(null)
        setEditBaseline(null)
      } catch (caught) {
        toast.error(caught instanceof Error ? caught.message : 'Không lưu được kịch bản')
      }
    },
  (_errors) => {
    const first = Object.values(_errors).find((entry) => entry?.message)
    toast.error(first?.message ? String(first.message) : 'Kiểm tra lại các ô lỗi trong form.')
  })

  if (isLoading) return <LoadingState />
  if (isError) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tải được kịch bản'} onRetry={() => void refetch()} />
  }

  const rows = data?.data ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        title="Kịch bản"
        description="Tạo kịch bản và quản lý từng cảnh ở trang chi tiết."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ai"
              icon={<Sparkles className="h-4 w-4" />}
              disabled={mutations.generateDraft.isPending}
              onClick={() => {
                setAiTopic('')
                setAiDraftError('')
                setInputMode('AI_GENERATED')
                setSelectedFootageId('')
                setFootageSearch('')
                setFootagePage(1)
                setAiOpen(true)
              }}
            >
              Tạo kịch bản AI
            </Button>
            <Button variant="soft" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Thêm kịch bản
            </Button>
          </div>
        }
      />
      <Card>
        <CardToolbar>
          {ideaIdFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 text-sm">
              <p className="text-muted">
                Lọc theo chủ đề:{' '}
                <span className="font-medium text-foreground">{ideaFilterTitle ?? ideaIdFilter}</span>
              </p>
              <Button variant="ghost" size="sm" onClick={clearIdeaFilter}>
                Bỏ lọc chủ đề
              </Button>
            </div>
          ) : null}
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
              placeholder="Tìm kiếm kịch bản..."
            />
            <FilterSelect
              label="Trạng thái"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {SCRIPT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {SCRIPT_STATUS_LABEL[item]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Nền tảng xuất bản"
              value={publishPlatform}
              onChange={(event) => {
                setPublishPlatform(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {POST_PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {POST_PLATFORM_LABEL[item]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Trạng thái bài đăng"
              value={publishPostStatus}
              onChange={(event) => {
                setPublishPostStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {POST_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {POST_STATUS_LABEL[item]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Sắp xếp"
              value={sortPreset}
              onChange={(event) => {
                setSortPreset(event.target.value as ListSortPresetId)
                setPage(1)
              }}
            >
              {LIST_SORT_PRESET_IDS.map((id) => (
                <option key={id} value={id}>
                  {LIST_SORT_PRESET_LABEL[id]}
                </option>
              ))}
            </FilterSelect>
          </FilterBar>
        </CardToolbar>

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="Chưa có kịch bản"
          description="Tạo kịch bản mới để bắt đầu viết cảnh."
          action={
            <Button variant="soft" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              Thêm kịch bản
            </Button>
          }
        />
      ) : (
        <DataTable
          rows={rows}
          onRowClick={(row) => navigate(`/scripts/${row.id}`, { state: { scriptsListReturn } })}
          columns={[
            {
              key: 'productionMode',
              header: 'Nguồn',
              render: (row) => (
                <span className="text-sm text-muted">{SCRIPT_PRODUCTION_MODE_LABEL[row.productionMode]}</span>
              ),
            },
            {
              key: 'title',
              header: 'Tiêu đề',
              render: (row) => (
                <span className="inline-flex min-w-0 items-center gap-2 font-medium text-ink">
                  <FileText className="h-4 w-4 shrink-0 text-indigo-600" />
                  <span className="truncate">{row.title}</span>
                </span>
              ),
            },
            {
              key: 'scenes',
              header: 'Số cảnh',
              render: (row) => row.scenes?.length ?? 0,
            },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <StatusBadge value={row.status} label={SCRIPT_STATUS_LABEL[row.status]} />,
            },
            {
              key: 'createdAt',
              header: 'Ngày tạo',
              render: (row) => <ScriptListTimeCell iso={row.createdAt} />,
            },
            {
              key: 'updatedAt',
              header: 'Cập nhật',
              className: 'hidden xl:table-cell',
              render: (row) => (
                <ScriptListTimeCell
                  iso={row.updatedAt}
                  title="Lần sửa gần nhất (khác thời điểm xác nhận đăng)"
                />
              ),
            },
            ...enabledPublishPlatforms.map((platform) => ({
              key: `published-${platform}`,
              header: platformColumnHeader[platform],
              className: 'px-2 text-center',
              group: { id: 'published', label: 'Đã đăng' },
              render: (row: Script) => {
                const summary = row.platformPublishing?.find((item) => item.platform === platform)
                return <ScriptListPlatformPublishCell row={summary} />
              },
            })),
            {
              key: 'actions',
              header: '',
              className: 'min-w-[11rem]',
              render: (row) => (
                <div onClick={(event) => event.stopPropagation()}>
                  <ScriptTableActions
                    row={row}
                    onViewVideo={(path) => navigate(path)}
                    onEdit={() => openEdit(row)}
                    onDelete={() => setPendingDelete(row)}
                  />
                </div>
              ),
            },
          ]}
        />
      )}

        <CardFooter>
          <Pagination
            page={data?.pagination.page ?? 1}
            totalPages={data?.pagination.totalPages ?? 1}
            total={data?.pagination.total ?? 0}
            limit={10}
            onPage={setPage}
          />
        </CardFooter>
      </Card>

      <FormDialog
        open={editing !== null}
        title={editing === 'new' ? 'Thêm kịch bản' : 'Sửa kịch bản'}
        onClose={() => {
          setEditing(null)
          setEditBaseline(null)
        }}
        onSubmit={onSubmit}
        submitting={mutations.create.isPending || mutations.update.isPending}
        wide
      >
        <div>
          <Label htmlFor="script-title">Tiêu đề</Label>
          <Input id="script-title" {...form.register('title')} />
          <FieldError message={form.formState.errors.title?.message} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="script-idea">Ý tưởng</Label>
            <Select id="script-idea" {...form.register('ideaId')}>
              <option value="">Không gắn</option>
              {(ideas.data?.data ?? []).map((idea) => (
                <option key={idea.id} value={idea.id}>
                  {idea.title}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="script-status">Trạng thái</Label>
            <Select id="script-status" {...form.register('status')}>
              {SCRIPT_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {SCRIPT_STATUS_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="script-duration">Thời lượng (giây)</Label>
            <Input id="script-duration" type="number" min={0} max={600} {...form.register('estimatedDuration', { valueAsNumber: true })} />
          </div>
          <div>
            <Label htmlFor="script-voice">Giọng đọc</Label>
            <Input id="script-voice" {...form.register('voiceStyle')} />
          </div>
        </div>
        <div>
          <Label htmlFor="script-hook">Hook</Label>
          <Textarea id="script-hook" {...form.register('hook')} />
        </div>
        <div>
          <Label htmlFor="script-intro">Mở đầu</Label>
          <p className="mb-1 text-[11px] text-muted">Chỉ nội dung mở đầu (VISUAL_BIBLE, v.v.) — metadata hệ thống không hiển thị ở đây.</p>
          <Textarea id="script-intro" {...form.register('introduction')} />
          <FieldError message={form.formState.errors.introduction?.message} />
        </div>
        <div>
          <Label htmlFor="script-main">Nội dung chính</Label>
          <Textarea id="script-main" {...form.register('mainContent')} />
        </div>
        <div>
          <Label htmlFor="script-end">Kết</Label>
          <Textarea id="script-end" {...form.register('conclusion')} />
        </div>
        <div>
          <Label htmlFor="script-caption">Caption</Label>
          <Textarea id="script-caption" {...form.register('caption')} />
        </div>
        <div>
          <Label htmlFor="script-tags">Hashtags</Label>
          <Input id="script-tags" placeholder="#cau #fishing" {...form.register('hashtags')} />
        </div>
      </FormDialog>

      <FormDialog
        open={aiOpen}
        title="Tạo kịch bản video"
        submitLabel={inputMode === 'AI_GENERATED' ? 'Tạo bản nháp' : 'Tạo khung kịch bản'}
        submittingLabel={
          inputMode === 'AI_GENERATED' && mutations.generateDraft.isPending
            ? 'Đang tạo bản nháp (LLM)…'
            : mutations.create.isPending
              ? 'Đang tạo khung…'
              : 'Đang tạo...'
        }
        submitting={mutations.generateDraft.isPending || mutations.create.isPending}
        wide
        submitDisabled={
          (inputMode === 'FROM_FOOTAGE' && !selectedFootageId) ||
          mutations.generateDraft.isPending ||
          mutations.create.isPending
        }
        onClose={() => {
          setAiOpen(false)
          setAiDraftError('')
          setAiRecoveryId(null)
        }}
        onSubmit={(event) => {
          event.preventDefault()
          if (inputMode === 'AI_GENERATED') {
            if (mutations.generateDraft.isPending) return
            const topic = aiTopic.trim()
            if (!topic) {
              setAiDraftError('Nhập chủ đề trước khi tạo.')
              return
            }
            setAiDraftError('')
            setAiRecoveryId(null)
            void mutations.generateDraft
              .mutateAsync({
                topic,
                ...(aiDurationMode === 'manual' ? { targetDurationSec: aiTargetDuration } : {}),
                maxScenes: aiMaxScenes === '' ? undefined : aiMaxScenes,
                visualStyle: aiVisualStyle || undefined,
              })
              .then((script) => {
                toast.success('Đã tạo bản nháp kịch bản')
                setAiDraftError('')
                setAiRecoveryId(null)
                setAiOpen(false)
                navigate(`/scripts/${script.id}`, { state: { scriptsListReturn } })
              })
              .catch((caught: unknown) => {
                const message = caught instanceof Error ? caught.message : 'Không tạo được bản nháp'
                const recoveryId =
                  caught instanceof Error && 'recoveryId' in caught
                    ? (caught as Error & ApiErrorDetails).recoveryId
                    : undefined
                setAiDraftError(message)
                setAiRecoveryId(recoveryId ?? null)
              })
            return
          }
          if (!selectedFootageId) {
            toast.error('Chọn clip từ thư viện.')
            return
          }
          const clip = footagePicker.data?.data.find((row) => row.id === selectedFootageId)
          void mutations.create
            .mutateAsync({
              title: clip ? `Kịch bản: ${clip.originalName}` : 'Kịch bản từ tư liệu',
              productionMode: 'FROM_FOOTAGE',
              sourceFootageId: selectedFootageId,
              status: 'DRAFT',
              introduction: 'Sắp hỗ trợ phân tích AI từ tư liệu.',
            })
            .then((script) => {
              toast.success('Đã tạo khung kịch bản từ tư liệu')
              setAiOpen(false)
              navigate(`/scripts/${script.id}`, { state: { scriptsListReturn } })
            })
            .catch((caught: unknown) => {
              toast.error(caught instanceof Error ? caught.message : 'Không tạo được kịch bản')
            })
        }}
      >
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={inputMode === 'AI_GENERATED' ? 'primary' : 'outline'}
            onClick={() => setInputMode('AI_GENERATED')}
          >
            {SCRIPT_PRODUCTION_MODE_LABEL.AI_GENERATED}
          </Button>
          <Button
            type="button"
            size="sm"
            variant={inputMode === 'FROM_FOOTAGE' ? 'primary' : 'outline'}
            onClick={() => setInputMode('FROM_FOOTAGE')}
          >
            {SCRIPT_PRODUCTION_MODE_LABEL.FROM_FOOTAGE}
          </Button>
        </div>

        {inputMode === 'AI_GENERATED' ? (
          <>
            <LlmProviderBadge className="text-sm text-muted" />
            <p className="text-sm text-muted">
              AI viết bản nháp tiếng Việt từ chủ đề hoặc ý tưởng đã lưu (có pillar). Chọn thời lượng và phong cách hình; ảnh
              AI không tự tạo sau khi sinh kịch bản.
            </p>
            {mutations.generateDraft.isPending ? (
              <p className="text-sm text-muted">Đang chờ phản hồi… Có thể đóng dialog; không bấm tạo lại khi đang chạy.</p>
            ) : null}
            {aiDraftError ? (
              <div className="rounded-[12px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900" role="alert">
                <p>{aiDraftError}</p>
                {aiRecoveryId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => {
                      setAiOpen(false)
                      navigate(`/scripts/draft-recoveries/${aiRecoveryId}`)
                    }}
                  >
                    Mở bản nháp lỗi (Recovery)
                  </Button>
                ) : null}
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="ai-duration-mode">Thời lượng</Label>
                <Select
                  id="ai-duration-mode"
                  value={aiDurationMode}
                  onChange={(event) => setAiDurationMode(event.target.value as 'auto' | 'manual')}
                >
                  <option value="auto">Tự động (theo nội dung)</option>
                  <option value="manual">Mục tiêu cố định</option>
                </Select>
              </div>
              <div>
                <Label htmlFor="ai-duration">Mục tiêu (giây, khi cố định)</Label>
                <Input
                  id="ai-duration"
                  type="number"
                  min={15}
                  max={60}
                  disabled={aiDurationMode === 'auto'}
                  value={aiTargetDuration}
                  onChange={(event) => {
                    const next = Number(event.target.value)
                    setAiTargetDuration(Number.isFinite(next) ? Math.min(60, Math.max(15, next)) : DEFAULT_TARGET_DURATION_SEC)
                  }}
                />
              </div>
              <div>
                <Label htmlFor="ai-max-scenes">Tối đa cảnh</Label>
                <Input
                  id="ai-max-scenes"
                  type="number"
                  min={3}
                  max={15}
                  value={aiMaxScenes}
                  placeholder="Tự động theo thời lượng"
                  onChange={(event) => {
                    const raw = event.target.value
                    if (raw === '') {
                      setAiMaxScenes('')
                      return
                    }
                    const next = Number(raw)
                    setAiMaxScenes(Number.isFinite(next) ? Math.min(15, Math.max(3, next)) : '')
                  }}
                />
              </div>
              <div>
                <Label htmlFor="ai-visual-style">Phong cách hình</Label>
                <Select
                  id="ai-visual-style"
                  value={aiVisualStyle || draftPreview.visualStyle}
                  onChange={(event) => {
                    const value = event.target.value as VisualStyle | ''
                    setAiVisualStyle(value)
                  }}
                >
                  <option value="">Mặc định theo chủ đề</option>
                  {VISUAL_STYLES.map((style) => (
                    <option key={style} value={style}>
                      {VISUAL_STYLE_LABELS[style]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="rounded-[12px] border border-line bg-canvas px-3 py-2 text-sm text-muted">
              Dự kiến ~<strong className="text-fg">{draftPreview.sceneCount}</strong> cảnh (khuyến nghị{' '}
              {draftPreview.sceneRange.min}–{draftPreview.sceneRange.max}) → khoảng{' '}
              <strong className="text-fg">{draftPreview.estimatedAiImages}</strong> ảnh AI nếu bạn tạo từng cảnh sau.
              {draftPreview.imageQuotaNote ? (
                <span className="mt-1 block text-amber-800">{draftPreview.imageQuotaNote}</span>
              ) : null}
            </div>
            <div>
              <Label htmlFor="ai-topic">Chủ đề</Label>
              <Textarea
                id="ai-topic"
                value={aiTopic}
                onChange={(event) => {
                  setAiTopic(event.target.value)
                  if (aiDraftError) setAiDraftError('')
                }}
                placeholder="Ví dụ: câu mực đêm ven bờ"
              />
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">
              Chọn clip câu cá đã upload. <strong>Sắp hỗ trợ phân tích AI</strong> — chưa gọi vision trong bước 5.0.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link to="/video">
                <Button type="button" variant="outline" size="sm" icon={<LinkIcon className="h-4 w-4" />}>
                  Tải clip ở Video
                </Button>
              </Link>
            </div>
            <SearchInput
              value={footageSearch}
              onChange={(value) => {
                setFootageSearch(value)
                setFootagePage(1)
              }}
              placeholder="Tìm clip..."
            />
            {footagePicker.isLoading ? <LoadingState /> : null}
            {footagePicker.data && footagePicker.data.data.length === 0 ? (
              <p className="text-sm text-muted">Chưa có clip. Tải lên trang Video trước.</p>
            ) : null}
            {footagePicker.data && footagePicker.data.data.length > 0 ? (
              <ul className="max-h-48 divide-y divide-line overflow-y-auto rounded-[12px] border border-line">
                {footagePicker.data.data.map((clip) => (
                  <li key={clip.id}>
                    <button
                      type="button"
                      className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-canvas ${
                        selectedFootageId === clip.id ? 'bg-canvas' : ''
                      }`}
                      onClick={() => setSelectedFootageId(clip.id)}
                    >
                      <Film className="h-4 w-4 shrink-0 text-muted" />
                      <span className="min-w-0 flex-1 truncate font-medium">{clip.originalName}</span>
                      <span className="text-xs text-muted">{formatDurationFromMs(clip.durationMs)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {footagePicker.data && footagePicker.data.pagination.totalPages > 1 ? (
              <Pagination
                page={footagePicker.data.pagination.page}
                total={footagePicker.data.pagination.total}
                limit={footagePicker.data.pagination.limit}
                totalPages={footagePicker.data.pagination.totalPages}
                onPage={setFootagePage}
              />
            ) : null}
          </>
        )}
      </FormDialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa kịch bản"
        message={`Xóa “${pendingDelete?.title ?? ''}” và toàn bộ cảnh?`}
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void mutations.remove
            .mutateAsync(pendingDelete.id)
            .then(() => toast.success('Đã xóa kịch bản'))
            .catch((caught: unknown) => toast.error(caught instanceof Error ? caught.message : 'Không xóa được'))
        }}
      />
    </div>
  )
}

function emptyScript(): ScriptFormValues {
  return {
    title: '',
    ideaId: '',
    hook: '',
    introduction: '',
    mainContent: '',
    conclusion: '',
    caption: '',
    hashtags: '',
    estimatedDuration: 45,
    voiceStyle: '',
    status: 'DRAFT',
  }
}

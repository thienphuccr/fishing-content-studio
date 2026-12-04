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
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { useScriptMutations } from '@/features/scripts/hooks'
import {
  CONTENT_GOALS,
  CONTENT_GOAL_LABELS,
  CONTENT_PILLARS,
  CONTENT_PILLAR_LABELS,
  PILLAR_DEFAULT_IDEA_CATEGORY,
  mergeIdeaNotesMetadata,
  parseContentGoalFromNotes,
  parseContentPillarFromNotes,
  parseFreeformNotesBody,
  parseLabEpisodeFromNotes,
  type ContentPillar,
} from '@/lib/content-pillars'
import { ideaContentGroupLabel, ideaStoredContentPillar } from '@/lib/idea-content-pillar'
import {
  IDEA_CATEGORY_LABEL,
  IDEA_PRIORITY_LABEL,
  IDEA_SOURCE_LABEL,
  IDEA_STATUS_LABEL,
} from '@/lib/labels'
import { formatDate } from '@/lib/format'
import {
  IDEA_CATEGORIES,
  IDEA_PRIORITIES,
  IDEA_SOURCES,
  IDEA_STATUSES,
  type Idea,
  type IdeaCategory,
  type IdeaPriority,
  type IdeaSource,
  type IdeaStatus,
} from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lightbulb, Plus } from 'lucide-react'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { getNextLabEpisodes, type IdeaPayload } from './api'
import { ideaFormSchema, ideaQuickFormSchema, type IdeaFormValues } from './schema'
import { IdeaSuggestPanel } from './IdeaSuggestPanel'
import { ScriptListPlatformBadges } from '@/features/scripts/ScriptListPlatformBadges'
import {
  DEFAULT_LIST_SORT_PRESET,
  LIST_SORT_PRESET_IDS,
  LIST_SORT_PRESET_LABEL,
  listSortFromPreset,
  type ListSortPresetId,
} from '@/lib/list-sort-presets'
import { ideaPublishedScriptLabel, ideaScriptViewPath } from './idea-script-link'
import { IdeaTableActions } from './IdeaTableActions'
import { IdeaContentPillarSelect } from './IdeaContentPillarSelect'
import { useIdeaMutations, useIdeas } from './hooks'

export function IdeasPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [pillarFilter, setPillarFilter] = useState<ContentPillar | ''>('')
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [source, setSource] = useState('')
  const [sortPreset, setSortPreset] = useState<ListSortPresetId>(DEFAULT_LIST_SORT_PRESET)
  const { sort, order } = listSortFromPreset(sortPreset)
  const [editing, setEditing] = useState<Idea | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<Idea | null>(null)
  const [generatingIdeaId, setGeneratingIdeaId] = useState<string | null>(null)
  const [createAdvancedOpen, setCreateAdvancedOpen] = useState(false)

  const query = {
    page,
    limit: 10,
    search,
    sort,
    order,
    category: (category || undefined) as IdeaCategory | undefined,
    pillar: pillarFilter || undefined,
    status: (status || undefined) as IdeaStatus | undefined,
    priority: (priority || undefined) as IdeaPriority | undefined,
    source: (source || undefined) as IdeaSource | undefined,
  }
  const { data, isLoading, isError, error, refetch } = useIdeas(query)
  const mutations = useIdeaMutations()
  const scripts = useScriptMutations()

  const form = useForm<IdeaFormValues>({
    resolver: zodResolver(ideaFormSchema),
    defaultValues: emptyIdea(),
  })

  const prefillLabEpisodeIfMissing = async () => {
    const current = form.getValues('labEpisode')?.trim()
    if (current) return
    try {
      const { episodes } = await getNextLabEpisodes(1)
      if (episodes[0] != null) form.setValue('labEpisode', String(episodes[0]))
    } catch {
      // gợi ý optional — lỗi mạng không chặn form
    }
  }

  const openCreate = () => {
    form.reset(emptyIdea())
    setCreateAdvancedOpen(false)
    setEditing('new')
  }

  const openCreateAdvanced = () => {
    setCreateAdvancedOpen(true)
    void prefillLabEpisodeIfMissing()
  }

  const applyIdeaToForm = (idea: Idea) => {
    form.reset({
      title: idea.title,
      description: idea.description,
      category: idea.category,
      contentPillar: parseContentPillarFromNotes(idea.notes ?? '') ?? '',
      labEpisode: (() => {
        const ep = parseLabEpisodeFromNotes(idea.notes ?? '')
        return ep != null ? String(ep) : ''
      })(),
      contentGoal: parseContentGoalFromNotes(idea.notes ?? '') ?? '',
      targetAudience: idea.targetAudience,
      contentAngle: idea.contentAngle,
      priority: idea.priority,
      status: idea.status,
      source: idea.source,
      notes: parseFreeformNotesBody(idea.notes ?? ''),
    })
  }

  const openEdit = (idea: Idea) => {
    setCreateAdvancedOpen(true)
    applyIdeaToForm(idea)
    setEditing(idea)
    void prefillLabEpisodeIfMissing()
  }

  const enrichEditingIdea = async () => {
    if (!editing || editing === 'new' || mutations.enrichMetadata.isPending) return
    try {
      const updated = await mutations.enrichMetadata.mutateAsync(editing.id)
      if (updated.meta?.enrichedBy === 'gemini') {
        const next: Idea = { ...editing, ...updated }
        setEditing(next)
        applyIdeaToForm(next)
        toast.success('AI đã bổ sung metadata cho ý tưởng này')
        return
      }
      const msg =
        updated.meta?.userMessage ||
        (updated.meta?.classifyDetail === 'http_503'
          ? 'Dịch vụ AI tạm thời không khả dụng. Vui lòng thử lại sau.'
          : 'Không bổ sung được metadata AI. Vui lòng thử lại sau.')
      toast.error(msg)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không gọi được AI')
    }
  }

  const editingIdea = editing !== null && editing !== 'new' ? editing : null
  const showAiEnrich =
    Boolean(
      editingIdea &&
        !parseContentPillarFromNotes(editingIdea.notes ?? '') &&
        !editingIdea.description.trim(),
    )

  const isQuickCreate = editing === 'new' && !createAdvancedOpen

  const onQuickSubmit = form.handleSubmit(async (values) => {
    const parsed = ideaQuickFormSchema.safeParse(values)
    if (!parsed.success) return
    try {
      const created = await mutations.createQuick.mutateAsync({ title: parsed.data.title })
      if (created.meta?.enrichedBy === 'gemini') {
        toast.success('Đã tạo ý tưởng — AI đã gợi ý metadata')
      } else if (created.meta?.userMessage) {
        toast.error(created.meta.userMessage)
      } else {
        toast.success('Đã tạo ý tưởng — bổ sung metadata sau nếu cần')
      }
      setEditing(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không tạo được ý tưởng')
    }
  })

  const onSubmit = form.handleSubmit(async (values) => {
    const { contentPillar, labEpisode, contentGoal, ...rest } = values
    const episodeRaw = labEpisode?.trim()
    const episodeNum =
      episodeRaw && /^\d+$/.test(episodeRaw) ? Number.parseInt(episodeRaw, 10) : null
    const notes = mergeIdeaNotesMetadata(rest.notes ?? '', {
      contentPillar: contentPillar || null,
      labEpisode:
        episodeNum != null && episodeNum >= 1 && episodeNum <= 9999 ? episodeNum : null,
      contentGoal: contentGoal || null,
    })
    let category = rest.category
    if (contentPillar && contentPillar in PILLAR_DEFAULT_IDEA_CATEGORY) {
      category = PILLAR_DEFAULT_IDEA_CATEGORY[contentPillar as ContentPillar] as IdeaCategory
    }
    const payload: IdeaPayload = {
      title: rest.title,
      description: rest.description,
      category,
      targetAudience: rest.targetAudience,
      contentAngle: rest.contentAngle,
      priority: rest.priority,
      status: rest.status,
      source: rest.source,
      notes,
    }
    try {
      if (editing === 'new') {
        await mutations.create.mutateAsync(payload)
        toast.success('Đã tạo ý tưởng')
      } else if (editing) {
        await mutations.update.mutateAsync({ id: editing.id, payload })
        toast.success('Đã cập nhật ý tưởng')
      }
      setEditing(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được ý tưởng')
    }
  })

  const generateFromIdea = async (idea: Idea) => {
    if (scripts.generateDraft.isPending || generatingIdeaId) return
    setGeneratingIdeaId(idea.id)
    try {
      const script = await scripts.generateDraft.mutateAsync({ ideaId: idea.id })
      toast.success('Đã tạo bản nháp kịch bản')
      navigate(`/scripts/${script.id}`)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Không tạo được bản nháp'
      toast.error(message)
      const recoveryId =
        caught instanceof Error && 'recoveryId' in caught
          ? (caught as Error & { recoveryId?: string }).recoveryId
          : undefined
      if (recoveryId) {
        navigate(`/scripts/draft-recoveries/${recoveryId}`)
      }
    } finally {
      setGeneratingIdeaId(null)
    }
  }

  const viewScriptsForIdea = (idea: Idea) => {
    const path = ideaScriptViewPath({
      id: idea.id,
      scriptCount: idea.scriptCount ?? 0,
      linkedScriptId: idea.linkedScriptId,
    })
    if (path) navigate(path)
  }

  if (isLoading) return <LoadingState />
  if (isError) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tải được ý tưởng'} onRetry={() => void refetch()} />
  }

  const rows = data?.data ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        title="Chủ đề"
        description="Tạo, tìm kiếm và theo dõi trạng thái ý tưởng nội dung."
        actions={
          <Button variant="soft" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Thêm ý tưởng
          </Button>
        }
      />

      <IdeaSuggestPanel />

      <Card>
        <CardToolbar>
          <FilterBar>
            <SearchInput
              value={search}
              onChange={(value) => {
                setSearch(value)
                setPage(1)
              }}
              placeholder="Tìm kiếm theo tiêu đề..."
            />
            <FilterSelect
              label="Nhóm nội dung"
              value={pillarFilter}
              onChange={(event) => {
                setPillarFilter(event.target.value as ContentPillar | '')
                setPage(1)
              }}
            >
              <option value="">Tất cả nhóm</option>
              {CONTENT_PILLARS.map((p) => (
                <option key={p} value={p}>
                  {CONTENT_PILLAR_LABELS[p]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Danh mục"
              value={category}
              onChange={(event) => {
                setCategory(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {IDEA_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_CATEGORY_LABEL[item]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Trạng thái"
              value={status}
              onChange={(event) => {
                setStatus(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {IDEA_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_STATUS_LABEL[item]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Ưu tiên"
              value={priority}
              onChange={(event) => {
                setPriority(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {IDEA_PRIORITIES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_PRIORITY_LABEL[item]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect
              label="Nguồn"
              value={source}
              onChange={(event) => {
                setSource(event.target.value)
                setPage(1)
              }}
            >
              <option value="">Tất cả</option>
              {IDEA_SOURCES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_SOURCE_LABEL[item]}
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
          icon={<Lightbulb className="h-5 w-5" />}
          title="Chưa có ý tưởng"
          description="Tạo ý tưởng đầu tiên hoặc đổi bộ lọc."
          action={
            <Button variant="soft" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              Thêm ý tưởng
            </Button>
          }
        />
      ) : (
        <DataTable
          rows={rows}
          columns={[
            {
              key: 'title',
              header: 'Tiêu đề',
              render: (row) => {
                const ep = parseLabEpisodeFromNotes(row.notes ?? '')
                return (
                  <span className="inline-flex flex-wrap items-center gap-1.5">
                    {ep != null ? (
                      <span className="rounded bg-muted/60 px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
                        #{ep}
                      </span>
                    ) : null}
                    <span>{row.title}</span>
                  </span>
                )
              },
            },
            {
              key: 'category',
              header: 'Nhóm nội dung',
              render: (row) => (
                <span className="inline-flex rounded-full bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-100">
                  {ideaContentGroupLabel(row)}
                </span>
              ),
            },
            {
              key: 'priority',
              header: 'Ưu tiên',
              render: (row) => <StatusBadge value={row.priority} label={IDEA_PRIORITY_LABEL[row.priority]} />,
            },
            {
              key: 'status',
              header: 'Trạng thái',
              render: (row) => <StatusBadge value={row.status} label={IDEA_STATUS_LABEL[row.status]} />,
            },
            {
              key: 'source',
              header: 'Nguồn',
              render: (row) => IDEA_SOURCE_LABEL[row.source],
            },
            {
              key: 'createdAt',
              header: 'Ngày tạo',
              render: (row) => formatDate(row.createdAt),
            },
            {
              key: 'platformPublishing',
              header: 'Xuất bản đa nền tảng',
              render: (row) => {
                const scriptCount = row.scriptCount ?? 0
                const publishedScriptCount = row.publishedScriptCount ?? 0
                const publishedLabel = ideaPublishedScriptLabel(scriptCount, publishedScriptCount)
                const badges = row.platformPublishing?.length ? row.platformPublishing : undefined
                if (!publishedLabel && !badges) return <span className="text-xs text-muted">—</span>
                return (
                  <div className="flex min-w-0 flex-col gap-0.5" onClick={(event) => event.stopPropagation()}>
                    {publishedLabel ? (
                      <span className="text-xs font-medium text-[#16A34A]">{publishedLabel}</span>
                    ) : null}
                    <ScriptListPlatformBadges rows={badges} />
                  </div>
                )
              },
            },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <div onClick={(event) => event.stopPropagation()}>
                  <IdeaTableActions
                    row={row}
                    generating={generatingIdeaId === row.id}
                    generateDisabled={Boolean(generatingIdeaId) || scripts.generateDraft.isPending}
                    onGenerate={() => void generateFromIdea(row)}
                    onView={() => viewScriptsForIdea(row)}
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
        title={editing === 'new' ? 'Thêm ý tưởng' : 'Sửa ý tưởng'}
        onClose={() => setEditing(null)}
        onSubmit={isQuickCreate ? onQuickSubmit : onSubmit}
        submitLabel={isQuickCreate ? 'Tạo ý tưởng' : 'Lưu'}
        submittingLabel={isQuickCreate ? 'Đang tạo...' : 'Đang lưu...'}
        submitting={
          isQuickCreate
            ? mutations.createQuick.isPending
            : mutations.create.isPending || mutations.update.isPending
        }
        wide
      >
        <div>
          <Label htmlFor="idea-title">Tiêu đề</Label>
          <Input id="idea-title" {...form.register('title')} autoFocus />
          <FieldError message={form.formState.errors.title?.message} />
        </div>
        {showAiEnrich ? (
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            <p>Ý tưởng này chưa có metadata AI (có thể do lỗi phân loại trước đó).</p>
            <Button
              type="button"
              variant="outline"
              className="mt-2"
              disabled={mutations.enrichMetadata.isPending}
              onClick={() => void enrichEditingIdea()}
            >
              {mutations.enrichMetadata.isPending ? 'Đang gọi AI...' : 'Thử lại bổ sung metadata AI'}
            </Button>
          </div>
        ) : null}
        {isQuickCreate ? (
          <p className="text-sm text-muted">
            Chỉ cần tiêu đề — hệ thống gợi ý nhóm nội dung và metadata khi có thể.{' '}
            <button
              type="button"
              className="font-medium text-indigo-600 underline-offset-2 hover:underline"
              onClick={openCreateAdvanced}
            >
              Tùy chỉnh nâng cao
            </button>
          </p>
        ) : (
          <>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="idea-content-pillar">Nhóm nội dung (cho AI)</Label>
            <Controller
              control={form.control}
              name="contentPillar"
              render={({ field }) => (
                <IdeaContentPillarSelect
                  id="idea-content-pillar"
                  name={field.name}
                  value={field.value ?? ''}
                  onBlur={field.onBlur}
                  onChange={field.onChange}
                />
              )}
            />
          </div>
          <div>
            <Label htmlFor="idea-lab-episode">Số tập FT</Label>
            <Input id="idea-lab-episode" inputMode="numeric" placeholder="vd. 5" {...form.register('labEpisode')} />
          </div>
          <div>
            <Label htmlFor="idea-content-goal">Mục tiêu video</Label>
            <Select id="idea-content-goal" {...form.register('contentGoal')}>
              <option value="">— Không đặt —</option>
              {CONTENT_GOALS.map((g) => (
                <option key={g} value={g}>
                  {CONTENT_GOAL_LABELS[g]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="idea-category">Danh mục (dữ liệu cũ / thống kê)</Label>
            <Select id="idea-category" {...form.register('category')}>
              {IDEA_CATEGORIES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_CATEGORY_LABEL[item]}
                </option>
              ))}
            </Select>
            {editing && editing !== 'new' && ideaStoredContentPillar(editing.notes) ? (
              <p className="mt-1 text-xs text-muted">
                Gemini dùng nhóm nội dung ở trên; danh mục «{IDEA_CATEGORY_LABEL[editing.category]}» có thể trùng giữa
                các nhóm.
              </p>
            ) : null}
          </div>
          <div>
            <Label htmlFor="idea-priority">Ưu tiên</Label>
            <Select id="idea-priority" {...form.register('priority')}>
              {IDEA_PRIORITIES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_PRIORITY_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="idea-status">Trạng thái</Label>
            <Select id="idea-status" {...form.register('status')}>
              {IDEA_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_STATUS_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="idea-source">Nguồn</Label>
            <Select id="idea-source" {...form.register('source')}>
              {IDEA_SOURCES.map((item) => (
                <option key={item} value={item}>
                  {IDEA_SOURCE_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="idea-audience">Đối tượng</Label>
          <Input id="idea-audience" {...form.register('targetAudience')} />
        </div>
        <div>
          <Label htmlFor="idea-angle">Góc nội dung</Label>
          <Input id="idea-angle" {...form.register('contentAngle')} />
        </div>
        <div>
          <Label htmlFor="idea-desc">Mô tả</Label>
          <Textarea id="idea-desc" {...form.register('description')} />
        </div>
        <div>
          <Label htmlFor="idea-notes">Ghi chú thêm (không gồm metadata pillar/tập/mục tiêu)</Label>
          <Textarea id="idea-notes" {...form.register('notes')} rows={4} />
        </div>
        {editing === 'new' ? (
          <p className="text-xs text-muted">
            <button
              type="button"
              className="font-medium text-indigo-600 underline-offset-2 hover:underline"
              onClick={() => setCreateAdvancedOpen(false)}
            >
              Quay lại tạo nhanh
            </button>
          </p>
        ) : null}
          </>
        )}
      </FormDialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa ý tưởng"
        message={`Xóa “${pendingDelete?.title ?? ''}”? Thao tác không hoàn tác.`}
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void mutations.remove
            .mutateAsync(pendingDelete.id)
            .then(() => toast.success('Đã xóa ý tưởng'))
            .catch((caught: unknown) => toast.error(caught instanceof Error ? caught.message : 'Không xóa được'))
        }}
      />
    </div>
  )
}

function emptyIdea(): IdeaFormValues {
  return {
    title: '',
    description: '',
    category: 'FISHING_TIPS',
    contentPillar: '',
    labEpisode: '',
    contentGoal: '',
    targetAudience: '',
    contentAngle: '',
    priority: 'MEDIUM',
    status: 'BACKLOG',
    source: 'MANUAL',
    notes: '',
  }
}

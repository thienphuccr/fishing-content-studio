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
import { useIdeas } from '@/features/ideas/hooks'
import { formatDate } from '@/lib/format'
import { SCRIPT_STATUS_LABEL } from '@/lib/labels'
import { emptyToNull, splitHashtags } from '@/lib/params'
import { SCRIPT_STATUSES, type Script, type ScriptStatus } from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { FileText, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { useScriptMutations, useScripts } from './hooks'
import { scriptFormSchema, type ScriptFormValues } from './schema'

export function ScriptsPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('updatedAt')
  const [order, setOrder] = useState<'asc' | 'desc'>('desc')
  const [editing, setEditing] = useState<Script | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<Script | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiTopic, setAiTopic] = useState('')

  const query = {
    page,
    limit: 10,
    search,
    sort,
    order,
    status: (status || undefined) as ScriptStatus | undefined,
  }
  const { data, isLoading, isError, error, refetch } = useScripts(query)
  const ideas = useIdeas({ page: 1, limit: 100, sort: 'title', order: 'asc' })
  const mutations = useScriptMutations()
  const form = useForm<ScriptFormValues>({
    resolver: zodResolver(scriptFormSchema),
    defaultValues: emptyScript(),
  })

  const openCreate = () => {
    form.reset(emptyScript())
    setEditing('new')
  }

  const openEdit = (script: Script) => {
    form.reset({
      title: script.title,
      ideaId: script.ideaId ?? '',
      hook: script.hook,
      introduction: script.introduction,
      mainContent: script.mainContent,
      conclusion: script.conclusion,
      caption: script.caption,
      hashtags: script.hashtags.join(' '),
      estimatedDuration: script.estimatedDuration,
      voiceStyle: script.voiceStyle,
      status: script.status,
    })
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

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (editing === 'new') {
        const created = await mutations.create.mutateAsync(toPayload(values))
        toast.success('Đã tạo kịch bản')
        setEditing(null)
        navigate(`/scripts/${created.id}`)
        return
      }
      if (editing) {
        await mutations.update.mutateAsync({ id: editing.id, payload: toPayload(values) })
        toast.success('Đã cập nhật kịch bản')
      }
      setEditing(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được kịch bản')
    }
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
              variant="outline"
              icon={<Sparkles className="h-4 w-4" />}
              disabled={mutations.generateDraft.isPending}
              onClick={() => {
                setAiTopic('')
                setAiOpen(true)
              }}
            >
              Tạo kịch bản AI
            </Button>
            <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Thêm kịch bản
            </Button>
          </div>
        }
      />
      <Card>
        <CardToolbar>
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
          </FilterBar>
        </CardToolbar>

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-5 w-5" />}
          title="Chưa có kịch bản"
          description="Tạo kịch bản mới để bắt đầu viết cảnh."
          action={
            <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              Thêm kịch bản
            </Button>
          }
        />
      ) : (
        <DataTable
          rows={rows}
          sort={sort}
          order={order}
          onSort={(key) => {
            if (sort === key) setOrder((current) => (current === 'asc' ? 'desc' : 'asc'))
            else {
              setSort(key)
              setOrder('asc')
            }
            setPage(1)
          }}
          onRowClick={(row) => navigate(`/scripts/${row.id}`)}
          columns={[
            {
              key: 'title',
              header: 'Tiêu đề',
              sortable: true,
              render: (row) => (
                <span className="inline-flex items-center gap-2 font-medium text-ink">
                  <FileText className="h-4 w-4 text-accent" />
                  {row.title}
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
              sortable: true,
              render: (row) => <StatusBadge value={row.status} label={SCRIPT_STATUS_LABEL[row.status]} />,
            },
            {
              key: 'updatedAt',
              header: 'Cập nhật',
              sortable: true,
              render: (row) => formatDate(row.updatedAt),
            },
            {
              key: 'actions',
              header: '',
              render: (row) => (
                <div className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(row)} icon={<Pencil className="h-4 w-4" />}>
                    Sửa
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setPendingDelete(row)} icon={<Trash2 className="h-4 w-4" />}>
                    Xóa
                  </Button>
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
        onClose={() => setEditing(null)}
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
          <Textarea id="script-intro" {...form.register('introduction')} />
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
        title="Tạo kịch bản AI"
        submitLabel="Tạo bản nháp"
        submittingLabel="Đang tạo..."
        submitting={mutations.generateDraft.isPending}
        onClose={() => {
          if (mutations.generateDraft.isPending) return
          setAiOpen(false)
        }}
        onSubmit={(event) => {
          event.preventDefault()
          if (mutations.generateDraft.isPending) return
          const topic = aiTopic.trim()
          if (!topic) {
            toast.error('Nhập chủ đề trước khi tạo.')
            return
          }
          void mutations.generateDraft
            .mutateAsync({ topic })
            .then((script) => {
              toast.success('Đã tạo bản nháp kịch bản')
              setAiOpen(false)
              navigate(`/scripts/${script.id}`)
            })
            .catch((caught: unknown) => {
              toast.error(caught instanceof Error ? caught.message : 'Không tạo được bản nháp')
            })
        }}
      >
        <p className="text-sm text-muted">
          AI chỉ tạo bản nháp tiếng Việt cho video câu cá. Hãy kiểm tra trước khi dựng.
        </p>
        <div>
          <Label htmlFor="ai-topic">Chủ đề</Label>
          <Textarea
            id="ai-topic"
            value={aiTopic}
            onChange={(event) => setAiTopic(event.target.value)}
            placeholder="Ví dụ: câu mực đêm ven bờ"
            disabled={mutations.generateDraft.isPending}
          />
        </div>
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

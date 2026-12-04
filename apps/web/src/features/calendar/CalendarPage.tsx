import { Button } from '@/components/ui/Button'
import { Card, CardFooter, CardToolbar } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { DateTimePicker } from '@/components/ui/DateTimePicker'
import { FieldError, Input, Label, Select, Textarea } from '@/components/ui/Field'
import { FilterBar, FilterSelect } from '@/components/ui/FilterBar'
import { FormDialog } from '@/components/ui/FormDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { SearchInput } from '@/components/ui/SearchInput'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { useScripts } from '@/features/scripts/hooks'
import { cn } from '@/lib/cn'
import {
  dayKeyFromDate,
  dayKeyLocal,
  formatDateFromLocalDate,
  formatDateTime,
  fromDateTimeLocal,
  monthLabel,
  toDateTimeLocal,
} from '@/lib/format'
import { POST_PLATFORM_LABEL, POST_STATUS_LABEL } from '@/lib/labels'
import { emptyToNull, splitHashtags } from '@/lib/params'
import { CalendarPlatformChip } from './CalendarPlatformChip'
import { POST_PLATFORMS, POST_STATUSES, type ContentPost, type PostPlatform, type PostStatus } from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { addDays, addMonths, isoDayEnd, isoDayStart, monthGrid, sameDay, startOfWeek, weekdayLabels } from './dates'
import { usePostMutations, usePosts } from './hooks'
import { postFormSchema, type PostFormValues } from './schema'

type ViewMode = 'month' | 'week' | 'list'

export function CalendarPage() {
  const toast = useToast()
  const [view, setView] = useState<ViewMode>('month')
  const [cursor, setCursor] = useState(() => new Date())
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [platform, setPlatform] = useState('')
  const [editing, setEditing] = useState<ContentPost | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<ContentPost | null>(null)
  const [presetDate, setPresetDate] = useState<string>('')
  const [today] = useState(() => new Date())

  const range = useMemo(() => {
    if (view === 'list') return { from: undefined, to: undefined }
    if (view === 'week') {
      const start = startOfWeek(cursor)
      return { from: isoDayStart(start), to: isoDayEnd(addDays(start, 6)) }
    }
    const start = monthGrid(cursor)[0]
    const end = monthGrid(cursor)[41]
    if (!start || !end) return { from: undefined, to: undefined }
    return { from: isoDayStart(start), to: isoDayEnd(end) }
  }, [cursor, view])

  const query = {
    page: view === 'list' ? page : 1,
    limit: view === 'list' ? 10 : 100,
    search,
    status: (status || undefined) as PostStatus | undefined,
    platform: (platform || undefined) as PostPlatform | undefined,
    from: range.from,
    to: range.to,
    sort: 'scheduledAt' as const,
    order: 'asc' as const,
  }
  const { data, isLoading, isError, error, refetch } = usePosts(query)
  const scripts = useScripts({ page: 1, limit: 100, sort: 'title', order: 'asc' })
  const mutations = usePostMutations()
  const form = useForm<PostFormValues>({
    resolver: zodResolver(postFormSchema),
    defaultValues: emptyPost(presetDate),
  })

  const posts = data?.data ?? []

  const openCreate = (date?: Date) => {
    const local = date
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T09:00`
      : ''
    setPresetDate(local)
    form.reset(emptyPost(local))
    setEditing('new')
  }

  const openEdit = (post: ContentPost) => {
    form.reset({
      title: post.title,
      platform: post.platform,
      scriptId: post.scriptId ?? '',
      scheduledAt: toDateTimeLocal(post.scheduledAt),
      publishedAt: toDateTimeLocal(post.publishedAt),
      status: post.status,
      externalPostId: post.externalPostId ?? '',
      caption: post.caption ?? '',
      hashtags: (post.hashtags ?? []).join(' '),
      postUrl: post.postUrl ?? '',
      notes: post.notes,
    })
    setEditing(post)
  }

  const toPayload = (values: PostFormValues) => ({
    title: values.title,
    platform: values.platform,
    scriptId: emptyToNull(values.scriptId),
    scheduledAt: fromDateTimeLocal(values.scheduledAt ?? ''),
    publishedAt: fromDateTimeLocal(values.publishedAt ?? ''),
    status: values.status,
    externalPostId: emptyToNull(values.externalPostId),
    caption: values.caption?.trim() ?? '',
    hashtags: splitHashtags(values.hashtags ?? ''),
    postUrl: values.postUrl?.trim() ?? '',
    notes: values.notes,
  })

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (editing === 'new') {
        await mutations.create.mutateAsync(toPayload(values))
        toast.success('Đã tạo bài đăng')
      } else if (editing) {
        await mutations.update.mutateAsync({ id: editing.id, payload: toPayload(values) })
        toast.success('Đã cập nhật bài đăng')
      }
      setEditing(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được bài đăng')
    }
  })

  if (isLoading && !data) return <LoadingState />
  if (isError) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tải được lịch'} onRetry={() => void refetch()} />
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lịch đăng"
        description="Xem lịch theo tháng, tuần hoặc danh sách."
        actions={
          <Button variant="soft" icon={<Plus className="h-4 w-4" />} onClick={() => openCreate()}>
            Thêm lịch đăng
          </Button>
        }
      />

      <Card>
        <CardToolbar>
      <div className="mb-3 flex flex-col gap-3 lg:mb-0 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCursor(view === 'week' ? addDays(cursor, -7) : addMonths(cursor, -1))}
            icon={<ChevronLeft className="h-4 w-4" />}
          >
            Trước
          </Button>
          <p className="min-w-40 text-center text-sm font-semibold text-ink">
            {view === 'week'
              ? `${formatDateFromLocalDate(startOfWeek(cursor))} - ${formatDateFromLocalDate(addDays(startOfWeek(cursor), 6))}`
              : monthLabel(cursor.getFullYear(), cursor.getMonth())}
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCursor(view === 'week' ? addDays(cursor, 7) : addMonths(cursor, 1))}
            icon={<ChevronRight className="h-4 w-4" />}
          >
            Sau
          </Button>
        </div>
        <div className="flex rounded-[0.475rem] bg-[#F9F9F9] p-0.5">
          {(['month', 'week', 'list'] as const).map((item) => (
            <button
              key={item}
              type="button"
              className={cn(
                'rounded-[0.425rem] px-3 py-1.5 text-sm font-medium',
                view === item ? 'bg-white text-ink' : 'text-[#5E6278] hover:text-ink',
              )}
              onClick={() => {
                setView(item)
                setPage(1)
              }}
            >
              {item === 'month' ? 'Tháng' : item === 'week' ? 'Tuần' : 'Danh sách'}
            </button>
          ))}
        </div>
      </div>

      <FilterBar>
        <SearchInput
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          placeholder="Tìm kiếm bài đăng..."
        />
        <FilterSelect label="Trạng thái" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Tất cả</option>
          {POST_STATUSES.map((item) => (
            <option key={item} value={item}>
              {POST_STATUS_LABEL[item]}
            </option>
          ))}
        </FilterSelect>
        <FilterSelect label="Nền tảng" value={platform} onChange={(event) => setPlatform(event.target.value)}>
          <option value="">Tất cả</option>
          {POST_PLATFORMS.map((item) => (
            <option key={item} value={item}>
              {POST_PLATFORM_LABEL[item]}
            </option>
          ))}
        </FilterSelect>
      </FilterBar>
        </CardToolbar>

      {view === 'list' ? (
        posts.length === 0 ? (
          <EmptyState icon={<CalendarDays className="h-5 w-5" />} title="Chưa có bài đăng" description="Tạo bài đăng hoặc đổi bộ lọc." />
        ) : (
          <DataTable
            rows={posts}
            onRowClick={openEdit}
            columns={[
              { key: 'title', header: 'Tiêu đề' },
              { key: 'platform', header: 'Nền tảng', render: (row) => POST_PLATFORM_LABEL[row.platform] },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => <StatusBadge value={row.status} label={POST_STATUS_LABEL[row.status]} />,
              },
              {
                key: 'scheduledAt',
                header: 'Lên lịch',
                render: (row) => (row.scheduledAt ? formatDateTime(row.scheduledAt) : '—'),
              },
              {
                key: 'publishedAt',
                header: 'Đã đăng',
                render: (row) => (row.publishedAt ? formatDateTime(row.publishedAt) : '—'),
              },
              {
                key: 'actions',
                header: '',
                render: (row) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={(event) => {
                      event.stopPropagation()
                      setPendingDelete(row)
                    }}
                    icon={<Trash2 className="h-4 w-4" />}
                  >
                    Xóa
                  </Button>
                ),
              },
            ]}
          />
        )
      ) : view === 'week' ? (
        <div className="p-4">
          <WeekView
            start={startOfWeek(cursor)}
            posts={posts}
            onCreate={openCreate}
            onEdit={openEdit}
          />
        </div>
      ) : (
        <MonthView
          cursor={cursor}
          today={today}
          posts={posts}
          onCreate={openCreate}
          onEdit={openEdit}
        />
      )}

      {view === 'list' ? (
        <CardFooter>
          <Pagination
            page={data?.pagination.page ?? 1}
            totalPages={data?.pagination.totalPages ?? 1}
            total={data?.pagination.total ?? 0}
            limit={10}
            onPage={setPage}
          />
        </CardFooter>
      ) : null}
      </Card>

      <FormDialog
        open={editing !== null}
        title={editing === 'new' ? 'Thêm bài đăng' : 'Sửa bài đăng'}
        onClose={() => setEditing(null)}
        onSubmit={onSubmit}
        submitting={mutations.create.isPending || mutations.update.isPending}
        wide
      >
        <div>
          <Label htmlFor="post-title">Tiêu đề</Label>
          <Input id="post-title" {...form.register('title')} />
          <FieldError message={form.formState.errors.title?.message} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="post-platform">Nền tảng</Label>
            <Select id="post-platform" {...form.register('platform')}>
              {POST_PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {POST_PLATFORM_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="post-status">Trạng thái</Label>
            <Select id="post-status" {...form.register('status')}>
              {POST_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {POST_STATUS_LABEL[item]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="post-script">Kịch bản</Label>
            <Select id="post-script" {...form.register('scriptId')}>
              <option value="">Không gắn</option>
              {(scripts.data?.data ?? []).map((script) => (
                <option key={script.id} value={script.id}>
                  {script.title}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="post-external">Mã bài ngoài</Label>
            <Input id="post-external" {...form.register('externalPostId')} />
          </div>
          <div>
            <Label htmlFor="post-scheduled">Lên lịch</Label>
            <Controller
              name="scheduledAt"
              control={form.control}
              render={({ field }) => (
                <DateTimePicker
                  id="post-scheduled"
                  value={field.value ?? ''}
                  onBlur={field.onBlur}
                  onChange={field.onChange}
                />
              )}
            />
          </div>
          <div>
            <Label htmlFor="post-published">Đã đăng</Label>
            <Controller
              name="publishedAt"
              control={form.control}
              render={({ field }) => (
                <DateTimePicker
                  id="post-published"
                  value={field.value ?? ''}
                  onBlur={field.onBlur}
                  onChange={field.onChange}
                />
              )}
            />
          </div>
        </div>
        <div>
          <Label htmlFor="post-caption">Caption</Label>
          <Textarea id="post-caption" {...form.register('caption')} />
        </div>
        <div>
          <Label htmlFor="post-hashtags">Hashtag (cách nhau bởi dấu cách)</Label>
          <Input id="post-hashtags" {...form.register('hashtags')} />
        </div>
        <div>
          <Label htmlFor="post-url">Link bài đăng</Label>
          <Input id="post-url" type="url" placeholder="https://..." {...form.register('postUrl')} />
        </div>
        <div>
          <Label htmlFor="post-notes">Ghi chú</Label>
          <Textarea id="post-notes" {...form.register('notes')} />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa bài đăng"
        message={`Xóa “${pendingDelete?.title ?? ''}”?`}
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void mutations.remove
            .mutateAsync(pendingDelete.id)
            .then(() => toast.success('Đã xóa bài đăng'))
            .catch((caught: unknown) => toast.error(caught instanceof Error ? caught.message : 'Không xóa được'))
        }}
      />
    </div>
  )
}

function postsOnDay(posts: ContentPost[], date: Date) {
  const key = dayKeyFromDate(date)
  return posts.filter((post) => post.scheduledAt && dayKeyLocal(post.scheduledAt) === key)
}

function MonthView({
  cursor,
  today,
  posts,
  onCreate,
  onEdit,
}: {
  cursor: Date
  today: Date
  posts: ContentPost[]
  onCreate: (date: Date) => void
  onEdit: (post: ContentPost) => void
}) {
  return (
    <div>
      <div className="grid grid-cols-7 border-b border-line bg-canvas text-center text-xs font-semibold text-muted">
        {weekdayLabels().map((label) => (
          <div key={label} className="px-2 py-2">
            {label}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {monthGrid(cursor).map((date) => {
          const inMonth = date.getMonth() === cursor.getMonth()
          const dayPosts = postsOnDay(posts, date)
          return (
            <div
              key={date.toISOString()}
              className={cn(
                'min-h-28 border-r border-b border-line p-2',
                !inMonth && 'bg-canvas text-muted',
              )}
            >
              <button
                type="button"
                className={cn(
                  'mb-1 flex size-6 items-center justify-center rounded-full text-xs',
                  sameDay(date, today) && 'bg-indigo-100 font-semibold text-indigo-800 ring-1 ring-indigo-200',
                )}
                onClick={() => onCreate(date)}
              >
                {date.getDate()}
              </button>
              <div className="space-y-1">
                {dayPosts.slice(0, 3).map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    className="flex w-full items-center gap-1 truncate rounded-md bg-indigo-50 px-1 py-0.5 text-left text-[11px] font-medium text-indigo-700 ring-1 ring-indigo-100"
                    onClick={() => onEdit(post)}
                  >
                    <CalendarPlatformChip platform={post.platform} />
                    <span className="truncate">{post.title}</span>
                  </button>
                ))}
                {dayPosts.length > 3 ? <p className="text-[11px] text-slate-400">+{dayPosts.length - 3}</p> : null}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function WeekView({
  start,
  posts,
  onCreate,
  onEdit,
}: {
  start: Date
  posts: ContentPost[]
  onCreate: (date: Date) => void
  onEdit: (post: ContentPost) => void
}) {
  const days = Array.from({ length: 7 }, (_, index) => addDays(start, index))
  return (
    <div className="grid gap-3 md:grid-cols-7">
      {days.map((date) => (
        <section key={date.toISOString()} className="rounded-2xl border border-line bg-canvas p-3">
          <button type="button" className="mb-2 w-full text-left" onClick={() => onCreate(date)}>
            <p className="text-xs font-semibold text-slate-500">{weekdayLabels()[date.getDay() === 0 ? 6 : date.getDay() - 1]}</p>
            <p className="text-sm font-semibold text-ink">{date.getDate()}</p>
          </button>
          <div className="space-y-2">
            {postsOnDay(posts, date).map((post) => (
              <button
                key={post.id}
                type="button"
                className="w-full rounded-xl bg-white p-2 text-left"
                onClick={() => onEdit(post)}
              >
                <p className="flex items-center gap-1 truncate text-xs font-medium text-ink">
                  <CalendarPlatformChip platform={post.platform} />
                  <span className="truncate">{post.title}</span>
                </p>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

function emptyPost(scheduledAt = ''): PostFormValues {
  return {
    title: '',
    platform: 'TIKTOK',
    scriptId: '',
    scheduledAt,
    publishedAt: '',
    status: 'PLANNED',
    externalPostId: '',
    caption: '',
    hashtags: '',
    postUrl: '',
    notes: '',
  }
}

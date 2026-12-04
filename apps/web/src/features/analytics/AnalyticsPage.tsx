import { Button } from '@/components/ui/Button'
import { Card, CardFooter, CardToolbar } from '@/components/ui/Card'
import { ChartCard } from '@/components/ui/ChartCard'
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
import { LineChart } from '@/components/ui/SimpleChart'
import { StatCard } from '@/components/ui/StatCard'
import { useToast } from '@/components/ui/Toast'
import { usePosts } from '@/features/calendar/hooks'
import { formatDateTime, formatNumber, formatVnd, fromDateTimeLocal, toDateTimeLocal } from '@/lib/format'
import { POST_PLATFORM_LABEL } from '@/lib/labels'
import { POST_PLATFORMS } from '@/types/api'
import type { PostAnalytics } from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { BarChart3, Eye, Heart, MessageCircle, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { analyticsDateParams } from './api'
import { useAnalytics, useAnalyticsMutations, useAnalyticsSummary } from './hooks'
import { analyticsFormSchema, type AnalyticsFormValues } from './schema'

export function AnalyticsPage() {
  const toast = useToast()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [contentPostId, setContentPostId] = useState('')
  const [platform, setPlatform] = useState('')
  const [editing, setEditing] = useState<PostAnalytics | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<PostAnalytics | null>(null)

  const filters = useMemo(() => {
    const dates = analyticsDateParams(from, to)
    return {
      search: search || undefined,
      from: dates.from,
      to: dates.to,
      contentPostId: contentPostId || undefined,
      platform: (platform || undefined) as import('@/types/api').PostPlatform | undefined,
    }
  }, [search, from, to, contentPostId, platform])

  const listQuery = {
    ...filters,
    page,
    limit: 20,
    sort: 'recordedAt',
    order: 'desc' as const,
  }
  const list = useAnalytics(listQuery)
  const summaryQuery = useAnalyticsSummary(filters)
  const posts = usePosts({ page: 1, limit: 100, sort: 'updatedAt', order: 'desc' })
  const mutations = useAnalyticsMutations()
  const form = useForm<AnalyticsFormValues>({
    resolver: zodResolver(analyticsFormSchema),
    defaultValues: emptyAnalytics(),
  })

  const onSearch = useCallback((value: string) => {
    setSearch(value)
    setPage(1)
  }, [])

  const rows = list.data?.data ?? []
  const totals = summaryQuery.data
  const chartItems = (totals?.viewsByDay ?? []).map((row) => ({ date: row.date, value: row.views }))
  const chartViews = chartItems.reduce((sum, item) => sum + item.value, 0)

  const openCreate = () => {
    form.reset(emptyAnalytics())
    setEditing('new')
  }

  const openEdit = (row: PostAnalytics) => {
    form.reset({
      contentPostId: row.contentPostId,
      recordedAt: toDateTimeLocal(row.recordedAt),
      views: row.views,
      likes: row.likes,
      comments: row.comments,
      shares: row.shares,
      saves: row.saves,
      clicks: row.clicks,
      orders: row.orders,
      revenue: row.revenue,
      notes: row.notes,
    })
    setEditing(row)
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      const payload = {
        recordedAt: fromDateTimeLocal(values.recordedAt ?? '') ?? undefined,
        views: values.views,
        likes: values.likes,
        comments: values.comments,
        shares: values.shares,
        saves: values.saves,
        clicks: values.clicks,
        orders: values.orders,
        revenue: values.revenue,
        notes: values.notes,
      }
      if (editing === 'new') {
        await mutations.create.mutateAsync({ contentPostId: values.contentPostId, ...payload })
        toast.success('Đã thêm số liệu')
      } else if (editing) {
        await mutations.update.mutateAsync({ id: editing.id, payload })
        toast.success('Đã cập nhật số liệu')
      }
      setEditing(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được số liệu')
    }
  })

  if ((list.isLoading && !list.data) || (summaryQuery.isLoading && !summaryQuery.data)) {
    return <LoadingState />
  }

  if ((list.isError && !list.data) || (summaryQuery.isError && !summaryQuery.data)) {
    return (
      <ErrorState
        message={
          (list.error instanceof Error ? list.error.message : null) ??
          (summaryQuery.error instanceof Error ? summaryQuery.error.message : null) ??
          'Không tải được phân tích'
        }
        onRetry={() => {
          void list.refetch()
          void summaryQuery.refetch()
        }}
      />
    )
  }

  return (
    <div>
      <PageHeader
        size="lg"
        title="Phân tích"
        description="KPI và biểu đồ theo bộ lọc. Tổng lượt xem là cộng đa nền tảng / nhiều bản ghi, không phải người xem duy nhất."
        actions={
          <Button variant="soft" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
            Thêm số liệu
          </Button>
        }
      />

      <Card>
        <CardToolbar>
          <FilterBar>
            <SearchInput value={search} onChange={onSearch} placeholder="Tìm kiếm ghi chú..." />
            <label className="block min-w-0 w-full sm:max-w-44">
              <span className="mb-1 block text-[11px] font-medium text-muted">Từ ngày</span>
              <Input
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value)
                  setPage(1)
                }}
                aria-label="Từ ngày"
              />
            </label>
            <label className="block min-w-0 w-full sm:max-w-44">
              <span className="mb-1 block text-[11px] font-medium text-muted">Đến ngày</span>
              <Input
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value)
                  setPage(1)
                }}
                aria-label="Đến ngày"
              />
            </label>
            <FilterSelect label="Nền tảng" value={platform} onChange={(event) => { setPlatform(event.target.value); setPage(1) }}>
              <option value="">Tất cả</option>
              {POST_PLATFORMS.map((item) => (
                <option key={item} value={item}>
                  {POST_PLATFORM_LABEL[item]}
                </option>
              ))}
            </FilterSelect>
            <label className="block min-w-0 w-full lg:max-w-64">
              <span className="mb-1 block text-[11px] font-medium text-muted">Bài đăng</span>
              <Select
                value={contentPostId}
                onChange={(event) => {
                  setContentPostId(event.target.value)
                  setPage(1)
                }}
                aria-label="Bài đăng"
              >
                <option value="">Tất cả bài đăng</option>
                {(posts.data?.data ?? []).map((post) => (
                  <option key={post.id} value={post.id}>
                    {post.title}
                  </option>
                ))}
              </Select>
            </label>
          </FilterBar>
        </CardToolbar>
      </Card>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          size="lg"
          label="Lượt xem (tổng đa nền tảng)"
          value={totals?.totalViews ?? 0}
          hint={`Cộng theo bản ghi · ${formatNumber(totals?.totalRecords ?? 0)} mốc · không phải reach duy nhất`}
          icon={<Eye className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="amber"
        />
        <StatCard
          size="lg"
          label="Lượt thích"
          value={totals?.totalLikes ?? 0}
          icon={<Heart className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="indigo"
        />
        <StatCard
          size="lg"
          label="Bình luận"
          value={totals?.totalComments ?? 0}
          icon={<MessageCircle className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="green"
        />
        <StatCard
          size="lg"
          label="Doanh thu"
          value={totals?.totalRevenue ?? 0}
          format={formatVnd}
          icon={<Wallet className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="orange"
        />
      </div>

      <div className="mt-4">
        <ChartCard
          title="Lượt xem theo ngày"
          description="Nhóm theo ngày UTC, không phụ thuộc trang bảng."
        >
          {chartViews > 0 ? (
            <LineChart items={chartItems} showAxes showTooltip wide />
          ) : (
            <EmptyState
              compact
              icon={<BarChart3 className="h-5 w-5" />}
              title="Chưa có lượt xem theo bộ lọc"
              description="Thêm số liệu hoặc nới bộ lọc. Biểu đồ nhóm ngày theo UTC và không bịa lượt xem."
            />
          )}
        </ChartCard>
      </div>

      <Card className="mt-4">
        {rows.length === 0 ? (
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="Chưa có số liệu"
            description="Thêm số liệu cho bài đăng đã xuất bản."
          />
        ) : (
          <DataTable
            rows={rows}
            columns={[
              { key: 'recordedAt', header: 'Thời điểm', render: (row) => formatDateTime(row.recordedAt) },
              { key: 'views', header: 'Lượt xem', render: (row) => formatAnalyticsMetric(row.views) },
              { key: 'likes', header: 'Thích', render: (row) => formatAnalyticsMetric(row.likes) },
              { key: 'comments', header: 'Bình luận', render: (row) => formatAnalyticsMetric(row.comments) },
              { key: 'shares', header: 'Chia sẻ', render: (row) => formatAnalyticsMetric(row.shares) },
              { key: 'saves', header: 'Lưu', render: (row) => formatAnalyticsMetric(row.saves) },
              { key: 'clicks', header: 'Nhấp', render: (row) => formatAnalyticsMetric(row.clicks) },
              { key: 'orders', header: 'Đơn', render: (row) => formatAnalyticsMetric(row.orders) },
              { key: 'revenue', header: 'Doanh thu', render: (row) => formatAnalyticsRevenue(row.revenue) },
              {
                key: 'actions',
                header: '',
                render: (row) => (
                  <div className="flex justify-end gap-1">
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
            page={list.data?.pagination.page ?? 1}
            totalPages={list.data?.pagination.totalPages ?? 1}
            total={list.data?.pagination.total ?? 0}
            limit={20}
            onPage={setPage}
          />
        </CardFooter>
      </Card>

      <FormDialog
        open={editing !== null}
        title={editing === 'new' ? 'Thêm số liệu' : 'Sửa số liệu'}
        onClose={() => setEditing(null)}
        onSubmit={onSubmit}
        submitting={mutations.create.isPending || mutations.update.isPending}
        wide
      >
        <div>
          <Label htmlFor="an-post">Bài đăng</Label>
          <Select id="an-post" disabled={editing !== 'new'} {...form.register('contentPostId')}>
            <option value="">Chọn bài đăng</option>
            {(posts.data?.data ?? []).map((post) => (
              <option key={post.id} value={post.id}>
                {post.title}
              </option>
            ))}
          </Select>
          <FieldError message={form.formState.errors.contentPostId?.message} />
        </div>
        <div>
          <Label htmlFor="an-time">Thời điểm</Label>
          <Controller
            name="recordedAt"
            control={form.control}
            render={({ field }) => (
              <DateTimePicker
                id="an-time"
                value={field.value ?? ''}
                onBlur={field.onBlur}
                onChange={field.onChange}
              />
            )}
          />
        </div>
        <p className="text-xs text-muted">Để trống = chưa nhập. Nhập 0 = đã nhập nhưng không có lượt/tương tác.</p>
        <div className="grid gap-4 sm:grid-cols-4">
          {(
            [
              ['views', 'Lượt xem'],
              ['likes', 'Thích'],
              ['comments', 'Bình luận'],
              ['shares', 'Chia sẻ'],
              ['saves', 'Lưu'],
              ['clicks', 'Nhấp'],
              ['orders', 'Đơn'],
              ['revenue', 'Doanh thu'],
            ] as const
          ).map(([field, label]) => (
            <div key={field}>
              <Label htmlFor={`an-${field}`}>{label}</Label>
              <Controller
                name={field}
                control={form.control}
                render={({ field: metricField }) => (
                  <Input
                    id={`an-${field}`}
                    type="number"
                    min={0}
                    value={metricField.value === null ? '' : metricField.value}
                    onBlur={metricField.onBlur}
                    onChange={(event) => {
                      const raw = event.target.value
                      metricField.onChange(raw === '' ? null : Number(raw))
                    }}
                  />
                )}
              />
            </div>
          ))}
        </div>
        <div>
          <Label htmlFor="an-notes">Ghi chú</Label>
          <Textarea id="an-notes" {...form.register('notes')} />
        </div>
      </FormDialog>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa số liệu"
        message="Xóa bản ghi phân tích này?"
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void mutations.remove
            .mutateAsync(pendingDelete.id)
            .then(() => toast.success('Đã xóa số liệu'))
            .catch((caught: unknown) => toast.error(caught instanceof Error ? caught.message : 'Không xóa được'))
        }}
      />
    </div>
  )
}

function formatAnalyticsMetric(value: number | null | undefined) {
  if (value == null) return '—'
  return formatNumber(value)
}

function formatAnalyticsRevenue(value: number | null | undefined) {
  if (value == null) return '—'
  return formatVnd(value)
}

function emptyAnalytics(): AnalyticsFormValues {
  return {
    contentPostId: '',
    recordedAt: '',
    views: null,
    likes: null,
    comments: null,
    shares: null,
    saves: null,
    clicks: null,
    orders: null,
    revenue: null,
    notes: '',
  }
}

import { ChartCard } from '@/components/ui/ChartCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { BarChart, ColumnChart, LineChart } from '@/components/ui/SimpleChart'
import { StatCard } from '@/components/ui/StatCard'
import { CalendarPlatformChip } from '@/features/calendar/CalendarPlatformChip'
import { IDEA_STATUS_LABEL, POST_PLATFORM_LABEL, POST_STATUS_LABEL } from '@/lib/labels'
import { CONTENT_PILLAR_LABELS, CONTENT_PILLARS } from '@fcs/shared'
import { formatDateTime, formatNumber } from '@/lib/format'
import { cn } from '@/lib/cn'
import type {
  AnalyticsDay,
  ContentPost,
  DashboardPublishingRow,
  IdeaStatus,
  PostPlatform,
} from '@/types/api'
import { BarChart3, CalendarDays, FileText, Lightbulb, Package } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useDashboard } from './hooks'

type PlatformFilter = 'ALL' | PostPlatform

function entries<T extends string>(record: Partial<Record<T, number>> | undefined, labels: Record<T, string>) {
  return Object.entries(record ?? {})
    .map(([key, value]) => ({
      label: labels[key as T] ?? key,
      value: Number(value ?? 0),
    }))
    .filter((item) => item.value > 0)
}

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useDashboard()
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('ALL')

  const enabledPlatforms = useMemo(
    () => data?.enabledPlatforms ?? (['TIKTOK', 'FACEBOOK_REELS', 'YOUTUBE_SHORTS'] as PostPlatform[]),
    [data?.enabledPlatforms],
  )

  const chartSeries = useMemo(() => {
    if (!data) return [] as AnalyticsDay[]
    if (platformFilter === 'ALL') return data.analyticsByDay
    return data.analyticsByDayByPlatform?.[platformFilter] ?? data.analyticsByDay
  }, [data, platformFilter])

  const chartItems = useMemo(
    () =>
      chartSeries.map((row) => ({
        date: row.date,
        value: row.hasData === false || row.views === null ? null : row.views,
      })),
    [chartSeries],
  )

  const windowViews = useMemo(
    () =>
      chartSeries.reduce(
        (total, row) => (row.hasData === false || row.views === null ? total : total + (row.views ?? 0)),
        0,
      ),
    [chartSeries],
  )

  const hasAnyChartData = chartSeries.some((row) => row.hasData !== false && row.views !== null)

  if (isLoading) return <LoadingState />
  if (isError || !data) {
    return (
      <ErrorState
        message={error instanceof Error ? error.message : 'Không tải được tổng quan'}
        onRetry={() => void refetch()}
      />
    )
  }

  const totalPosts = Object.values(data.postsByStatus).reduce((total, value) => total + (value ?? 0), 0)
  const ideaStatus = entries<IdeaStatus>(data.ideasByStatus, IDEA_STATUS_LABEL)
  const ideaContentGroups = [
    ...CONTENT_PILLARS.map((pillar) => ({
      label: CONTENT_PILLAR_LABELS[pillar],
      value: data.ideasByContentPillar?.[pillar] ?? 0,
    })),
    ...((data.ideasUnassignedContentPillar ?? 0) > 0
      ? [{ label: 'Chưa gán nhóm nội dung', value: data.ideasUnassignedContentPillar! }]
      : []),
  ]
  const publishingRows = data.publishingByPlatform ?? buildPublishingRowsFallback(data)
  const platformFilters: { id: PlatformFilter; label: string }[] = [
    { id: 'ALL', label: 'Tất cả' },
    ...enabledPlatforms.map((platform) => ({ id: platform, label: POST_PLATFORM_LABEL[platform] })),
  ]

  return (
    <div>
      <PageHeader size="lg" title="Tổng quan" description="Số liệu của tài khoản đang đăng nhập." />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          size="lg"
          label="Ý tưởng"
          value={data.totalIdeas}
          icon={<Lightbulb className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="amber"
        />
        <StatCard
          size="lg"
          label="Kịch bản"
          value={data.totalScripts}
          hint={`${data.publishedScripts} kịch bản đã xuất bản (mỗi video đếm một lần)`}
          icon={<FileText className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="indigo"
        />
        <StatCard
          size="lg"
          label="Bài đăng"
          value={totalPosts}
          hint={`${data.plannedPosts} lên lịch · ${data.publishedPosts} đã đăng (theo nền tảng)`}
          icon={<CalendarDays className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="green"
        />
        <StatCard
          size="lg"
          label="Sản phẩm"
          value={data.totalProducts}
          icon={<Package className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="orange"
        />
      </div>

      <div className="mt-6 grid items-start gap-4 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-8"
          title="Lượt xem theo ngày"
          description="14 ngày gần đây"
          action={
            platformFilters.length > 1 ? (
              <div className="flex flex-wrap justify-end gap-1">
                {platformFilters.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cn(
                      'rounded-full px-2.5 py-1 text-xs font-medium transition-colors',
                      platformFilter === item.id
                        ? 'bg-indigo-100 text-indigo-800 ring-1 ring-indigo-200'
                        : 'text-muted hover:bg-canvas hover:text-ink',
                    )}
                    onClick={() => setPlatformFilter(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null
          }
        >
          {hasAnyChartData ? (
            <>
              {data.totalViews > windowViews ? (
                <p className="mb-3 text-xs text-muted">Tổng mọi thời điểm: {formatNumber(data.totalViews)}</p>
              ) : null}
              <LineChart items={chartItems} showAxes showTooltip wide />
            </>
          ) : (
            <EmptyState
              compact
              icon={<BarChart3 className="h-5 w-5" />}
              title="Chưa có dữ liệu lượt xem trong 14 ngày"
              description={
                data.totalViews > 0
                  ? `Tổng mọi thời điểm: ${formatNumber(data.totalViews)} lượt xem. Thêm snapshot mới ở Phân tích.`
                  : 'Thêm số liệu bài đăng ở trang Phân tích khi có dữ liệu thật.'
              }
              action={
                <Link to="/analytics" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">
                  Mở phân tích
                </Link>
              }
            />
          )}
        </ChartCard>

        <ChartCard className="xl:col-span-4" title="Phân bố ý tưởng" description="Theo trạng thái">
          {ideaStatus.length > 0 ? (
            <ColumnChart items={ideaStatus} valueLabel="ý tưởng" />
          ) : (
            <EmptyState
              compact
              icon={<Lightbulb className="h-5 w-5" />}
              title="Chưa có ý tưởng"
              description="Tạo ý tưởng để xem phân bố trạng thái."
              action={
                <Link to="/ideas" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">
                  Mở chủ đề
                </Link>
              }
            />
          )}
        </ChartCard>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <ChartCard title="Nhóm nội dung" description="Cùng nhóm và thứ tự như trang Chủ đề — kể cả nhóm chưa có ý tưởng">
          <BarChart items={ideaContentGroups} />
        </ChartCard>

        <ChartCard title="Xuất bản" description="Theo nền tảng đang bật trong Cài đặt">
          {publishingRows.length > 0 ? (
            <PublishingTable rows={publishingRows} />
          ) : (
            <EmptyState
              compact
              icon={<CalendarDays className="h-5 w-5" />}
              title="Chưa bật nền tảng xuất bản"
              description="Bật TikTok, Facebook hoặc YouTube trong Cài đặt kênh."
              action={
                <Link to="/settings" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">
                  Mở cài đặt
                </Link>
              }
            />
          )}
        </ChartCard>
      </div>

      <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
        <PostList title="Bài đăng sắp tới" posts={data.upcomingPosts} empty="Chưa có bài đăng sắp tới." />
        <PostList title="Bài đăng gần đây" posts={data.recentPosts} empty="Chưa có bài đăng gần đây." />
      </div>
    </div>
  )
}

function buildPublishingRowsFallback(data: {
  publishedPostsByPlatform?: Partial<Record<PostPlatform, number>>
  readyNotPublishedByPlatform?: Partial<Record<PostPlatform, number>>
}): DashboardPublishingRow[] {
  const platforms: PostPlatform[] = ['TIKTOK', 'FACEBOOK_REELS', 'YOUTUBE_SHORTS']
  return platforms.map((platform) => ({
    platform,
    published: data.publishedPostsByPlatform?.[platform] ?? 0,
    scheduled: 0,
    readyNotPublished: data.readyNotPublishedByPlatform?.[platform] ?? 0,
  }))
}

function PublishingTable({ rows }: { rows: DashboardPublishingRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[280px] text-left text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-muted">
            <th className="py-2 pr-3 font-medium">Nền tảng</th>
            <th className="px-2 py-2 text-right font-medium">Đã đăng</th>
            <th className="px-2 py-2 text-right font-medium">Lên lịch</th>
            <th className="py-2 pl-2 text-right font-medium">Chưa đăng</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.platform} className="border-b border-line last:border-0">
              <td className="py-2.5 pr-3">
                <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                  <CalendarPlatformChip platform={row.platform} />
                  {POST_PLATFORM_LABEL[row.platform]}
                </span>
              </td>
              <td className="px-2 py-2.5 text-right font-semibold text-ink">{formatNumber(row.published)}</td>
              <td className="px-2 py-2.5 text-right font-semibold text-ink">{formatNumber(row.scheduled)}</td>
              <td className="py-2.5 pl-2 text-right font-semibold text-ink">{formatNumber(row.readyNotPublished)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] leading-snug text-muted">
        Chưa đăng: video render sẵn sàng, chưa publish và chưa có lịch trên nền tảng.
      </p>
    </div>
  )
}

function postDisplayWhen(post: ContentPost): string {
  if (post.status === 'PUBLISHED' && post.publishedAt) return formatDateTime(post.publishedAt)
  if (post.scheduledAt) return formatDateTime(post.scheduledAt)
  if (post.status === 'PUBLISHED') return 'Đã đăng'
  return 'Chưa có ngày'
}

function PostList({
  title,
  posts,
  empty,
}: {
  title: string
  posts: ContentPost[]
  empty: string
}) {
  return (
    <ChartCard
      title={title}
      action={
        <Link to="/calendar" className="text-sm font-medium text-indigo-700 hover:text-indigo-800">
          Xem lịch
        </Link>
      }
    >
      {posts.length === 0 ? (
        <EmptyState
          compact
          icon={<CalendarDays className="h-5 w-5" />}
          title={empty}
          description="Tạo bài đăng trên lịch để theo dõi tại đây."
        />
      ) : (
        <ul className="divide-y divide-line">
          {posts.map((post) => (
            <li key={post.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0 flex-1">
                <div className="mb-0.5 flex flex-wrap items-center gap-1.5">
                  <CalendarPlatformChip platform={post.platform} />
                  <StatusBadge value={post.status} label={POST_STATUS_LABEL[post.status]} />
                </div>
                <p className="truncate text-sm font-medium text-ink">{post.title}</p>
                <p className="text-xs text-muted">{postDisplayWhen(post)}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  )
}
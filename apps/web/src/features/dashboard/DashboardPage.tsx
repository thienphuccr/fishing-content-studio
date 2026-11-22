import { ChartCard } from '@/components/ui/ChartCard'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { ColumnChart, LineChart } from '@/components/ui/SimpleChart'
import { StatCard } from '@/components/ui/StatCard'
import {
  IDEA_CATEGORY_LABEL,
  IDEA_STATUS_LABEL,
  POST_PLATFORM_LABEL,
  POST_STATUS_LABEL,
  PRODUCT_STATUS_LABEL,
  SCRIPT_STATUS_LABEL,
} from '@/lib/labels'
import { formatDateTime, formatNumber } from '@/lib/format'
import type {
  IdeaCategory,
  IdeaStatus,
  PostPlatform,
  PostStatus,
  ProductStatus,
  ScriptStatus,
} from '@/types/api'
import { BarChart3, CalendarDays, FileText, Lightbulb, Package } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useDashboard } from './hooks'

const DOT_COLORS = ['#4778F5', '#111936', '#16A34A', '#D97706', '#7C3AED', '#0284C7', '#DC2626']

function entries<T extends string>(record: Partial<Record<T, number>> | undefined, labels: Record<T, string>) {
  return Object.entries(record ?? {})
    .map(([key, value]) => ({
      label: labels[key as T] ?? key,
      value: Number(value ?? 0),
    }))
    .filter((item) => item.value > 0)
}

function sum(items: { value: number }[]) {
  return items.reduce((total, item) => total + item.value, 0)
}

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch } = useDashboard()

  if (isLoading) return <LoadingState />
  if (isError || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tải được tổng quan'} onRetry={() => void refetch()} />
  }

  const totalPosts = Object.values(data.postsByStatus).reduce((total, value) => total + (value ?? 0), 0)
  const windowViews = data.analyticsByDay.reduce((total, row) => total + row.views, 0)
  const ideaStatus = entries<IdeaStatus>(data.ideasByStatus, IDEA_STATUS_LABEL)
  const ideaCategories = entries<IdeaCategory>(data.ideasByCategory, IDEA_CATEGORY_LABEL)
  const scriptStatus = entries<ScriptStatus>(data.scriptsByStatus, SCRIPT_STATUS_LABEL)
  const postStatus = entries<PostStatus>(data.postsByStatus, POST_STATUS_LABEL)
  const platforms = entries<PostPlatform>(data.postsByPlatform, POST_PLATFORM_LABEL)
  const productStatus = entries<ProductStatus>(data.productsByStatus, PRODUCT_STATUS_LABEL)
  const publishGroups = [
    { title: 'Trạng thái bài đăng', items: postStatus, total: sum(postStatus) },
    { title: 'Nền tảng', items: platforms, total: sum(platforms) },
    { title: 'Kịch bản', items: scriptStatus, total: sum(scriptStatus) },
    { title: 'Sản phẩm', items: productStatus, total: sum(productStatus) },
  ].filter((group) => group.items.length > 0)

  return (
    <div>
      <PageHeader
        size="lg"
        title="Tổng quan"
        description="Số liệu của tài khoản đang đăng nhập."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard size="lg" label="Ý tưởng" value={data.totalIdeas} icon={<Lightbulb className="h-7 w-7 text-white" strokeWidth={2.25} />} tone="amber" />
        <StatCard
          size="lg"
          label="Kịch bản"
          value={data.totalScripts}
          hint={`${data.publishedScripts} đã đăng TikTok (thủ công)`}
          icon={<FileText className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="indigo"
        />
        <StatCard
          size="lg"
          label="Bài đăng"
          value={totalPosts}
          hint={`${data.plannedPosts} lên lịch · ${data.publishedPosts} đã đăng`}
          icon={<CalendarDays className="h-7 w-7 text-white" strokeWidth={2.25} />}
          tone="green"
        />
        <StatCard size="lg" label="Sản phẩm" value={data.totalProducts} icon={<Package className="h-7 w-7 text-white" strokeWidth={2.25} />} tone="orange" />
      </div>

      <div className="mt-6 grid items-start gap-4 xl:grid-cols-12">
        <ChartCard
          className="xl:col-span-7"
          title="Lượt xem theo ngày"
          description="14 ngày gần đây"
        >
          {windowViews > 0 ? (
            <>
              {data.totalViews > windowViews ? (
                <p className="mb-3 text-xs text-muted">Tổng mọi thời điểm: {formatNumber(data.totalViews)}</p>
              ) : null}
              <LineChart
                items={data.analyticsByDay.map((row) => ({ date: row.date, value: row.views }))}
                showAxes
                showTooltip
              />
            </>
          ) : (
            <EmptyState
              compact
              icon={<BarChart3 className="h-5 w-5" />}
              title="Chưa có lượt xem trong 14 ngày"
              description={
                data.totalViews > 0
                  ? `Tổng mọi thời điểm: ${formatNumber(data.totalViews)} lượt xem. Thêm số liệu mới ở Phân tích.`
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

        <ChartCard className="xl:col-span-5" title="Phân bố ý tưởng" description="Theo trạng thái">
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
        <ChartCard title="Danh mục ý tưởng">
          {ideaCategories.length > 0 ? (
            <ColumnChart items={ideaCategories} valueLabel="ý tưởng" />
          ) : (
            <EmptyState
              compact
              icon={<Lightbulb className="h-5 w-5" />}
              title="Chưa có danh mục"
              description="Khi có ý tưởng, phân bố danh mục sẽ hiện ở đây."
            />
          )}
        </ChartCard>

        <ChartCard title="Xuất bản">
          {publishGroups.length > 0 ? (
            <div className="grid gap-6 sm:grid-cols-2">
              {publishGroups.map((group) => (
                <CountGroup key={group.title} title={group.title} items={group.items} total={group.total} />
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              icon={<CalendarDays className="h-5 w-5" />}
              title="Chưa có dữ liệu xuất bản"
              description="Kịch bản, bài đăng và nền tảng sẽ hiện khi bạn tạo nội dung."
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

function CountGroup({
  title,
  items,
  total,
}: {
  title: string
  items: { label: string; value: number }[]
  total: number
}) {
  return (
    <div>
      <h3 className="mb-3 text-[13px] font-semibold text-ink">{title}</h3>
      <ul className="space-y-2.5">
        {items.map((item, index) => (
          <li key={item.label} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: DOT_COLORS[index % DOT_COLORS.length] }}
              />
              <span className="truncate text-sm text-ink">{item.label}</span>
            </span>
            <span className="flex shrink-0 items-baseline gap-1.5">
              <span className="text-sm font-semibold text-ink">{formatNumber(item.value)}</span>
              {total > 0 ? (
                <span className="text-xs text-muted">{Math.round((item.value / total) * 100)}%</span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function PostList({
  title,
  posts,
  empty,
}: {
  title: string
  posts: { id: string; title: string; status: PostStatus; scheduledAt: string | null }[]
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
        <EmptyState compact icon={<CalendarDays className="h-5 w-5" />} title={empty} description="Tạo bài đăng trên lịch để theo dõi tại đây." />
      ) : (
        <ul className="divide-y divide-line">
          {posts.map((post) => (
            <li key={post.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-ink">{post.title}</p>
                <p className="text-xs text-muted">{post.scheduledAt ? formatDateTime(post.scheduledAt) : 'Chưa lên lịch'}</p>
              </div>
              <StatusBadge value={post.status} label={POST_STATUS_LABEL[post.status]} />
            </li>
          ))}
        </ul>
      )}
    </ChartCard>
  )
}

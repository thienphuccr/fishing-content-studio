import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { CalendarPlatformChip } from '@/features/calendar/CalendarPlatformChip'
import { cn } from '@/lib/cn'
import { getScriptPublishing, type ScriptPlatformPost } from '@/features/publishing/api'
import { formatDateTime } from '@/lib/format'
import { POST_PLATFORM_LABEL } from '@/lib/labels'
import { isValidHttpUrl, PUBLISHING_STUDIO_URL, publishingStatusLabel } from '@fcs/shared'
import type { PostPlatform } from '@/types/api'
import { useQuery } from '@tanstack/react-query'
import { ExternalLink } from 'lucide-react'
import { forwardRef, useImperativeHandle, useState } from 'react'
import { useScript } from './hooks'
import { ScriptPlatformPublishDialog } from './ScriptPlatformPublishDialog'

const STUDIO_LABEL: Record<PostPlatform, string> = {
  TIKTOK: 'Mở TikTok Studio',
  FACEBOOK_REELS: 'Mở Meta Business Suite',
  YOUTUBE_SHORTS: 'Mở YouTube Studio',
}

export type ScriptPublishingSectionRef = {
  openPlatformModal: (platform: PostPlatform) => void
}

export const ScriptPublishingSection = forwardRef<ScriptPublishingSectionRef, { scriptId: string }>(
  function ScriptPublishingSection({ scriptId }, ref) {
    const { data: script } = useScript(scriptId)
    const { data, isLoading, isError, refetch } = useQuery({
      queryKey: ['script-publishing', scriptId],
      queryFn: () => getScriptPublishing(scriptId),
    })
    const [platformModalOpen, setPlatformModalOpen] = useState(false)
    const [initialPlatform, setInitialPlatform] = useState<PostPlatform>('TIKTOK')

    useImperativeHandle(ref, () => ({
      openPlatformModal: (platform: PostPlatform) => {
        setInitialPlatform(platform)
        setPlatformModalOpen(true)
      },
    }))

    const openPlatformEdit = (platform: PostPlatform) => {
      setInitialPlatform(platform)
      setPlatformModalOpen(true)
    }

    if (isLoading) return <p className="text-sm text-muted">Đang tải quản lý xuất bản…</p>
    if (isError) {
      return (
        <p className="text-sm text-red-700">
          Không tải được xuất bản đa nền tảng.{' '}
          <button type="button" className="underline" onClick={() => void refetch()}>
            Thử lại
          </button>
        </p>
      )
    }

    const platforms = data?.platforms ?? []

    return (
      <section className="space-y-3">
        <header>
          <h3 className="text-sm font-semibold text-ink">Quản lý xuất bản</h3>
          <p className="text-xs text-muted">
            Trạng thái, lịch và link theo từng nền tảng (cùng file video). Nội dung caption ở card Nội dung đăng chung bên dưới.
          </p>
        </header>

        {platforms.length === 0 ? (
          <p className="text-sm text-muted">Chưa bật nền tảng nào trong Cài đặt kênh.</p>
        ) : (
          <Card className="w-full divide-y divide-line p-0">
            {platforms.map(({ platform, post }) => (
              <PlatformRow
                key={platform}
                platform={platform}
                post={post}
                onUpdate={() => openPlatformEdit(platform)}
              />
            ))}
          </Card>
        )}

        {script ? (
          <ScriptPlatformPublishDialog
            open={platformModalOpen}
            scriptId={scriptId}
            scriptStatus={script.status}
            publishInfo={script.publishInfo}
            initialPlatform={initialPlatform}
            onClose={() => setPlatformModalOpen(false)}
          />
        ) : null}
      </section>
    )
  },
)

const PUBLISHING_BADGE_TONE: Record<'success' | 'info' | 'neutral' | 'danger', string> = {
  neutral: 'bg-canvas text-muted ring-1 ring-line',
  success: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200',
  info: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
  danger: 'bg-red-50 text-red-700 ring-1 ring-red-200',
}

function publishingBadgeTone(post: ScriptPlatformPost): keyof typeof PUBLISHING_BADGE_TONE {
  if (post.status === 'PUBLISHED') return 'success'
  if (post.status === 'FAILED') return 'danger'
  if (post.scheduledAt && post.status !== 'PUBLISHED') return 'info'
  return 'neutral'
}

export function PublishingStatusBadge({ post, label }: { post: ScriptPlatformPost; label: string }) {
  const tone = publishingBadgeTone(post)
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold',
        PUBLISHING_BADGE_TONE[tone],
      )}
      title={label}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current opacity-90" aria-hidden />
      {label}
    </span>
  )
}

function PlatformRow({
  platform,
  post,
  onUpdate,
}: {
  platform: PostPlatform
  post: ScriptPlatformPost
  onUpdate: () => void
}) {
  const statusLabel = publishingStatusLabel(post)
  const studioUrl = PUBLISHING_STUDIO_URL[platform as keyof typeof PUBLISHING_STUDIO_URL]
  const showScheduled = Boolean(post.scheduledAt)
  const showPublished = Boolean(post.publishedAt)

  return (
    <div className="flex flex-col gap-2 px-3 py-3 sm:px-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <CalendarPlatformChip platform={platform} className="shrink-0" />
        <span className="min-w-0 truncate text-sm font-semibold text-ink">{POST_PLATFORM_LABEL[platform]}</span>
        <PublishingStatusBadge post={post} label={statusLabel} />
      </div>

      {showScheduled || showPublished ? (
        <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted">
          {showScheduled ? (
            <span className="whitespace-nowrap">Lên lịch: {formatDateTime(post.scheduledAt!)}</span>
          ) : null}
          {showPublished ? (
            <span className="whitespace-nowrap">Đã đăng: {formatDateTime(post.publishedAt!)}</span>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <a href={studioUrl} target="_blank" rel="noreferrer" className="inline-flex shrink-0">
          <Button size="sm" variant="outline" type="button" className="h-9">
            {STUDIO_LABEL[platform]}
          </Button>
        </a>
        {isValidHttpUrl(post.postUrl) ? (
          <a href={post.postUrl} target="_blank" rel="noreferrer" className="inline-flex shrink-0">
            <Button
              size="sm"
              variant="ghost"
              className="h-9"
              icon={<ExternalLink className="h-3.5 w-3.5" />}
            >
              Mở bài
            </Button>
          </a>
        ) : null}
        <Button size="sm" variant="secondary" className="h-9 shrink-0" onClick={onUpdate}>
          Cập nhật
        </Button>
      </div>
    </div>
  )
}
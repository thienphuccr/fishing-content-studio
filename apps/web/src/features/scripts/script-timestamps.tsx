import { formatDateTimeVn } from '@/lib/format'
import type { ScriptPublishInfo, ScriptStatus } from '@/types/api'
import { TikTokUrlLink } from './TikTokUrlLink'

/** Giải thích trên UI: publishedAt lấy từ ContentPost khi mark-published thủ công. */
export const SCRIPT_PUBLISH_TIME_TOOLTIP =
  'Thời điểm bạn xác nhận đã đăng trên TikTok (nhập khi đánh dấu đã đăng), không phải giờ render video hay cập nhật kịch bản.'

export function ScriptTimestampLine({
  label,
  iso,
  title,
}: {
  label: string
  iso: string | null | undefined
  title?: string
}) {
  const when = formatDateTimeVn(iso)
  if (!when) return null
  return (
    <span className="text-sm text-muted" title={title}>
      <span className="text-slate-600">{label}</span> {when}
    </span>
  )
}

const listTimeClass = 'whitespace-nowrap text-xs font-normal text-slate-500 tabular-nums'

export function ScriptListTimeCell({ iso, title }: { iso: string; title?: string }) {
  const when = formatDateTimeVn(iso)
  if (!when) return <span className="text-xs text-slate-400">—</span>
  return (
    <time className={listTimeClass} dateTime={iso} title={title}>
      {when}
    </time>
  )
}

export function ScriptListTikTokPublishedCell({
  status,
  publishInfo,
}: {
  status: ScriptStatus
  publishInfo?: ScriptPublishInfo | null
}) {
  if (status !== 'PUBLISHED') {
    return <span className={`${listTimeClass} text-slate-400`}>Chưa đăng</span>
  }
  const when = formatDateTimeVn(publishInfo?.publishedAt)
  if (!when) {
    return (
      <span className="block min-w-0 leading-tight">
        <span
          className="text-xs font-normal text-amber-800"
          title="Kịch bản đã PUBLISHED nhưng chưa có publishedAt trên bài TikTok"
        >
          Đã xác nhận (chưa có giờ)
        </span>
        <span className="mt-0.5 block">
          <TikTokUrlLink url={publishInfo?.tiktokUrl} />
        </span>
      </span>
    )
  }
  return (
    <span className="block min-w-0 leading-tight">
      <time className={listTimeClass} dateTime={publishInfo!.publishedAt!} title={SCRIPT_PUBLISH_TIME_TOOLTIP}>
        {when}
      </time>
      <span className="mt-0.5 block text-[10px] leading-none text-slate-400">Xác nhận đã đăng</span>
      <span className="mt-0.5 block">
        <TikTokUrlLink url={publishInfo?.tiktokUrl} />
      </span>
    </span>
  )
}
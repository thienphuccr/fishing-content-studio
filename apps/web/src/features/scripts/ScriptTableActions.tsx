import { Eye, Pencil, Trash2 } from 'lucide-react'
import { scriptVideoStatusLabel, scriptVideoViewPath } from './script-video-link'
import {
  scriptActionDeleteClass,
  scriptActionEditClass,
  scriptActionViewClass,
  scriptVideoBadgeClass,
} from './script-table-styles'
import type { Script } from '@/types/api'

type Props = {
  row: Pick<Script, 'id' | 'videoCount' | 'linkedVideoId'>
  onViewVideo: (path: string) => void
  onEdit: () => void
  onDelete: () => void
}

export function ScriptTableActions({ row, onViewVideo, onEdit, onDelete }: Props) {
  const videoCount = row.videoCount ?? 0
  const statusLabel = scriptVideoStatusLabel(videoCount)
  const viewPath = scriptVideoViewPath({
    id: row.id,
    videoCount,
    linkedVideoId: row.linkedVideoId,
  })

  return (
    <div className="flex max-w-[20rem] flex-nowrap items-center justify-end gap-1.5 sm:max-w-none">
      {videoCount > 0 ? (
        <span className={scriptVideoBadgeClass} title={statusLabel}>
          {statusLabel}
        </span>
      ) : (
        <span className="hidden shrink-0 text-[11px] text-slate-400 sm:inline" title={statusLabel}>
          {statusLabel}
        </span>
      )}
      {viewPath ? (
        <button
          type="button"
          className={scriptActionViewClass}
          aria-label="Xem video liên kết"
          title="Xem video"
          onClick={() => onViewVideo(viewPath)}
        >
          <Eye className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden />
          <span className="hidden sm:inline">Xem video</span>
          <span className="sm:hidden">Xem</span>
        </button>
      ) : null}
      <button type="button" className={scriptActionEditClass} aria-label="Sửa kịch bản" title="Sửa" onClick={onEdit}>
        <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="hidden sm:inline">Sửa</span>
      </button>
      <button type="button" className={scriptActionDeleteClass} aria-label="Xóa kịch bản" title="Xóa" onClick={onDelete}>
        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="hidden sm:inline">Xóa</span>
      </button>
    </div>
  )
}
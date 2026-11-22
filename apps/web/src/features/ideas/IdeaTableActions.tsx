import { Eye, Pencil, Sparkles, Trash2 } from 'lucide-react'
import {
  ideaActionDeleteClass,
  ideaActionEditClass,
  ideaActionGenerateClass,
  ideaActionViewClass,
  ideaScriptBadgeClass,
} from './idea-table-styles'
import { ideaScriptStatusLabel, ideaScriptViewPath } from './idea-script-link'
import type { Idea } from '@/types/api'

type Props = {
  row: Idea
  generating: boolean
  generateDisabled: boolean
  onGenerate: () => void
  onView: () => void
  onEdit: () => void
  onDelete: () => void
}

export function IdeaTableActions({
  row,
  generating,
  generateDisabled,
  onGenerate,
  onView,
  onEdit,
  onDelete,
}: Props) {
  const scriptCount = row.scriptCount ?? 0
  const statusLabel = ideaScriptStatusLabel(scriptCount)
  const viewPath = ideaScriptViewPath({
    id: row.id,
    scriptCount,
    linkedScriptId: row.linkedScriptId,
  })

  return (
    <div className="flex max-w-[22rem] flex-wrap items-center justify-end gap-1.5 sm:max-w-none">
      {statusLabel ? (
        <span className={ideaScriptBadgeClass} title={statusLabel}>
          {statusLabel}
        </span>
      ) : null}
      {scriptCount === 0 ? (
        <button
          type="button"
          className={ideaActionGenerateClass}
          disabled={generateDisabled}
          aria-label="Tạo kịch bản AI từ ý tưởng này"
          title="Tạo kịch bản AI"
          onClick={onGenerate}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-blue-700" aria-hidden />
          <span className="hidden sm:inline">{generating ? 'Đang tạo...' : 'Tạo kịch bản AI'}</span>
          <span className="sm:hidden">{generating ? '…' : 'Tạo AI'}</span>
        </button>
      ) : viewPath ? (
        <button
          type="button"
          className={ideaActionViewClass}
          aria-label="Xem kịch bản liên kết"
          title="Xem kịch bản"
          onClick={onView}
        >
          <Eye className="h-3.5 w-3.5 shrink-0 text-indigo-800" aria-hidden />
          <span className="hidden sm:inline">Xem kịch bản</span>
          <span className="sm:hidden">Xem</span>
        </button>
      ) : null}
      <button
        type="button"
        className={ideaActionEditClass}
        aria-label="Sửa ý tưởng"
        title="Sửa"
        onClick={onEdit}
      >
        <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="hidden sm:inline">Sửa</span>
      </button>
      <button
        type="button"
        className={ideaActionDeleteClass}
        aria-label="Xóa ý tưởng"
        title="Xóa"
        onClick={onDelete}
      >
        <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        <span className="hidden sm:inline">Xóa</span>
      </button>
    </div>
  )
}
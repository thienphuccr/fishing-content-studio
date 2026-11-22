import { Button } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { FormDialog } from '@/components/ui/FormDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { Pagination } from '@/components/ui/Pagination'
import { SearchInput } from '@/components/ui/SearchInput'
import { formatDurationFromMs } from '@/lib/format'
import type { ScriptScene } from '@/types/api'
import { Film, Link as LinkIcon, Unlink } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { useFootage } from '../video/hooks'

type Props = {
  open: boolean
  scene: ScriptScene
  onClose: () => void
  onAssign: (footageId: string) => Promise<void>
  onClear: () => Promise<void>
  busy: boolean
}

export function SceneFootageDialog({ open, scene, onClose, onAssign, onClear, busy }: Props) {
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(scene.footageAssetId)

  const footage = useFootage({
    page,
    limit: 10,
    search,
    sort: 'createdAt',
    order: 'desc',
  })

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedId) return
    await onAssign(selectedId)
  }

  return (
    <FormDialog
      open={open}
      title={`Clip cho cảnh #${scene.sceneOrder}`}
      onClose={onClose}
      onSubmit={onSubmit}
      submitting={busy}
      submitLabel="Gán clip"
      submitDisabled={!selectedId || selectedId === scene.footageAssetId}
      wide
    >
      <p className="text-sm text-muted">
        {scene.footage?.originalName ? (
          <>
            Đang gán: <span className="font-medium text-ink">{scene.footage.originalName}</span>
          </>
        ) : (
          'Chưa chọn clip'
        )}
      </p>

      <div className="flex flex-wrap gap-2">
        {scene.footageAssetId ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={busy}
            icon={<Unlink className="h-4 w-4" />}
            onClick={() => void onClear()}
          >
            Bỏ gán
          </Button>
        ) : null}
        <Link to="/video">
          <Button type="button" variant="outline" size="sm" icon={<LinkIcon className="h-4 w-4" />}>
            Tải clip ở Video
          </Button>
        </Link>
      </div>

      <SearchInput
        value={search}
        onChange={(value) => {
          setSearch(value)
          setPage(1)
        }}
        placeholder="Tìm theo tên file…"
      />

      {footage.isLoading ? <LoadingState /> : null}
      {footage.isError ? (
        <ErrorState message={footage.error instanceof Error ? footage.error.message : 'Không tải thư viện clip'} />
      ) : null}

      {footage.data && footage.data.data.length === 0 ? (
        <EmptyState title="Chưa có clip" description="Tải clip câu cá ở trang Video rồi quay lại gán." />
      ) : null}

      {footage.data && footage.data.data.length > 0 ? (
        <div className="max-h-64 overflow-y-auto rounded-[12px] border border-line">
          <ul className="divide-y divide-line text-sm">
            {footage.data.data.map((clip) => {
              const active = selectedId === clip.id
              return (
                <li key={clip.id}>
                  <button
                    type="button"
                    className={`flex w-full items-center gap-3 px-3 py-3 text-left transition hover:bg-canvas ${
                      active ? 'bg-canvas' : ''
                    }`}
                    onClick={() => setSelectedId(clip.id)}
                  >
                    <Film className="h-4 w-4 shrink-0 text-muted" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-ink">{clip.originalName}</p>
                      <p className="text-xs text-muted">
                        {clip.format ? `${clip.format.toUpperCase()} · ` : ''}
                        {formatDurationFromMs(clip.durationMs)}
                      </p>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {footage.data && footage.data.pagination.total > footage.data.pagination.limit ? (
        <Pagination
          page={footage.data.pagination.page}
          total={footage.data.pagination.total}
          limit={footage.data.pagination.limit}
          totalPages={footage.data.pagination.totalPages}
          onPage={setPage}
        />
      ) : null}
    </FormDialog>
  )
}
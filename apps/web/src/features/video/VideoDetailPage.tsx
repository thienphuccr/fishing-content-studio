import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { ErrorState } from '@/components/ui/ErrorState'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { cn } from '@/lib/cn'
import { formatDateTime, formatDurationLabel } from '@/lib/format'
import { ScriptPublishSummary } from '@/features/scripts/ScriptPublishSummary'
import { videoTransitionPresetLabel } from '@/features/scripts/video-transition-preset-labels'
import { VIDEO_JOB_STATUS_LABEL } from '@/lib/labels'
import { useToast } from '@/components/ui/Toast'
import { ArrowLeft, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { videoJobCanDelete } from './video-job-delete'
import { videoJobDisplayTitle } from './video-job-label'
import { fetchVideoOutputBlob } from './api'
import { useVideoJob, useVideoJobMutations } from './hooks'

export function VideoDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, isLoading, isError, error, refetch } = useVideoJob(id)
  const jobMutations = useVideoJobMutations()
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [playerError, setPlayerError] = useState('')
  const [outputSeconds, setOutputSeconds] = useState<number | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => {
    if (!id || data?.status !== 'PREVIEW_READY') return
    let objectUrl = ''
    let cancelled = false
    void fetchVideoOutputBlob(id)
      .then((blob) => {
        if (cancelled) return
        objectUrl = URL.createObjectURL(blob)
        setBlobUrl(objectUrl)
        setPlayerError('')
      })
      .catch((caught) => {
        if (cancelled) return
        setPlayerError(caught instanceof Error ? caught.message : 'Không tải được file MP4.')
      })
    return () => {
      cancelled = true
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id, data?.status, data?.updatedAt])

  if (!id) return <ErrorState message="Thiếu mã video job" />
  if (isLoading) return <LoadingState />
  if (isError || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tìm thấy video job'} onRetry={() => void refetch()} />
  }

  const processing = data.status === 'QUEUED' || data.status === 'SYNTHESIZING' || data.status === 'RENDERING'
  const sourceName =
    data.renderKind === 'SCRIPT_IMAGES'
      ? data.script?.title || 'Kịch bản (ảnh Fake)'
      : data.footage?.originalName || 'Clip nguồn'
  const durationLabel =
    outputSeconds != null
      ? formatDurationLabel(outputSeconds)
      : data.footage?.durationMs
        ? formatDurationLabel(data.footage.durationMs / 1000)
        : '—'

  return (
    <div className="space-y-4">
      <PageHeader
        title="Chi tiết video"
        description="Xem trước MP4 dọc 1080×1920, giọng đọc và phụ đề nếu có lời thoại."
        actions={
          <div className="flex flex-wrap gap-2">
            {data && videoJobCanDelete(data.status) ? (
              <Button
                variant="outline"
                icon={<Trash2 className="h-4 w-4" />}
                onClick={() => setConfirmDelete(true)}
              >
                Xóa video
              </Button>
            ) : null}
            <Link to="/video">
              <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>
                Danh sách
              </Button>
            </Link>
          </div>
        }
      />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className="video-player-shell mx-auto shrink-0 lg:mx-0">
          <Card>
            <div className="video-player-frame">
              {blobUrl ? (
                <video
                  src={blobUrl}
                  controls
                  playsInline
                  preload="metadata"
                  onLoadedMetadata={(event) => {
                    const duration = event.currentTarget.duration
                    if (Number.isFinite(duration)) setOutputSeconds(duration)
                  }}
                />
              ) : (
                <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white/80">
                  {data.status === 'SYNTHESIZING'
                    ? 'Đang tạo giọng nữ HoaiMy...'
                    : processing
                      ? 'Đang dựng video 1080×1920...'
                      : data.status === 'FAILED'
                        ? 'Render thất bại. Xem lỗi bên phải.'
                        : playerError || 'Đang tải file MP4...'}
                </div>
              )}
            </div>
          </Card>
        </div>
        <Card className="min-w-0 flex-1">
          <CardBody className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-ink">Trạng thái</p>
              <StatusBadge value={data.status} label={VIDEO_JOB_STATUS_LABEL[data.status]} />
            </div>
            <Info label="Thời lượng" value={durationLabel} />
            <Info label="Tạo lúc" value={formatDateTime(data.createdAt)} />
            {data.renderKind === 'SCRIPT_IMAGES' ? (
              <Info label="Hiệu ứng video" value={videoTransitionPresetLabel(data.transitionPreset)} />
            ) : null}
            <Info label="Clip nguồn" value={sourceName} truncate />
            {data.script?.id ? (
              <ButtonRowLink label="Kịch bản nguồn" to={`/scripts/${data.script.id}`} text={data.script.title} />
            ) : (
              <Info label="Kịch bản nguồn" value="—" />
            )}
            {data.script ? (
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">Đăng TikTok (kịch bản)</p>
                <div className="mt-1">
                  <ScriptPublishSummary
                    variant="detail"
                    status={data.script.status}
                    publishInfo={data.script.publishInfo}
                  />
                </div>
              </div>
            ) : null}
            {data.script?.idea?.id ? (
              <ButtonRowLink label="Chủ đề gốc" to="/ideas" text={data.script.idea.title} />
            ) : data.script?.ideaId ? (
              <Info label="Chủ đề gốc" value="Chủ đề không còn hoặc đã tách liên kết" />
            ) : (
              <Info label="Chủ đề gốc" value="—" />
            )}
            {data.footage?.width ? (
              <Info label="Độ phân giải nguồn" value={`${data.footage.width}×${data.footage.height}`} />
            ) : null}
            {data.narration?.trim() ? (
              <>
                <Info label="Lời thoại" value={data.narration} />
                <Info label="Giọng đọc" value={data.voiceName || 'vi-VN-HoaiMyNeural'} truncate />
                <Info
                  label="Thời lượng audio"
                  value={
                    data.audioDurationMs > 0 ? formatDurationLabel(data.audioDurationMs / 1000) : '—'
                  }
                />
              </>
            ) : (
              <Info label="Chữ mẫu" value={data.overlayText} truncate />
            )}
            {playerError ? <p className="text-sm text-[#DC2626]">{playerError}</p> : null}
            {data.status === 'FAILED' && data.lastError ? (
              <div className="break-words rounded-[12px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {data.lastError}
              </div>
            ) : null}
            {processing ? <p className="text-sm text-muted">Trang này tự làm mới khi job còn đang xử lý.</p> : null}
          </CardBody>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Xóa video?"
        message={`Xóa “${videoJobDisplayTitle(data)}” khỏi Video Studio? File MP4 riêng của job sẽ bị xóa; kịch bản, chủ đề và clip gốc giữ nguyên.`}
        confirmLabel="Xóa"
        danger
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => {
          void (async () => {
            if (!id) return
            try {
              await jobMutations.remove.mutateAsync(id)
              toast.success('Đã xóa video.')
              navigate('/video')
            } catch (caught) {
              toast.error(caught instanceof Error ? caught.message : 'Không xóa được video')
            }
          })()
        }}
      />
    </div>
  )
}

function ButtonRowLink({ label, to, text }: { label: string; to: string; text: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <Link to={to} className="mt-1 inline-block truncate text-sm font-medium text-indigo-700 hover:text-indigo-800 hover:underline" title={text}>
        {text}
      </Link>
    </div>
  )
}

function Info({ label, value, truncate }: { label: string; value: string; truncate?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p
        className={cn('mt-1 text-sm text-ink', truncate ? 'overflow-hidden' : 'break-words')}
        style={truncate ? { textOverflow: 'ellipsis', whiteSpace: 'nowrap' } : undefined}
        title={value}
      >
        {value}
      </p>
    </div>
  )
}


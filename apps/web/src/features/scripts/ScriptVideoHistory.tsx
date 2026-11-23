import { Button } from '@/components/ui/Button'
import { LoadingState } from '@/components/ui/LoadingState'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { videoTransitionPresetLabel } from '@/features/scripts/video-transition-preset-labels'
import { listVideoJobs, fetchVideoOutputBlob } from '@/features/video/api'
import { formatDate } from '@/lib/format'
import { VIDEO_JOB_STATUS_LABEL } from '@/lib/labels'
import { scriptVideoDownloadName } from '@fcs/shared'
import type { VideoJob, VideoJobStatus } from '@/types/api'
import { Download, Play } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'

type Props = {
  scriptId: string
  scriptTitle: string
}

const READY: VideoJobStatus = 'PREVIEW_READY'

export function ScriptVideoHistory({ scriptId, scriptTitle }: Props) {
  const [previewJobId, setPreviewJobId] = useState<string | null>(null)
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  const jobsQuery = useQuery({
    queryKey: ['script-video-jobs', scriptId],
    queryFn: () =>
      listVideoJobs({ scriptId, limit: 30, page: 1, sort: 'createdAt', order: 'desc' }),
  })

  const jobs = jobsQuery.data?.data ?? []

  const versionByJobId = useMemo(() => {
    const asc = [...jobs].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
    )
    const map = new Map<string, number>()
    asc.forEach((job, index) => map.set(job.id, index + 1))
    return map
  }, [jobs])

  const loadPreview = async (job: VideoJob) => {
    if (job.status !== READY) return
    setLoadingPreview(true)
    setPreviewJobId(job.id)
    setBlobUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev)
      return null
    })
    try {
      const blob = await fetchVideoOutputBlob(job.id)
      const url = URL.createObjectURL(blob)
      setBlobUrl(url)
    } finally {
      setLoadingPreview(false)
    }
  }

  const downloadJob = async (job: VideoJob) => {
    if (job.status !== READY) return
    const version = versionByJobId.get(job.id) ?? 1
    const name = scriptVideoDownloadName(scriptTitle, version)
    const blob = await fetchVideoOutputBlob(job.id)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    URL.revokeObjectURL(url)
  }

  if (jobsQuery.isLoading) return <LoadingState label="Đang tải lịch sử video..." />

  return (
    <section className="ui-surface p-3 sm:p-4">
      <h3 className="text-sm font-semibold text-ink">Video đã dựng</h3>
      <p className="mt-0.5 text-xs text-muted">
        Mỗi lần render tạo một VideoJob riêng — MP4 lưu theo job ID, không ghi đè bản cũ.
      </p>
      {jobs.length === 0 ? (
        <p className="mt-2 rounded-md border border-dashed border-line px-3 py-2 text-sm text-muted">
          Chưa có video — dùng «Dựng video từ ảnh» ở sidebar.
        </p>
      ) : (
        <ul className="mt-2 max-h-64 divide-y divide-line overflow-y-auto">
          {jobs.map((job) => {
            const version = versionByJobId.get(job.id) ?? 1
            const durationSec =
              job.scriptRenderMeta?.totalDurationMs != null
                ? Math.round(job.scriptRenderMeta.totalDurationMs / 1000)
                : job.audioDurationMs > 0
                  ? Math.round(job.audioDurationMs / 1000)
                  : null
            return (
              <li key={job.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="font-medium text-ink">Lần {version}</span>
                <StatusBadge value={job.status} label={VIDEO_JOB_STATUS_LABEL[job.status]} />
                <span className="text-xs text-muted">{formatDate(job.createdAt)}</span>
                {durationSec != null ? <span className="text-xs text-muted">{durationSec}s</span> : null}
                <span className="text-xs text-muted" title="Preset hiệu ứng khi render">
                  {videoTransitionPresetLabel(job.transitionPreset)}
                </span>
                {job.status === 'FAILED' && job.lastError ? (
                  <span className="text-xs text-red-800" title={job.lastError}>
                    Lỗi render
                  </span>
                ) : null}
                <div className="ml-auto flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={job.status !== READY || loadingPreview}
                    onClick={() => void loadPreview(job)}
                    icon={<Play className="h-3.5 w-3.5" />}
                  >
                    Xem
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={job.status !== READY}
                    onClick={() => void downloadJob(job)}
                    icon={<Download className="h-3.5 w-3.5" />}
                  >
                    Tải
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {previewJobId && blobUrl ? (
        <div className="mt-3 space-y-1">
          <p className="text-xs text-muted">
            Hiệu ứng đã dùng:{' '}
            <span className="font-medium text-ink">
              {videoTransitionPresetLabel(jobs.find((j) => j.id === previewJobId)?.transitionPreset)}
            </span>
          </p>
          <video key={previewJobId} className="max-h-64 w-full rounded-md border border-line" src={blobUrl} controls />
        </div>
      ) : null}
    </section>
  )
}
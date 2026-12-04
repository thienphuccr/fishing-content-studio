import { Button } from '@/components/ui/Button'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { fetchVideoOutputBlob } from '@/features/video/api'
import { useVideoJob } from '@/features/video/hooks'
import { VIDEO_JOB_STATUS_LABEL } from '@/lib/labels'
import type { ScriptScene, VideoJobStatus } from '@/types/api'
import { Clapperboard, Download, ExternalLink } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { renderReadinessMessage, sceneHasRenderAsset } from '@fcs/shared'
import {
  VIDEO_TRANSITION_PRESET_OPTIONS,
  renderScriptVideo,
  videoTransitionPresetLabel,
  type VideoTransitionPresetChoice,
} from './api'

type Props = {
  scriptId: string
  scenes: ScriptScene[]
  activeJobId: string | null
  onJobId: (id: string | null) => void
  onError: (message: string) => void
  onSuccess: (message: string) => void
}

export function ScriptRenderPanel({ scriptId, scenes, activeJobId, onJobId, onError, onSuccess }: Props) {
  const queryClient = useQueryClient()
  const [busy, setBusy] = useState(false)
  const [showSubtitles, setShowSubtitles] = useState(false)
  const [transitionPreset, setTransitionPreset] = useState<VideoTransitionPresetChoice>('gentle')
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const jobQuery = useVideoJob(activeJobId ?? undefined)
  const job = jobQuery.data

  const readiness = useMemo(() => {
    if (!scenes.length) return { ok: false, reason: 'Cần ít nhất một cảnh.', silentSceneOrders: [] as number[] }
    const missingMsg = renderReadinessMessage(scenes)
    if (missingMsg) {
      return { ok: false, reason: missingMsg, silentSceneOrders: [] }
    }
    if (!scenes.every((scene) => sceneHasRenderAsset(scene))) {
      return { ok: false, reason: 'Một hoặc nhiều cảnh chưa có tài nguyên render.', silentSceneOrders: [] }
    }
    const bad = scenes.find((scene) => !Number.isFinite(scene.duration) || scene.duration < 1)
    if (bad) {
      return {
        ok: false,
        reason: `Cảnh ${bad.sceneOrder}: duration phải ≥ 1 giây (API lưu giây, không phải ms).`,
        silentSceneOrders: [],
      }
    }
    return { ok: true, reason: '', silentSceneOrders: scenes.filter((s) => !s.narration.trim()).map((s) => s.sceneOrder) }
  }, [scenes])

  useEffect(() => {
    if (!job || job.status !== 'PREVIEW_READY' || !activeJobId) {
      setBlobUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev)
        return null
      })
      return
    }
    let objectUrl: string | null = null
    void fetchVideoOutputBlob(activeJobId)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob)
        setBlobUrl(objectUrl)
      })
      .catch(() => onError('Không tải được video đã render.'))
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [activeJobId, job?.status, job, onError])

  useEffect(() => {
    if (job?.status === 'PREVIEW_READY') {
      void queryClient.invalidateQueries({ queryKey: ['scripts'] })
      void queryClient.invalidateQueries({ queryKey: ['video-jobs'] })
    }
  }, [job?.status, queryClient])

  const startRender = async () => {
    if (!readiness.ok) {
      onError(readiness.reason)
      return
    }
    setBusy(true)
    try {
      const created = await renderScriptVideo(scriptId, { showSubtitles, transitionPreset })
      onJobId(created.id)
      onSuccess('Đã tạo job render ảnh (Fake). Worker sẽ xử lý — không báo xong trước khi FFmpeg hoàn tất.')
      void jobQuery.refetch()
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : 'Không tạo được job render.')
    } finally {
      setBusy(false)
    }
  }

  const processing = job && ['QUEUED', 'SYNTHESIZING', 'RENDERING'].includes(job.status)
  const statusHint =
    job?.status === 'SYNTHESIZING'
      ? 'Đang tổng hợp giọng (TTS) từng cảnh…'
      : job?.status === 'RENDERING'
        ? job.showSubtitles !== false
          ? 'Đang render FFmpeg (video + phụ đề)…'
          : 'Đang render FFmpeg (video + giọng đọc)…'
        : null

  return (
    <div className="ui-surface p-3 text-sm sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium text-ink">Dựng video</p>
        <Button
          size="sm"
          icon={<Clapperboard className="h-4 w-4" />}
          onClick={() => void startRender()}
          disabled={!readiness.ok || busy || Boolean(processing)}
        >
          {busy ? 'Đang tạo job...' : processing ? 'Đang render...' : 'Dựng video'}
        </Button>
      </div>
      <label className="mt-2 flex cursor-pointer items-center gap-2 text-ink">
        <input
          type="checkbox"
          className="h-4 w-4 rounded border-line"
          checked={showSubtitles}
          disabled={Boolean(processing) || busy}
          onChange={(event) => setShowSubtitles(event.target.checked)}
        />
        Hiển thị phụ đề
      </label>
      <label className="mt-2 flex flex-wrap items-center gap-2 text-ink">
        <span className="text-muted">Hiệu ứng video</span>
        <select
          className="min-w-[12rem] rounded-md border border-line bg-canvas px-2 py-1 text-sm text-ink"
          value={transitionPreset}
          disabled={Boolean(processing) || busy}
          onChange={(event) => setTransitionPreset(event.target.value as VideoTransitionPresetChoice)}
        >
          {VIDEO_TRANSITION_PRESET_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-1 text-muted">
        Một preset cho toàn bộ video (mặc định Nhẹ nhàng). TTS giọng nữ vi-VN; thời lượng giữ theo từng cảnh. Nhạc
        nền chung (nếu cấu hình file) phát xuyên suốt — không phụ thuộc cảnh ảnh hay MP4.
      </p>
      {!readiness.ok ? <p className="mt-2 text-amber-800">{readiness.reason}</p> : null}
      {readiness.ok && readiness.silentSceneOrders?.length ? (
        <p className="mt-2 text-sm text-muted">
          Cảnh {readiness.silentSceneOrders.join(', ')} không có lời thoại — sẽ im lặng trong video.
        </p>
      ) : null}
      {job ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <StatusBadge value={job.status as VideoJobStatus} label={VIDEO_JOB_STATUS_LABEL[job.status]} />
          <Link to={`/video/${job.id}`} className="text-sm text-ink underline underline-offset-2">
            <ExternalLink className="mr-1 inline h-3.5 w-3.5" />
            Mở job video
          </Link>
          {statusHint ? <span className="text-sm text-muted">{statusHint}</span> : null}
          {job.scriptRenderMeta?.extendedScenes?.length ? (
            <span className="text-sm text-amber-800">
              Đã kéo dài cảnh {job.scriptRenderMeta.extendedScenes.join(', ')} theo lời thoại.
            </span>
          ) : null}
          {job.status === 'FAILED' ? <span className="text-sm text-red-700">{job.lastError}</span> : null}
        </div>
      ) : null}
      {job?.status === 'PREVIEW_READY' && blobUrl ? (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted">
            Hiệu ứng đã dùng:{' '}
            <span className="font-medium text-ink">{videoTransitionPresetLabel(job.transitionPreset)}</span>
          </p>
          <video src={blobUrl} className="max-h-80 w-full rounded-md border border-line" controls playsInline />
          <a href={blobUrl} download={`script-${scriptId.slice(0, 8)}.mp4`} className="inline-flex">
            <Button type="button" variant="outline" size="sm" icon={<Download className="h-4 w-4" />}>
              Tải MP4
            </Button>
          </a>
        </div>
      ) : null}
    </div>
  )
}
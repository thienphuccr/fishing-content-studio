import { Button } from '@/components/ui/Button'
import { formatDurationFromMs } from '@/lib/format'
import type { ScriptScene, SceneRenderMediaKind } from '@/types/api'
import { Film, Image as ImageIcon, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useFootagePreviewUrl } from './useFootagePreviewUrl'

type Props = {
  scene: ScriptScene
  disabled?: boolean
  busy?: boolean
  onSetMediaKind: (kind: SceneRenderMediaKind) => Promise<void>
  onUploadFootage: (file: File) => Promise<void>
  onClearFootage: () => Promise<void>
  onOpenLibrary: () => void
  onToggleKeepFootageAudio: (enabled: boolean) => Promise<void>
  onFootageAudioVolumeChange: (percent: number) => Promise<void>
}

export function SceneSceneMediaControls({
  scene,
  disabled,
  busy,
  onSetMediaKind,
  onUploadFootage,
  onClearFootage,
  onOpenLibrary,
  onToggleKeepFootageAudio,
  onFootageAudioVolumeChange,
}: Props) {
  const volumePercent = scene.footageAudioVolumePercent ?? 20
  const [volumeDraft, setVolumeDraft] = useState(volumePercent)
  useEffect(() => {
    setVolumeDraft(volumePercent)
  }, [volumePercent, scene.id])
  const kind = scene.renderMediaKind ?? 'IMAGE'
  const { previewUrl, failed } = useFootagePreviewUrl(kind === 'VIDEO' ? scene.footage?.id : null)

  const audioMetaReady = scene.footage?.audioMetaProbed === true
  const footageHasAudio = audioMetaReady ? Boolean(scene.footage?.hasAudioStream) : null
  const probingAudio = scene.footage != null && scene.footage.audioMetaProbed === false
  const audioCheckboxDisabled = disabled || busy || probingAudio || footageHasAudio === false

  return (
    <div
      className="mt-1.5 w-full rounded-md border border-line/80 bg-canvas/40 px-2 py-1.5 text-[11px]"
      onPointerDown={(e) => e.stopPropagation()}
      onDragStart={(e) => e.stopPropagation()}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted">Tài nguyên render:</span>
        <select
          className="rounded border border-line bg-white px-1.5 py-0.5 text-[11px] text-ink"
          value={kind}
          disabled={disabled || busy}
          onChange={(e) => void onSetMediaKind(e.target.value as SceneRenderMediaKind)}
        >
          <option value="IMAGE">Hình ảnh</option>
          <option value="VIDEO">Video MP4</option>
        </select>
        {kind === 'VIDEO' ? (
          <>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 px-2 text-[10px]"
              disabled={disabled || busy}
              icon={<Upload className="h-3 w-3" />}
            >
              <label className="cursor-pointer">
                Upload MP4
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,.mp4,.mov,.mkv,.webm"
                  className="sr-only"
                  disabled={disabled || busy}
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file) void onUploadFootage(file)
                  }}
                />
              </label>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-[10px]"
              disabled={disabled || busy}
              onClick={onOpenLibrary}
            >
              Thư viện clip
            </Button>
            {scene.footageAssetId ? (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[10px] text-red-700"
                disabled={disabled || busy}
                icon={<Trash2 className="h-3 w-3" />}
                onClick={() => void onClearFootage()}
              >
                Bỏ clip
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
      {kind === 'VIDEO' ? (
        <div className="mt-1.5 flex flex-wrap items-start gap-2">
          {previewUrl ? (
            <video
              key={previewUrl}
              src={previewUrl}
              className="aspect-[9/16] max-h-52 w-auto min-w-[7rem] max-w-[9rem] rounded border border-line bg-black object-contain"
              playsInline
              controls
              preload="metadata"
              controlsList="nodownload"
            />
          ) : (
            <div className="flex aspect-[9/16] h-36 w-[7rem] items-center justify-center rounded border border-dashed border-line text-center text-[10px] text-muted">
              <span>
                <Film className="mx-auto mb-1 h-4 w-4" />
                {failed ? 'Không phát được clip' : scene.footage?.id ? 'Đang tải video…' : 'Chưa có MP4'}
              </span>
            </div>
          )}
          <div className="min-w-0 flex-1 text-[10px] leading-snug text-muted">
            {scene.footage ? (
              <>
                <p className="truncate font-medium text-ink">{scene.footage.originalName}</p>
                <p>
                  {scene.footage.width}×{scene.footage.height} · {formatDurationFromMs(scene.footage.durationMs)}
                  {scene.footage.format ? ` · ${scene.footage.format.toUpperCase()}` : ''}
                </p>
                <p className="text-emerald-800">Sẵn sàng render (không Ken Burns).</p>
                {probingAudio ? (
                  <p className="mt-1 text-[10px] text-muted">Đang kiểm tra âm thanh clip…</p>
                ) : footageHasAudio === false ? (
                  <p className="mt-1 text-[10px] text-amber-800">Video nguồn không có âm thanh.</p>
                ) : (
                  <>
                    <label className="mt-1.5 flex cursor-pointer items-center gap-1.5 text-[10px] text-ink">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 rounded border-line"
                        checked={scene.keepFootageAudio ?? false}
                        disabled={audioCheckboxDisabled}
                        onChange={(e) => void onToggleKeepFootageAudio(e.target.checked)}
                      />
                      Giữ âm thanh gốc
                    </label>
                  </>
                )}
                {scene.keepFootageAudio && footageHasAudio ? (
                  <label className="mt-1 flex flex-col gap-0.5 text-[10px] text-ink">
                    <span className="text-muted">
                      Âm lượng clip: <span className="font-medium text-ink">{volumeDraft}%</span>
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={volumeDraft}
                      disabled={disabled || busy}
                      className="w-full max-w-[12rem]"
                      onChange={(e) => setVolumeDraft(Number(e.target.value))}
                      onPointerUp={() => void onFootageAudioVolumeChange(volumeDraft)}
                      onKeyUp={() => void onFootageAudioVolumeChange(volumeDraft)}
                    />
                  </label>
                ) : null}
              </>
            ) : (
              <p>Chưa có MP4 — upload hoặc chọn từ thư viện.</p>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-1 text-[10px] text-muted">
          <ImageIcon className="mr-0.5 inline h-3 w-3" />
          Dùng ảnh đã chọn (Tạo ảnh / Upload ảnh).
        </p>
      )}
    </div>
  )
}
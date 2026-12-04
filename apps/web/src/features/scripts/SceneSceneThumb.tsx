import type { ScriptScene } from '@/types/api'
import { sceneUsesVideoForRender } from '@fcs/shared'
import { Film } from 'lucide-react'
import { SceneGeneratedImagePreview } from './SceneGeneratedImagePreview'
import { useFootagePreviewUrl } from './useFootagePreviewUrl'

type Props = {
  scene: ScriptScene
  alt: string
  className?: string
}

export function SceneSceneThumb({ scene, alt, className }: Props) {
  const usesVideo = sceneUsesVideoForRender(scene)
  const footageId = usesVideo ? scene.footage?.id : null
  const { previewUrl, failed } = useFootagePreviewUrl(footageId)

  if (!usesVideo && scene.generatedImage) {
    return (
      <SceneGeneratedImagePreview imageId={scene.generatedImage.id} alt={alt} className={className ?? 'h-full w-full object-cover'} />
    )
  }

  if (usesVideo && previewUrl) {
    return (
      <video
        src={previewUrl}
        className={className ?? 'h-full w-full object-cover'}
        muted
        playsInline
        preload="metadata"
        aria-label={alt}
      />
    )
  }

  const label = usesVideo
    ? failed
      ? 'Lỗi clip'
      : footageId
        ? 'Đang tải…'
        : 'Chưa có MP4'
    : 'Chưa có ảnh'

  return (
    <span className={`flex h-full flex-col items-center justify-center gap-0.5 px-0.5 text-center text-[9px] leading-tight text-muted ${className ?? ''}`}>
      {usesVideo ? <Film className="h-3 w-3 shrink-0" aria-hidden /> : null}
      {label}
    </span>
  )
}
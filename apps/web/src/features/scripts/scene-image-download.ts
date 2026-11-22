import type { SceneGeneratedImage } from '@/types/api'
import { fetchGeneratedImageBlob } from './api'

export function sceneImageFileName(sceneOrder: number, image: SceneGeneratedImage, slotIndex: number) {
  const scene = String(sceneOrder).padStart(2, '0')
  const slot = String(slotIndex + 1).padStart(2, '0')
  const ext = image.mimeType.includes('jpeg') || image.mimeType.includes('jpg') ? 'jpg' : 'png'
  return `scene_${scene}_image_${slot}.${ext}`
}

export async function downloadSceneImage(
  sceneOrder: number,
  image: SceneGeneratedImage,
  slotIndex: number,
) {
  const blob = await fetchGeneratedImageBlob(image.id)
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = sceneImageFileName(sceneOrder, image, slotIndex)
  link.click()
  URL.revokeObjectURL(url)
}
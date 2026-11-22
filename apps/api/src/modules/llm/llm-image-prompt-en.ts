import type { LlmSceneVisualFields } from './llm.types'

export const IMAGE_PROMPT_EN_MIN = 80
export const IMAGE_PROMPT_EN_MAX = 1800

const FLUX_NO_TEXT_SUFFIX =
  'Photorealistic vertical 9:16. Documentary photography. No readable text, logos, or watermarks.'

/** Gợi ý cho Fake LLM / test — không thay Gemini thật. */
export function composeImagePromptEnFromVisual(fields: LlmSceneVisualFields, sceneIndex: number): string {
  const chunks = [
    'Photorealistic vertical 9:16 documentary photograph.',
    fields.subject,
    fields.action,
    fields.location,
    fields.timeLighting,
    fields.camera,
    fields.equipment ? `Equipment: ${fields.equipment}.` : '',
    'Realistic Vietnamese fishing environment.',
    `Distinct camera angle for scene ${sceneIndex + 1}.`,
    'No text, captions, or logos on the image.',
  ]
  return chunks.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
}

export function assertImagePromptEn(value: string, sceneLabel = 'Cảnh'): string {
  const trimmed = value.trim()
  if (trimmed.length < IMAGE_PROMPT_EN_MIN) {
    throw new Error(`${sceneLabel}: imagePromptEn quá ngắn (cần ≥${IMAGE_PROMPT_EN_MIN} ký tự).`)
  }
  if (trimmed.length > IMAGE_PROMPT_EN_MAX) {
    throw new Error(`${sceneLabel}: imagePromptEn vượt ${IMAGE_PROMPT_EN_MAX} ký tự.`)
  }
  if (!/[A-Za-z]/.test(trimmed)) {
    throw new Error(`${sceneLabel}: imagePromptEn phải là tiếng Anh.`)
  }
  if (/#\w+/u.test(trimmed)) {
    throw new Error(`${sceneLabel}: imagePromptEn không được chứa hashtag.`)
  }
  return trimmed
}

export function buildCloudflarePromptFromImagePromptEn(imagePromptEn: string): string {
  const core = assertImagePromptEn(imagePromptEn)
  const merged = `${core} ${FLUX_NO_TEXT_SUFFIX}`.replace(/\s+/g, ' ').trim()
  if (merged.length <= 2048) return merged
  return merged.slice(0, 2048)
}

export const GEMINI_IMAGE_HINTS =
  'Photorealistic Vietnamese fishing documentary. Natural lighting and realistic water physics. Accurate fishing equipment and environment. Visually distinct scene composition. No text, subtitles, watermarks or logos.'

export function buildGeminiImagePromptFromEn(imagePromptEn: string): string {
  const core = assertImagePromptEn(imagePromptEn)
  const merged = `${core} ${GEMINI_IMAGE_HINTS}`.replace(/\s+/g, ' ').trim()
  if (merged.length <= 2048) return merged
  return merged.slice(0, 2048)
}
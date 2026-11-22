export const IMAGE_ADAPTER = Symbol('IMAGE_ADAPTER')

export const DEFAULT_IMAGE_WIDTH = 1080
export const DEFAULT_IMAGE_HEIGHT = 1920

export const IMAGE_MAX_GENERATIONS_PER_SCENE = 5
export const IMAGE_MAX_PER_SCRIPT_PER_DAY = 20

const DEFAULT_IMAGE_TIMEOUT_MS = 120_000

export interface ImageGenerateInput {
  prompt: string
  width?: number
  height?: number
  /** Increments on regenerate for a distinct fake gradient. */
  variant?: number
}

export interface ImageGenerateOutput {
  buffer: Buffer
  mimeType: 'image/png'
  width: number
  height: number
}

export interface ImageGenerationAdapter {
  generate(input: ImageGenerateInput): Promise<ImageGenerateOutput>
}

export function imageProvider() {
  return (process.env.IMAGE_PROVIDER || 'fake').trim().toLowerCase()
}

export function imageTimeoutMs() {
  const raw = Number(process.env.IMAGE_TIMEOUT_MS)
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_IMAGE_TIMEOUT_MS
}
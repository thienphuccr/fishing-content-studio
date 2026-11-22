import {
  DEFAULT_IMAGE_HEIGHT,
  DEFAULT_IMAGE_WIDTH,
  imageTimeoutMs,
  type ImageGenerateInput,
  type ImageGenerateOutput,
  type ImageGenerationAdapter,
} from './image.types'
import { jpegToPortraitPng } from './image-postprocess'

export const CLOUDFLARE_FLUX_SCHNELL = '@cf/black-forest-labs/flux-1-schnell'

const CLOUDFLARE_API_BASE = 'https://api.cloudflare.com/client/v4'

/** Official shape: .../accounts/{account_id}/ai/run/@cf/.../model — do not encode `/` in the model path. */
/** flux-1-schnell REST schema: `prompt` (required), `steps` (optional, max 8). No `seed` on Workers AI HTTP. */
export function clampCloudflareFluxSteps(stepsRaw?: number) {
  const fromEnv = Number(process.env.CLOUDFLARE_FLUX_STEPS)
  const fallback = Number.isFinite(fromEnv) && fromEnv > 0 ? fromEnv : 4
  const value = Number.isFinite(stepsRaw) && stepsRaw! > 0 ? stepsRaw! : fallback
  return Math.min(8, Math.max(1, Math.round(value)))
}

export function buildCloudflareFluxSchnellRequestBody(prompt: string, steps?: number) {
  const trimmed = prompt.trim()
  if (!trimmed) throw new Error('Prompt tạo ảnh trống.')
  if (trimmed.length > 2048) {
    throw new Error('Prompt vượt 2048 ký tự (giới hạn flux-1-schnell).')
  }
  const stepsValue = clampCloudflareFluxSteps(steps)
  return { prompt: trimmed, steps: stepsValue } as const
}

export function buildCloudflareWorkersAiRunUrl(accountId: string, model = CLOUDFLARE_FLUX_SCHNELL): string {
  const id = accountId.trim()
  if (!id) throw new Error('CLOUDFLARE_ACCOUNT_ID trống.')
  if (!model.startsWith('@cf/') || model.includes('..')) {
    throw new Error('Model Workers AI không hợp lệ.')
  }
  return `${CLOUDFLARE_API_BASE}/accounts/${encodeURIComponent(id)}/ai/run/${model}`
}

export type CloudflareImageGenerateResult = {
  imageBase64: string
}

export type CloudflareImageClient = {
  generate(input: {
    prompt: string
    steps: number
    signal?: AbortSignal
  }): Promise<CloudflareImageGenerateResult>
}

export class CloudflareImageAdapter implements ImageGenerationAdapter {
  constructor(
    private readonly client?: CloudflareImageClient,
    private readonly postprocess = jpegToPortraitPng,
  ) {}

  async generate(input: ImageGenerateInput): Promise<ImageGenerateOutput> {
    if (!this.client && process.env.VITEST && process.env.CLOUDFLARE_ALLOW_IMAGE !== '1') {
      throw new Error('Không gọi Cloudflare Workers AI trong automated tests.')
    }

    const prompt = input.prompt.trim()
    if (!prompt) throw new Error('Prompt tạo ảnh trống.')

    const width = input.width ?? DEFAULT_IMAGE_WIDTH
    const height = input.height ?? DEFAULT_IMAGE_HEIGHT
    const steps = clampCloudflareFluxSteps()

    let client = this.client
    if (!client) {
      const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim()
      const token = process.env.CLOUDFLARE_API_TOKEN?.trim()
      if (!accountId || !token) {
        throw new Error('Thiếu CLOUDFLARE_ACCOUNT_ID hoặc CLOUDFLARE_API_TOKEN. Không gọi Cloudflare.')
      }
      client = createDefaultClient(accountId, token)
    }
    let raw: CloudflareImageGenerateResult
    try {
      raw = await client.generate({ prompt, steps, signal: AbortSignal.timeout(imageTimeoutMs()) })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (/aborted|timeout/i.test(message)) {
        throw new Error(`Cloudflare tạo ảnh quá thời gian (${imageTimeoutMs()}ms). Không fallback provider khác.`)
      }
      throw new Error(`Cloudflare Workers AI thất bại: ${message}`)
    }

    const jpeg = decodeBase64Image(raw.imageBase64)
    const png = await this.postprocess(jpeg, width, height, imageTimeoutMs())

    if (png.length < 32) {
      throw new Error('Cloudflare không trả ảnh dùng được. Không fallback Fake.')
    }

    return { buffer: png, mimeType: 'image/png', width, height }
  }
}

function createDefaultClient(accountId: string, token: string): CloudflareImageClient {
  const url = buildCloudflareWorkersAiRunUrl(accountId)
  return {
    async generate({ prompt, steps, signal }) {
      const payload = buildCloudflareFluxSchnellRequestBody(prompt, steps)
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      })
      const text = await response.text()
      let body: unknown
      try {
        body = text ? JSON.parse(text) : {}
      } catch {
        throw new Error(`Phản hồi không phải JSON (HTTP ${response.status}).`)
      }
      if (!response.ok) {
        const detail = formatCloudflareErrors(body) || text.slice(0, 240)
        if (response.status === 401 || response.status === 403) {
          throw new Error(`Cloudflare từ chối xác thực (${response.status}). Kiểm tra API Token.`)
        }
        if (response.status === 400) {
          throw new Error(
            `Cloudflare HTTP 400: ${detail || 'Yêu cầu không hợp lệ.'} Kiểm tra Account ID và model path.`,
          )
        }
        if (response.status === 429 || /quota|neuron|limit/i.test(detail)) {
          throw new Error(`Cloudflare hết quota hoặc rate limit. Không bật billing tự động. ${detail}`)
        }
        throw new Error(`Cloudflare HTTP ${response.status}: ${detail}`)
      }
      const imageBase64 = extractImageBase64(body)
      if (!imageBase64) {
        throw new Error('Cloudflare không trả trường image (base64).')
      }
      return { imageBase64 }
    },
  }
}

function extractImageBase64(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const record = body as Record<string, unknown>
  if (record.success === false) {
    throw new Error(formatCloudflareErrors(body) || 'Cloudflare success=false.')
  }
  const result = record.result
  if (result && typeof result === 'object') {
    const image = (result as Record<string, unknown>).image
    if (typeof image === 'string' && image.length > 32) return image
  }
  const image = record.image
  if (typeof image === 'string' && image.length > 32) return image
  return null
}

function formatCloudflareErrors(body: unknown) {
  if (!body || typeof body !== 'object') return ''
  const errors = (body as { errors?: Array<{ message?: string; code?: number }> }).errors
  if (!errors?.length) return ''
  return errors.map((e) => e.message || String(e.code)).filter(Boolean).join('; ')
}

function decodeBase64Image(value: string) {
  const trimmed = value.replace(/^data:image\/\w+;base64,/, '').trim()
  try {
    return Buffer.from(trimmed, 'base64')
  } catch {
    throw new Error('Base64 ảnh Cloudflare không hợp lệ.')
  }
}

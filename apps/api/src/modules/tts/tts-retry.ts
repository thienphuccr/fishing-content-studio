import { EDGE_TTS_MAX_RETRY_COUNT } from './tts.types'

export const EDGE_QUOTA_BACKOFF_MS = [5_000, 15_000, 45_000] as const
export const EDGE_TTS_MAX_ATTEMPTS = EDGE_TTS_MAX_RETRY_COUNT + 1

export const EDGE_TTS_QUOTA_USER_MESSAGE =
  'Edge TTS đang giới hạn tần suất (429). Đã thử tối đa 3 lần — vui lòng đợi vài phút rồi dựng video lại.'

export function isAuthTtsError(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  return (
    message.includes('401') ||
    message.includes('403') ||
    message.includes('unauthorized') ||
    message.includes('forbidden') ||
    message.includes('invalid key') ||
    message.includes('subscription') ||
    message.includes('authentication') ||
    message.includes('thiếu azure_speech')
  )
}

/** Lỗi quota Edge / rate-limit có thể hồi phục sau backoff — không match "refused" chung chung. */
export function isEdgeQuotaTtsError(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  if (message.includes('resourceexhausted')) return true
  if (message.includes('no free synthesizer')) return true
  if (message.includes('too many requests')) return true
  if (message.includes('rate limit') || message.includes('rate-limit')) return true
  if (/\b429\b/.test(message)) return true
  if (message.includes('quota') && (message.includes('exceed') || message.includes('exhaust'))) return true
  return false
}

export function isRetryableTtsError(error: unknown) {
  if (isAuthTtsError(error)) return false
  if (isEdgeQuotaTtsError(error)) return true
  const code =
    error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
  if (code === 'NETWORK' || code === 'TIMEOUT' || code === 'HANDSHAKE') return true
  if (code === 'NO_AUDIO' || code === 'INVALID_OPTION' || code === 'VOICES') return false
  if (code === 'REFUSED') return false
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  if (message.includes('wordboundary') || message.includes('không trả audio')) return false
  return (
    message.includes('timeout') ||
    message.includes('thời gian') ||
    message.includes('econnreset') ||
    message.includes('enotfound') ||
    message.includes('network') ||
    message.includes('handshake') ||
    message.includes('temporarily') ||
    message.includes('503') ||
    message.includes('502')
  )
}

export function ttsQuotaBackoffMs(failedAttempt: number) {
  const index = Math.max(0, Math.min(failedAttempt - 1, EDGE_QUOTA_BACKOFF_MS.length - 1))
  return EDGE_QUOTA_BACKOFF_MS[index]!
}

export function ttsRetryAfterMs(error: unknown): number | null {
  if (error && typeof error === 'object') {
    const record = error as Record<string, unknown>
    if (typeof record.retryAfterMs === 'number' && record.retryAfterMs > 0) {
      return Math.min(Math.round(record.retryAfterMs), 120_000)
    }
    const response = record.response
    if (response && typeof response === 'object') {
      const headers = (response as { headers?: Record<string, string> }).headers
      const header = headers?.['retry-after'] ?? headers?.['Retry-After']
      const fromHeader = parseRetryAfterHeader(header)
      if (fromHeader !== null) return fromHeader
    }
  }
  const message = error instanceof Error ? error.message : String(error)
  const match = /retry-after[:\s]+(\d+)/i.exec(message)
  if (match) return Math.min(Number(match[1]) * 1000, 120_000)
  return null
}

function parseRetryAfterHeader(value: string | undefined) {
  if (!value?.trim()) return null
  const seconds = Number(value.trim())
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 120_000)
  return null
}

export function edgeTtsQuotaBackoffMs(error: unknown, failedAttempt: number) {
  return ttsRetryAfterMs(error) ?? ttsQuotaBackoffMs(failedAttempt)
}

export function isEdgeQuotaTtsExhausted(error: unknown) {
  return isEdgeQuotaTtsError(error)
}

export function formatEdgeTtsQuotaError(error: unknown, sceneLabel?: string) {
  if (!isEdgeQuotaTtsError(error)) {
    const message = error instanceof Error ? error.message : String(error)
    return sceneLabel ? new Error(`${sceneLabel}: ${message}`) : new Error(message)
  }
  const prefix = sceneLabel ? `${sceneLabel} ` : ''
  return new Error(`${prefix}${EDGE_TTS_QUOTA_USER_MESSAGE}`)
}

export type TtsRetryOptions = {
  retries: number
  timeoutMs: number
  sleep?: (ms: number) => Promise<void>
}

export async function withTtsRetry<T>(run: () => Promise<T>, options: TtsRetryOptions) {
  const sleep = options.sleep ?? delay
  let lastError: unknown
  const attempts = options.retries + 1
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await withTimeout(run(), options.timeoutMs)
    } catch (error) {
      lastError = error
      const retry = attempt < attempts && isRetryableTtsError(error)
      if (!retry) throw error
      if (isEdgeQuotaTtsError(error)) {
        await sleep(edgeTtsQuotaBackoffMs(error, attempt))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('TTS thất bại.')
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('TTS quá thời gian.')), timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function delay(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}
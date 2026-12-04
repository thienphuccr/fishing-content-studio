import { ApiError } from '@google/genai'
import { readLlmProviderStatus } from './llm-error'
import { llmTimeoutMs } from './llm.types'

const RETRYABLE_HTTP = new Set([429, 500, 502, 503, 504])

const NON_RETRYABLE_HTTP = new Set([400, 401, 403])

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms))
}

function isTransientNetworkMessage(message: string) {
  return /(econnreset|etimedout|enotfound|network|fetch failed|socket hang up|quá thời gian)/i.test(
    message,
  )
}

export function isRetryableGeminiError(error: unknown): boolean {
  const status = readLlmProviderStatus(error)
  if (status != null) {
    if (NON_RETRYABLE_HTTP.has(status)) return false
    return RETRYABLE_HTTP.has(status)
  }
  if (error instanceof Error && isTransientNetworkMessage(error.message)) return true
  return false
}

/** Đọc Retry-After (giây) từ ApiError nếu có. */
export function readRetryAfterMs(error: unknown): number | undefined {
  if (!(error instanceof ApiError)) return undefined
  const headers = (error as unknown as { headers?: Record<string, string | undefined> }).headers
  const raw =
    headers?.['retry-after'] ??
    headers?.['Retry-After'] ??
    (error as { retryAfter?: string }).retryAfter
  if (!raw) return undefined
  const asNum = Number.parseInt(String(raw).trim(), 10)
  if (Number.isFinite(asNum) && asNum >= 0) return asNum * 1000
  return undefined
}

export type GeminiRetryLog = {
  event: 'llm.gemini.retry_scheduled' | 'llm.gemini.retry_exhausted'
  operation: string
  attempt: number
  maxRetries: number
  waitMs?: number
  providerStatus?: number
  elapsedMs: number
}

export async function withGeminiTransientRetry<T>(
  operation: string,
  run: () => Promise<T>,
  options?: { maxRetries?: number; deadlineMs?: number },
): Promise<T> {
  const maxRetries = options?.maxRetries ?? 2
  const perAttemptTimeout = llmTimeoutMs()
  const deadlineMs =
    options?.deadlineMs ?? Math.min(perAttemptTimeout * (maxRetries + 1) + 8_000, 90_000)
  const started = Date.now()
  let attempt = 0
  let lastError: unknown

  while (attempt <= maxRetries) {
    try {
      return await run()
    } catch (error) {
      lastError = error
      const status = readLlmProviderStatus(error)
      if (!isRetryableGeminiError(error) || attempt >= maxRetries) {
        if (isRetryableGeminiError(error) && attempt >= maxRetries) {
          console.warn(
            JSON.stringify({
              event: 'llm.gemini.retry_exhausted',
              operation,
              attempt,
              maxRetries,
              providerStatus: status,
              elapsedMs: Date.now() - started,
            } satisfies GeminiRetryLog),
          )
        }
        throw error
      }

      const elapsed = Date.now() - started
      const retryAfterMs = readRetryAfterMs(error)
      const backoff = 600 * 2 ** attempt + Math.floor(Math.random() * 400)
      let waitMs = retryAfterMs ?? backoff
      const remaining = deadlineMs - elapsed
      const minForNextAttempt = perAttemptTimeout + 500
      if (remaining <= waitMs + minForNextAttempt) throw error
      waitMs = Math.min(waitMs, Math.max(0, remaining - minForNextAttempt))

      console.warn(
        JSON.stringify({
          event: 'llm.gemini.retry_scheduled',
          operation,
          attempt: attempt + 1,
          maxRetries,
          waitMs,
          providerStatus: status,
          elapsedMs: elapsed,
        } satisfies GeminiRetryLog),
      )
      await sleep(waitMs)
      attempt += 1
    }
  }
  throw lastError
}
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

export function isRetryableTtsError(error: unknown) {
  if (isAuthTtsError(error)) return false
  const code =
    error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
  if (code === 'NETWORK' || code === 'TIMEOUT' || code === 'HANDSHAKE') return true
  if (code === 'NO_AUDIO' || code === 'INVALID_OPTION' || code === 'REFUSED' || code === 'VOICES') return false
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase()
  if (message.includes('wordboundary') || message.includes('không trả audio')) return false
  return (
    message.includes('429') ||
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

export async function withTtsRetry<T>(
  run: () => Promise<T>,
  options: { retries: number; timeoutMs: number },
) {
  let lastError: unknown
  const attempts = options.retries + 1
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await withTimeout(run(), options.timeoutMs)
    } catch (error) {
      lastError = error
      const retry = attempt < attempts && isRetryableTtsError(error)
      if (!retry) throw error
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

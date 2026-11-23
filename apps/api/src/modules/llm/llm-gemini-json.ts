/** Parse JSON từ Gemini — không sửa/vá nội dung. */
export class GeminiJsonParseError extends Error {
  readonly failurePhase = 'gemini_json_parse' as const
  readonly rawText: string

  constructor(detail: string, rawText = '') {
    const short = detail.trim().slice(0, 220)
    super(`Gemini trả JSON không hợp lệ: ${short}`)
    this.name = 'GeminiJsonParseError'
    this.rawText = rawText
  }
}

export function stripGeminiJsonFence(text: string): string {
  const trimmed = text.trim()
  if (!trimmed.startsWith('```')) return trimmed
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
}

export function parseGeminiDraftJsonText(text: string): unknown {
  const body = stripGeminiJsonFence(text)
  try {
    return JSON.parse(body) as unknown
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new GeminiJsonParseError(detail, text)
  }
}
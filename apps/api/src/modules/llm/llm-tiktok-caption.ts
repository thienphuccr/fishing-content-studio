import {
  buildSafeTikTokCaptionFallback,
  normalizeHashtagDisplay,
  type TikTokCaptionScriptContext,
  validateTikTokCaptionAndHashtagsV2,
} from '@fcs/shared'
import { z } from 'zod'
import { stripGeminiJsonFence } from './llm-gemini-json'
import { buildRegenerateTikTokCaptionPrompt } from './llm-tiktok-caption.prompt'
import type { LlmAdapter } from './llm.types'

const CAPTION_RESPONSE_SCHEMA = z.object({
  caption: z.string().trim().min(1),
  hashtags: z.array(z.string().trim().min(1)).min(1).max(8),
})

export const TIKTOK_CAPTION_REGEN_MAX_ATTEMPTS = 3

export type TikTokCaptionGenerateResult = {
  caption: string
  hashtags: string[]
  source: 'gemini' | 'fallback'
  warning?: string
}

function normalizeTags(raw: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const tag of raw) {
    const d = normalizeHashtagDisplay(tag)
    if (!d) continue
    const key = d.slice(1).toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(d)
  }
  return out
}

export function parseTikTokCaptionJson(text: string): { caption: string; hashtags: string[] } {
  const cleaned = stripGeminiJsonFence(text.trim())
  let parsed: unknown
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    throw new Error('Gemini trả JSON caption không hợp lệ.')
  }
  const data = CAPTION_RESPONSE_SCHEMA.parse(parsed)
  return { caption: data.caption, hashtags: normalizeTags(data.hashtags) }
}

export async function generateTikTokCaptionWithGuard(
  llm: LlmAdapter,
  script: TikTokCaptionScriptContext,
): Promise<TikTokCaptionGenerateResult> {
  let lastError: string | null = null
  for (let attempt = 0; attempt < TIKTOK_CAPTION_REGEN_MAX_ATTEMPTS; attempt++) {
    try {
      const prompt = buildRegenerateTikTokCaptionPrompt(script, lastError ?? undefined)
      const candidate = await llm.generateTikTokCaption(prompt, script)

      const err = validateTikTokCaptionAndHashtagsV2(candidate.caption, candidate.hashtags, script)
      if (err) {
        lastError = err
        continue
      }
      return { caption: candidate.caption, hashtags: candidate.hashtags, source: 'gemini' }
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e)
    }
  }

  const fb = buildSafeTikTokCaptionFallback(script)
  const warn = lastError ? `Đã dùng caption an toàn: ${lastError}` : 'Đã dùng caption an toàn.'
  const safeErr = validateTikTokCaptionAndHashtagsV2(fb.caption, fb.hashtags, script)
  if (safeErr) {
    return { ...fb, source: 'fallback', warning: `${warn} (${safeErr})` }
  }
  return { ...fb, source: 'fallback', warning: warn }
}
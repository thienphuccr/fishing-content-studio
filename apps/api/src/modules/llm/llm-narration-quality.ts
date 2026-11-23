import { fitNarrationToCharBudget, HOOK_MAX_CHARS } from '@fcs/shared'
import { hollowNarrationError } from './llm-narration-voice'

/** Mẫu narration filler/meta — từ chối cục bộ, không gọi AI lại. */
const NARRATION_FILLER_PATTERNS: RegExp[] = [
  /giữ\s+nhịp\s+thở/i,
  /bổ\s+sung\s+nhịp/i,
  /^góc\s*\d+/i,
  /góc\s+\d+\s*:/i,
  /bổ\s+sung\s+nhịp\s+cho\s+video/i,
]

function wordCount(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length
}

function significantWords(text: string) {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 4)
}

/** Chỉ overlap chữ — không dùng làm kiểm tra ngữ nghĩa hay HTTP 400. */
export function hookLexicallyRelates(hook: string, narration: string): boolean {
  const hookNorm = hook.trim().toLowerCase()
  const narrNorm = narration.trim().toLowerCase()
  if (!hookNorm || !narrNorm) return false
  if (hookNorm.length < 8) return true
  const hookPrefix = hookNorm.slice(0, Math.min(24, hookNorm.length))
  if (narrNorm.includes(hookPrefix)) return true
  const hookWords = new Set(significantWords(hookNorm))
  const narrWords = significantWords(narrNorm)
  return narrWords.some((w) => hookWords.has(w))
}

export function extractFirstSpokenSentence(narration: string): string {
  const t = narration.trim()
  if (!t) return ''
  const end = t.search(/[.!?…](?:\s|$)/)
  if (end >= 0) return t.slice(0, end + 1).trim()
  return t
}

/** Chuẩn hóa hook metadata — cắt tại ranh giới từ, không vượt HOOK_MAX_CHARS. */
export function normalizeHookMetadataText(text: string): string {
  const t = text.trim()
  if (!t) return ''
  if (t.length <= HOOK_MAX_CHARS) return t
  return fitNarrationToCharBudget(t, HOOK_MAX_CHARS)
}

/** Hook dự phòng từ cảnh 1 khi Gemini thiếu hook — ngắn gọn, không nhồi nguyên câu narration dài. */
export function deriveHookFallbackFromSceneNarration(narration: string): string {
  const sentence = extractFirstSpokenSentence(narration)
  if (!sentence || wordCount(sentence) < 2) return ''
  const fitted = normalizeHookMetadataText(sentence)
  if (!fitted || wordCount(fitted) < 2) return ''
  return fitted
}

/**
 * Chuẩn hóa hook sau JSON Gemini — không thay hook hợp lệ (≤48) vì lexical;
 * chỉ rút hook dài hoặc sinh dự phòng khi thiếu.
 */
export function reconcileDraftHookWithScene1(draft: {
  hook: string
  title: string
  scenes: { narration: string }[]
}): void {
  void draft.title
  const scene1 = draft.scenes[0]?.narration?.trim() ?? ''
  const hook = draft.hook?.trim() ?? ''

  if (hook) {
    if (hook.length <= HOOK_MAX_CHARS) return
    const normalized = normalizeHookMetadataText(hook)
    if (normalized.length >= 3) draft.hook = normalized
    return
  }

  if (!scene1) return
  const derived = deriveHookFallbackFromSceneNarration(scene1)
  if (derived) draft.hook = derived
}

export function narrationSceneQualityError(narration: string, sceneIndex: number): string | null {
  const t = narration.trim()
  if (!t) return 'Thiếu lời thoại cảnh.'
  if (t.length < 10 || wordCount(t) < 3) {
    return 'Lời thoại quá ngắn — cần ít nhất 3 từ có nghĩa.'
  }
  for (const pattern of NARRATION_FILLER_PATTERNS) {
    if (pattern.test(t)) {
      return 'Lời thoại chứa mẫu filler/meta không phù hợp (ví dụ “giữ nhịp thở”, “góc N”, “bổ sung nhịp”).'
    }
  }
  const hollow = hollowNarrationError(t, sceneIndex)
  if (hollow) return hollow
  return null
}

export function validateDraftNarrationQuality(draft: { hook: string; scenes: { narration: string }[] }): void {
  for (let i = 0; i < draft.scenes.length; i++) {
    const err = narrationSceneQualityError(draft.scenes[i]!.narration, i)
    if (err) throw new Error(err)
  }
}

export function isNarrationFillerPattern(text: string): boolean {
  return NARRATION_FILLER_PATTERNS.some((p) => p.test(text))
}
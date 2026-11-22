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

function hookAlignsWithNarration(hook: string, narration: string): boolean {
  const hookNorm = hook.trim().toLowerCase()
  const narrNorm = narration.trim().toLowerCase()
  if (hookNorm.length < 8) return true
  const hookPrefix = hookNorm.slice(0, Math.min(24, hookNorm.length))
  if (narrNorm.includes(hookPrefix)) return true
  const hookWords = new Set(significantWords(hookNorm))
  const narrWords = significantWords(narrNorm)
  return narrWords.some((w) => hookWords.has(w))
}

export function narrationSceneQualityError(
  narration: string,
  sceneIndex: number,
  hook?: string,
): string | null {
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
  if (sceneIndex === 0 && hook?.trim() && !hookAlignsWithNarration(hook, t)) {
    return 'Lời thoại cảnh đầu cần thể hiện hook mở đầu.'
  }
  return null
}

export function validateDraftNarrationQuality(draft: { hook: string; scenes: { narration: string }[] }): void {
  for (let i = 0; i < draft.scenes.length; i++) {
    const err = narrationSceneQualityError(draft.scenes[i]!.narration, i, draft.hook)
    if (err) throw new Error(err)
  }
}

export function isNarrationFillerPattern(text: string): boolean {
  return NARRATION_FILLER_PATTERNS.some((p) => p.test(text))
}
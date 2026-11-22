/**
 * Ngân sách lời thoại cho TTS vi-VN (Edge) — ước lượng bảo thủ, không đo live trong CI.
 * ~11 ký tự/giây (kể khoảng trắng) ≈ 2–2,5 từ/giây, phù hợp nhịp đọc tự nhiên, không ép tốc độ.
 */
export const VIETNAMESE_NARRATION_CHARS_PER_SEC = 11
/** Khoảng nghỉ ngắn giữa cảnh khi ghép timeline (không đọc thêm chữ). */
export const INTER_SCENE_PAUSE_SEC = 0.3
/** Hook metadata (2–3 giây đầu video). */
export const HOOK_MAX_CHARS = 48

export function speakingBudgetSeconds(targetDurationSec: number, sceneCount: number): number {
  const scenes = Math.max(1, Math.round(sceneCount))
  const pauses = Math.max(0, scenes - 1) * INTER_SCENE_PAUSE_SEC
  return Math.max(1, targetDurationSec - pauses)
}

export function maxNarrationCharsForScene(sceneDurationSec: number): number {
  if (!Number.isFinite(sceneDurationSec) || sceneDurationSec <= 0) {
    return maxNarrationCharsForScene(4)
  }
  const capped = Math.min(15, Math.max(1, sceneDurationSec))
  return Math.max(12, Math.floor(capped * VIETNAMESE_NARRATION_CHARS_PER_SEC * 0.95))
}

export function maxNarrationCharsForSpeakingPlan(targetDurationSec: number, sceneCount: number): number {
  const speakSec = speakingBudgetSeconds(targetDurationSec, sceneCount)
  return Math.min(900, Math.floor(speakSec * VIETNAMESE_NARRATION_CHARS_PER_SEC))
}

/** Giữ tên cũ cho prompt/plan — cần sceneCount để trừ pause. */
export function maxNarrationCharsForDuration(durationSec: number, sceneCount: number): number {
  return maxNarrationCharsForSpeakingPlan(durationSec, Math.max(1, sceneCount))
}

export function estimateSpeechSecondsFromChars(charCount: number): number {
  if (charCount <= 0) return 0
  return charCount / VIETNAMESE_NARRATION_CHARS_PER_SEC
}

/** Cắt tại ranh giới từ, không thêm dấu câu mới. */
export function fitNarrationToCharBudget(text: string, maxChars: number): string {
  const t = text.trim()
  if (t.length <= maxChars) return t
  if (maxChars <= 3) return t.slice(0, maxChars).trim()
  const slice = t.slice(0, maxChars + 1)
  const lastSpace = slice.lastIndexOf(' ')
  if (lastSpace > maxChars * 0.5) return slice.slice(0, lastSpace).trim()
  return t.slice(0, maxChars).trim()
}
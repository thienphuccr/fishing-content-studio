/** Một lần gọi Gemini — sinh thêm buffer để sau lọc vẫn đủ số lượng (tối đa schema 12). */
export const SUGGEST_IDEA_LLM_MAX = 12

export function suggestLlmGenerateCount(targetCount: number): number {
  const target = Math.max(1, Math.min(SUGGEST_IDEA_LLM_MAX, targetCount))
  if (target <= 2) return Math.min(SUGGEST_IDEA_LLM_MAX, target + 2)
  const buffer = Math.max(2, Math.ceil(target * 0.6))
  return Math.min(SUGGEST_IDEA_LLM_MAX, target + buffer)
}
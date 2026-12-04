export type FeedbackKind = 'CONFIRMED_ERROR' | 'FALSE_POSITIVE' | 'OVERRIDE_FAIL' | 'FIXED_OK'

export type ProductionFeedbackRecord = {
  id: string
  scriptId: string
  sourceRunId: string
  kind: FeedbackKind
  category: string
  summary: string
  ruleHint: string
  sceneOrder?: number | null
  createdAt: string
}

/** Rule ngắn chỉ áp dụng khi compile prompt cùng scriptId. */
export function feedbackRulesForScript(
  records: ProductionFeedbackRecord[],
  scriptId: string,
): string[] {
  return records
    .filter((r) => r.scriptId === scriptId && r.kind === 'CONFIRMED_ERROR' && r.ruleHint.trim())
    .slice(-8)
    .map((r) => r.ruleHint.trim())
}

export function deriveRuleHintFromFinding(category: string, reason: string): string {
  const r = reason.trim().slice(0, 200)
  return `[${category}] ${r}`
}
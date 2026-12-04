import { emptyToNull, splitHashtags } from '@/lib/params'
import type { ScriptPayload } from './api'
import type { ScriptFormValues } from './schema'

function normOptionalText(value: string | undefined) {
  return (value ?? '').trim()
}

function normIdeaId(value: string | undefined) {
  return emptyToNull(value) ?? null
}

/** Chỉ gửi field đổi so với lúc mở dialog — tránh validate/ghi lại introduction đầy đủ. */
export function buildScriptEditPayload(
  baseline: ScriptFormValues,
  values: ScriptFormValues,
): Partial<ScriptPayload> {
  const payload: Partial<ScriptPayload> = {}

  if (values.title !== baseline.title) payload.title = values.title
  const nextIdea = normIdeaId(values.ideaId)
  const baseIdea = normIdeaId(baseline.ideaId)
  if (nextIdea !== baseIdea) payload.ideaId = nextIdea
  if (normOptionalText(values.hook) !== normOptionalText(baseline.hook)) payload.hook = values.hook
  if (normOptionalText(values.introduction) !== normOptionalText(baseline.introduction)) {
    payload.introductionBody = values.introduction ?? ''
  }
  if (normOptionalText(values.mainContent) !== normOptionalText(baseline.mainContent)) {
    payload.mainContent = values.mainContent
  }
  if (normOptionalText(values.conclusion) !== normOptionalText(baseline.conclusion)) {
    payload.conclusion = values.conclusion
  }
  if (normOptionalText(values.caption) !== normOptionalText(baseline.caption)) payload.caption = values.caption
  const nextTags = splitHashtags(values.hashtags ?? '').join(' ')
  const baseTags = splitHashtags(baseline.hashtags ?? '').join(' ')
  if (nextTags !== baseTags) payload.hashtags = splitHashtags(values.hashtags ?? '')
  if (values.estimatedDuration !== baseline.estimatedDuration) payload.estimatedDuration = values.estimatedDuration
  if (normOptionalText(values.voiceStyle) !== normOptionalText(baseline.voiceStyle)) {
    payload.voiceStyle = values.voiceStyle
  }
  if (values.status !== baseline.status) payload.status = values.status

  return payload
}
import type { ZodError } from 'zod'

export type DraftValidationStage =
  | 'schema'
  | 'plan'
  | 'narration-quality'
  | 'narration-duration'
  | 'series'
  | 'tiktok'
  | 'unknown'

/** Metadata cap — hook thật do `validateDraftNarrationDuration` (budget cảnh 1), không trùng Idea hook 160. */
export const SCRIPT_HOOK_METADATA_MAX_CHARS = 160

export function formatDraftSchemaZodError(error: ZodError): string {
  const issue = error.issues[0]
  if (!issue) return 'Bản nháp AI không đúng schema.'
  const field = issue.path.length ? issue.path.join('.') : 'draft'
  const maximum =
    issue.code === 'too_big' && 'maximum' in issue && typeof issue.maximum === 'number' ? issue.maximum : undefined
  const isStringSize =
    issue.code === 'too_big' || issue.code === 'too_small'
      ? /string/i.test(issue.message) || (issue.path.length === 1 && issue.path[0] !== 'scenes')
      : false
  if (maximum !== undefined && isStringSize) {
    return `Trường "${field}" quá dài — tối đa ${maximum} ký tự (bước schema). Rút gọn trong JSON Gemini.`
  }
  return `Trường "${field}": ${issue.message}`
}

export function describeDraftValidationError(error: unknown): {
  stage: DraftValidationStage
  field?: string
  limit?: number
  message: string
} {
  const message = error instanceof Error ? error.message : String(error)

  const schemaField = message.match(/^Trường "([^"]+)"/)
  if (schemaField) {
    const limitMatch = message.match(/tối đa (\d+) ký tự/)
    return {
      stage: 'schema',
      field: schemaField[1],
      limit: limitMatch ? Number(limitMatch[1]) : undefined,
      message,
    }
  }

  if (/^Hook \d+ ký tự/.test(message)) {
    const limitMatch = message.match(/tối đa (\d+)/)
    const lenMatch = message.match(/^Hook (\d+)/)
    return {
      stage: 'narration-duration',
      field: 'hook',
      limit: limitMatch ? Number(limitMatch[1]) : undefined,
      message,
      ...(lenMatch ? {} : {}),
    }
  }

  if (/^Tổng lời thoại/.test(message)) {
    return { stage: 'narration-duration', field: 'scenes', message }
  }
  if (/^Cảnh \d+:/.test(message)) {
    return { stage: 'narration-duration', field: 'scenes', message }
  }
  if (/^Số cảnh/.test(message) || /^Tổng durationSeconds/.test(message)) {
    return { stage: 'plan', message }
  }
  if (/filler|sáo rỗng|lặp/i.test(message)) {
    return { stage: 'narration-quality', message }
  }
  if (/Caption|Hashtag|series/i.test(message)) {
    return { stage: 'tiktok', message }
  }

  return { stage: 'unknown', message }
}

export function buildDraftValidationFailureLog(error: unknown) {
  const detail = describeDraftValidationError(error)
  return {
    event: 'draft.validation.failed',
    stage: detail.stage,
    field: detail.field,
    limit: detail.limit,
    message: detail.message.slice(0, 500),
  }
}
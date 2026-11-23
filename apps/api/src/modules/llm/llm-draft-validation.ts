import type { ZodError } from 'zod'
import { z } from 'zod'
import type { DraftAutoFixRecord } from './llm-draft-normalize'
import { DraftPipelineError } from './llm-draft-pipeline'

type PipelineErrorShape = {
  stage: string
  errorCode: string
  classification: 'AUTO_FIXABLE' | 'NEEDS_REVIEW' | 'INVALID'
}

function readPipelineError(error: unknown): PipelineErrorShape | null {
  if (!(error instanceof Error) || error.name !== 'DraftPipelineError') return null
  const e = error as Error & Partial<PipelineErrorShape>
  if (!e.stage || !e.errorCode || !e.classification) return null
  return {
    stage: e.stage,
    errorCode: e.errorCode,
    classification: e.classification,
  }
}

export type DraftValidationStage =
  | 'schema'
  | 'plan'
  | 'normalize'
  | 'post_normalize'
  | 'narration-quality'
  | 'narration-duration'
  | 'series'
  | 'tiktok'
  | 'unknown'

/** Metadata cap — hook thật do `validateDraftNarrationDuration` (budget cảnh 1), không trùng Idea hook 160. */
export const SCRIPT_HOOK_METADATA_MAX_CHARS = 160

const STAGE_TO_LEGACY: Record<string, DraftValidationStage> = {
  structural_parse: 'schema',
  structural_plan: 'plan',
  safe_normalize: 'normalize',
  post_normalize: 'post_normalize',
  quality_narration: 'narration-quality',
  quality_duration: 'narration-duration',
  quality_tiktok: 'tiktok',
}

/** Zod `.parse` bọc lỗi throw trong transform — giữ errorCode DraftPipeline. */
export function unwrapDraftPipelineError(error: unknown): DraftPipelineError | null {
  if (error instanceof DraftPipelineError) return error
  if (error instanceof z.ZodError) {
    const cause = (error as z.ZodError & { cause?: unknown }).cause
    if (cause instanceof DraftPipelineError) return cause
  }
  return null
}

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

  const pipeMeta = readPipelineError(error)
  if (pipeMeta) {
    return {
      stage: STAGE_TO_LEGACY[pipeMeta.stage] ?? 'unknown',
      message,
    }
  }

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

  if (/^Hook metadata \d+ ký tự/.test(message)) {
    const limitMatch = message.match(/tối đa (\d+)/)
    return {
      stage: 'narration-duration',
      field: 'hook',
      limit: limitMatch ? Number(limitMatch[1]) : undefined,
      message,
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
  return buildDraftPipelineFailureLog(error)
}

export function buildDraftPipelineFailureLog(error: unknown, durationMs?: number) {
  const detail = describeDraftValidationError(error)
  const pipe = readPipelineError(error)
  return {
    event: 'draft.pipeline.failed',
    stage: pipe?.stage ?? detail.stage,
    errorCode: pipe?.errorCode ?? 'unknown',
    classification: pipe?.classification ?? 'INVALID',
    field: detail.field,
    limit: detail.limit,
    durationMs,
    message: detail.message.slice(0, 500),
  }
}

export function buildDraftPipelineSuccessLog(input: {
  autoFixes: DraftAutoFixRecord[]
  durationMs: number
  sceneCount: number
  hookLen: number
  captionLen: number
}) {
  return {
    event: 'draft.pipeline.ok',
    stage: 'persist',
    errorCode: 'ok',
    autoFixCount: input.autoFixes.length,
    autoFixes: input.autoFixes.map((f) => ({ field: f.field, action: f.action })),
    durationMs: input.durationMs,
    sceneCount: input.sceneCount,
    hookLen: input.hookLen,
    captionLen: input.captionLen,
  }
}
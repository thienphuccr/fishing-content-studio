import { BadRequestException } from '@nestjs/common'
import { DraftPipelineError } from '../llm/llm-draft-pipeline'
import { GeminiJsonParseError } from '../llm/llm-gemini-json'

export type DraftRecoveryErrorBody = {
  message: string
  recoveryId: string
  stage: string
  errorCode: string
}

export function throwDraftRecoveryHttpError(
  message: string,
  recoveryId: string,
  stage: string,
  errorCode: string,
): never {
  throw new BadRequestException({
    message,
    recoveryId,
    stage,
    errorCode,
  } satisfies DraftRecoveryErrorBody)
}

export function readFailureFromError(error: unknown): { stage: string; errorCode: string; message: string } {
  if (error instanceof DraftPipelineError) {
    return { stage: error.stage, errorCode: error.errorCode, message: error.message }
  }
  if (error instanceof GeminiJsonParseError) {
    return { stage: 'gemini_json_parse', errorCode: 'gemini_json_invalid', message: error.message }
  }
  const message = error instanceof Error ? error.message : String(error)
  return { stage: 'unknown', errorCode: 'validation_failed', message }
}
import type { ClassifyQuickIdeaAttempt } from './llm-quick-idea-classify'
import type { LlmAdapter } from './llm.types'
import { geminiModel, llmProvider } from './llm.types'
import { buildLlmFailureLog } from './llm-error'

export type RunClassifyQuickIdeaResult = ClassifyQuickIdeaAttempt & {
  llmError?: boolean
}

export async function runClassifyQuickIdeaTitle(
  llm: LlmAdapter,
  title: string,
): Promise<RunClassifyQuickIdeaResult> {
  const started = Date.now()
  try {
    return await llm.classifyQuickIdeaTitle(title)
  } catch (error) {
    const log = buildLlmFailureLog(error, Date.now() - started, 'suggest')
    console.warn(
      JSON.stringify({
        ...log,
        event: 'llm.quick_idea_classify.failed',
        provider: llmProvider(),
        model: llmProvider() === 'gemini' ? geminiModel() : llmProvider(),
      }),
    )
    return {
      classified: null,
      reason: 'llm_upstream',
      detail:
        log.providerStatus != null
          ? `http_${log.providerStatus}`
          : log.failurePhase,
      llmError: true,
    }
  }
}

export function logQuickIdeaClassifyRejected(
  title: string,
  attempt: ClassifyQuickIdeaAttempt,
  elapsedMs: number,
) {
  if (attempt.reason === 'ok') return
  console.warn(
    JSON.stringify({
      event: 'ideas.quick.classify.rejected',
      reason: attempt.reason,
      detail: attempt.detail,
      titleLength: title.trim().length,
      provider: llmProvider(),
      model: llmProvider() === 'gemini' ? geminiModel() : llmProvider(),
      elapsedMs,
    }),
  )
}
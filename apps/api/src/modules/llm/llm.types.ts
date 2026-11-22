export const LLM_ADAPTER = Symbol('LLM_ADAPTER')
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
export const MAX_DRAFT_NARRATION_CHARS = 800

export type LlmDraftInput = {
  topic: string
  category?: string
  extra?: string
}

export type LlmDraftScene = {
  narration: string
  visualDescription: string
  screenText: string
}

export type LlmDraft = {
  title: string
  hook: string
  cta: string
  caption: string
  hashtags: string[]
  scenes: LlmDraftScene[]
}

export interface LlmAdapter {
  generateDraft(input: LlmDraftInput): Promise<unknown>
}

export function llmProvider() {
  return (process.env.LLM_PROVIDER || 'gemini').trim().toLowerCase()
}

export function geminiModel() {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
}

export function llmTimeoutMs() {
  const raw = Number(process.env.LLM_TIMEOUT_MS)
  return Number.isFinite(raw) && raw > 0 ? raw : 25_000
}

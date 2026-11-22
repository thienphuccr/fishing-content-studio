export const LLM_ADAPTER = Symbol('LLM_ADAPTER')
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
export const MAX_DRAFT_NARRATION_CHARS = 1200
export const MIN_DRAFT_SCENES = 4
export const MAX_DRAFT_SCENES = 8
export const TARGET_DRAFT_DURATION_MIN = 20
export const TARGET_DRAFT_DURATION_MAX = 45

export type LlmDraftInput = {
  topic: string
  category?: string
  pillar?: string
  extra?: string
  targetDurationSec?: number
}

export type LlmSceneVisualFields = {
  subject: string
  action: string
  location: string
  timeLighting: string
  camera: string
  equipment: string
  avoid: string
}

export type LlmDraftScene = {
  narration: string
  visualDescription: string
  screenText: string
  durationSeconds?: number
}

export type LlmSharedVisualContext = {
  setting: string
  timeLighting: string
  mainSubject: string
  equipment: string
  imageStyle: string
  consistencyNotes: string
}

export type LlmDraft = {
  title: string
  hook: string
  cta: string
  caption: string
  hashtags: string[]
  sharedVisualContext?: LlmSharedVisualContext
  scenes: LlmDraftScene[]
}

export type SuggestIdeasInput = {
  pillars?: string[]
  count: number
  existingTitles: string[]
}

export type IdeaSuggestionDto = {
  title: string
  hook: string
  contentAngle: string
  targetAudience: string
  appealReason: string
  pillar: string
  suggestedCategory: string
}

export interface LlmAdapter {
  generateDraft(input: LlmDraftInput): Promise<unknown>
  suggestIdeas(input: SuggestIdeasInput): Promise<unknown>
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
import type { DraftDurationMode, TikTokCaptionScriptContext } from '@fcs/shared'

export const LLM_ADAPTER = Symbol('LLM_ADAPTER')
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
export const MIN_DRAFT_SCENES = 3
export const MAX_DRAFT_SCENES = 15
export const TARGET_DRAFT_DURATION_MIN = 15
export const TARGET_DRAFT_DURATION_MAX = 60
export const MAX_SCENE_DURATION_SEC = 30

export type LlmDraftInput = {
  topic: string
  category?: string
  pillar?: string
  extra?: string
  targetDurationSec?: number
  maxScenes?: number
  visualStyle?: string
  /** Gợi ý số cảnh cho Fake/Gemini (từ resolveDraftPlan). */
  targetSceneCount?: number
  durationMode?: DraftDurationMode
  /** labEpisode từ metadata idea — quyết định Fish & Tree từ #12. */
  labEpisode?: number | null
  /** Ngữ cảnh Idea khi generate-draft từ ideaId (Phase 5.8.10). */
  ideaContext?: {
    title: string
    topicOverride?: string
    hookLine?: string
    contentAngle?: string
    targetAudience?: string
    pillar?: string
  }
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
  imagePromptEn: string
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
  /** Số ý user muốn nhận sau lọc. */
  count: number
  /** Số phần tử yêu cầu Gemini trả trong JSON (một lần gọi). */
  generateCount?: number
  existingTitles: string[]
  existingHooks?: string[]
  existingContentAngles?: string[]
  /** Tóm tắt vấn đề đã có (title + góc) — chống trùng ý. */
  existingTopicSummaries?: string[]
}

export type SuggestIdeasResponse = {
  suggestions: IdeaSuggestionDto[]
  meta: {
    requested: number
    returned: number
    shortfall: number
    message?: string
  }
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

export type LlmDraftFetchSuccess = { ok: true; rawText: string; parsed: unknown }
export type LlmDraftFetchParseFailed = {
  ok: false
  kind: 'parse_failed'
  rawText: string
  error: Error
}
export type LlmDraftFetchResult = LlmDraftFetchSuccess | LlmDraftFetchParseFailed

export type TikTokCaptionLlmResult = { caption: string; hashtags: string[] }

export type ClassifyQuickIdeaAttempt = import('./llm-quick-idea-classify').ClassifyQuickIdeaAttempt

export interface LlmAdapter {
  generateDraft(input: LlmDraftInput): Promise<unknown>
  suggestIdeas(input: SuggestIdeasInput): Promise<unknown>
  classifyQuickIdeaTitle(title: string): Promise<ClassifyQuickIdeaAttempt>
  fetchDraftPayload(input: LlmDraftInput): Promise<LlmDraftFetchResult>
  generateTikTokCaption(prompt: string, script: TikTokCaptionScriptContext): Promise<TikTokCaptionLlmResult>
}

export function llmProvider() {
  return (process.env.LLM_PROVIDER || 'gemini').trim().toLowerCase()
}

export function geminiModel() {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL
}

export function llmTimeoutMs() {
  const raw = Number(process.env.LLM_TIMEOUT_MS)
  return Number.isFinite(raw) && raw > 0 ? raw : 50_000
}
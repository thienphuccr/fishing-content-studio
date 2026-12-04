import { resolveDraftPlan, type DraftPlan } from '@fcs/shared'
import { resolveDraftSceneConstraints } from './llm-draft-plan'
import { buildGeminiDraftResponseSchema } from './llm-gemini-draft-schema'
import { GeminiJsonParseError, parseGeminiDraftJsonText, stripGeminiJsonFence } from './llm-gemini-json'
import type { TikTokCaptionScriptContext } from '@fcs/shared'
import { parseTikTokCaptionJson } from './llm-tiktok-caption'
import {
  geminiModel,
  llmTimeoutMs,
  type LlmAdapter,
  type LlmDraftFetchResult,
  type LlmDraftInput,
  type SuggestIdeasInput,
  type TikTokCaptionLlmResult,
} from './llm.types'
import {
  buildClassifyQuickIdeaPrompt,
  parseQuickIdeaClassify,
  type ClassifyQuickIdeaAttempt,
} from './llm-quick-idea-classify'
import { buildScriptDraftPrompt, buildSuggestIdeasPrompt } from './llm.prompt'
import { buildLlmQualitySystemPrompt, LLM_QUALITY_SYSTEM_PROMPT } from './llm-system-prompt'
import { parseEpisodeNumberFromTitle } from '@fcs/shared'
import { parseIdeaSuggestions } from './llm-schema'
import type { DraftSceneConstraints } from './llm-draft-plan'
import { withGeminiTransientRetry } from './llm-gemini-retry'

export class GeminiLlmAdapter implements LlmAdapter {
  async suggestIdeas(input: SuggestIdeasInput): Promise<unknown> {
    const key = process.env.GEMINI_API_KEY?.trim()
    if (!key) throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
    if (process.env.VITEST && process.env.LLM_ALLOW_GEMINI !== '1') {
      throw new Error('Không gọi Gemini trong automated tests.')
    }
    const prompt = buildSuggestIdeasPrompt(input)
    const text = await this.generateJsonText(prompt, { suggest: true })
    try {
      return parseIdeaSuggestions(JSON.parse(stripFence(text)))
    } catch {
      throw new Error('Gemini gợi ý ý tưởng không hợp lệ.')
    }
  }

  async classifyQuickIdeaTitle(title: string): Promise<ClassifyQuickIdeaAttempt> {
    const trimmed = title.trim()
    if (!trimmed) return { classified: null, reason: 'empty_title' }
    const prompt = buildClassifyQuickIdeaPrompt(trimmed)
    const text = await this.generateJsonText(prompt, { suggest: true })
    try {
      return parseQuickIdeaClassify(JSON.parse(stripFence(text)), trimmed)
    } catch (error) {
      const detail = error instanceof Error ? error.name : 'parse_error'
      console.warn(
        JSON.stringify({
          event: 'llm.quick_idea_classify.parse_failed',
          detail,
          titleLength: trimmed.length,
        }),
      )
      return { classified: null, reason: 'invalid_json', detail: 'json_parse' }
    }
  }

  async generateDraft(input: LlmDraftInput): Promise<unknown> {
    const result = await this.fetchDraftPayload(input)
    if (!result.ok) throw result.error
    return result.parsed
  }

  async generateTikTokCaption(
    prompt: string,
    _script: TikTokCaptionScriptContext,
  ): Promise<TikTokCaptionLlmResult> {
    const episode =
      _script.episodeNumber ?? parseEpisodeNumberFromTitle(_script.title)
    const text = await this.generateJsonText(prompt, {
      systemInstruction: buildLlmQualitySystemPrompt(episode),
    })
    return parseTikTokCaptionJson(text)
  }

  async fetchDraftPayload(input: LlmDraftInput): Promise<LlmDraftFetchResult> {
    const key = process.env.GEMINI_API_KEY?.trim()
    if (!key) {
      throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
    }
    if (process.env.VITEST && process.env.LLM_ALLOW_GEMINI !== '1') {
      throw new Error('Không gọi Gemini trong automated tests.')
    }
    const plan = resolveDraftPlan({
      targetDurationSec: input.targetDurationSec,
      maxScenes: input.maxScenes,
      visualStyle: input.visualStyle,
      pillar: input.pillar,
      category: input.category,
    })
    const durationMode = input.durationMode ?? 'manual'
    const sceneConstraints = resolveDraftSceneConstraints(plan, durationMode)
    const prompt = buildScriptDraftPrompt(input)
    const text = await this.generateJsonText(prompt, {
      sceneConstraints,
      draftPlan: plan,
      systemInstruction: buildLlmQualitySystemPrompt(input.labEpisode),
    })
    try {
      const parsed = parseGeminiDraftJsonText(text)
      return { ok: true, rawText: text, parsed }
    } catch (error) {
      if (error instanceof GeminiJsonParseError) {
        return { ok: false, kind: 'parse_failed', rawText: text, error }
      }
      throw error
    }
  }

  private async generateJsonText(
    prompt: string,
    opts?: {
      suggest?: boolean
      sceneConstraints?: DraftSceneConstraints
      draftPlan?: DraftPlan
      systemInstruction?: string
    },
  ) {
    const key = process.env.GEMINI_API_KEY?.trim()
    if (!key) throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
    const model = geminiModel()
    const sdk = await import('@google/genai')
    const ai = new sdk.GoogleGenAI({
      apiKey: key,
      httpOptions: { retryOptions: { attempts: 1 } },
    })
    const timeoutMs = llmTimeoutMs()
    const operation = opts?.suggest ? 'gemini.classify_json' : 'gemini.generate_json'
    const response = await withGeminiTransientRetry(operation, async () => {
      const raced = await Promise.race([
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: opts?.suggest ? 0.68 : 0.55,
            responseMimeType: 'application/json',
            ...(opts?.sceneConstraints
              ? {
                  responseSchema: buildGeminiDraftResponseSchema(
                    opts.sceneConstraints.minScenes,
                    opts.sceneConstraints.maxScenes,
                    {
                      draftPlan: opts.draftPlan,
                      targetSceneCount: opts.draftPlan?.targetSceneCount,
                    },
                  ),
                }
              : {}),
            systemInstruction: opts?.systemInstruction ?? LLM_QUALITY_SYSTEM_PROMPT,
          },
        }),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Gemini quá thời gian.')), timeoutMs)
        }),
      ])
      const text = raced.text?.trim()
      if (!text) throw new Error('Gemini không trả nội dung.')
      return raced
    })
    const text = response.text?.trim()
    if (!text) throw new Error('Gemini không trả nội dung.')
    return text
  }
}

function stripFence(text: string) {
  return stripGeminiJsonFence(text)
}

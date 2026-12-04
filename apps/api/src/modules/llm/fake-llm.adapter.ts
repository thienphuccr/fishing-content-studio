import {
  buildSafeTikTokCaptionFallback,
  fitNarrationToCharBudget,
  HOOK_MAX_CHARS,
  type TikTokCaptionScriptContext,
} from '@fcs/shared'
import { ApiError } from '@google/genai'
import { GeminiJsonParseError } from './llm-gemini-json'
import type {
  IdeaSuggestionDto,
  LlmAdapter,
  LlmDraft,
  LlmDraftFetchResult,
  LlmDraftInput,
  SuggestIdeasInput,
  TikTokCaptionLlmResult,
} from './llm.types'
import { buildFakeQuickIdeaClassify } from './llm-quick-idea-classify'
import { buildScenesForTopic, buildSuggestions, resolvePillar } from './fake-llm.templates'
import { formatVisualBibleBlock } from './llm-visual'

function throwFakeUpstreamLlmFailIfSet() {
  const fail = process.env.FAKE_LLM_FAIL
  if (fail === 'upstream_503') {
    throw new ApiError({
      status: 503,
      message: 'This model is currently experiencing high demand. Please try again later.',
    })
  }
  if (fail === 'upstream_502') {
    throw new ApiError({ status: 502, message: 'Bad Gateway from upstream.' })
  }
  if (fail === 'upstream_429') {
    throw new ApiError({ status: 429, message: 'Resource exhausted. Rate limit exceeded.' })
  }
  if (fail === 'upstream_401') {
    throw new ApiError({ status: 401, message: 'API key not valid.' })
  }
  if (fail === 'upstream_403') {
    throw new ApiError({ status: 403, message: 'Permission denied for this API key.' })
  }
  if (fail === 'timeout') {
    throw new Error('Gemini quá thời gian.')
  }
  if (fail === 'missing_key') {
    throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
  }
}

export class FakeLlmAdapter implements LlmAdapter {
  async classifyQuickIdeaTitle(title: string) {
    throwFakeUpstreamLlmFailIfSet()
    return buildFakeQuickIdeaClassify(title)
  }

  async suggestIdeas(input: SuggestIdeasInput): Promise<unknown> {
    throwFakeUpstreamLlmFailIfSet()
    const fail = process.env.FAKE_LLM_FAIL
    if (fail === 'invalid_json') return 'not-json'
    if (fail === 'missing_field') return { suggestions: [{ title: 'Thiếu hook' }] }
    const count = Math.min(12, Math.max(1, input.generateCount ?? input.count))
    return buildSuggestions({
      pillars: input.pillars,
      count,
      existingTitles: input.existingTitles,
      existingHooks: input.existingHooks,
      existingContentAngles: input.existingContentAngles,
    })
  }

  async generateDraft(input: LlmDraftInput): Promise<unknown> {
    throwFakeUpstreamLlmFailIfSet()
    const fail = process.env.FAKE_LLM_FAIL
    if (fail === 'invalid_json') return 'not-json'
    if (fail === 'missing_field') return { title: 'Thiếu hook', scenes: [] }
    if (fail === 'bad_scene_count') {
      return {
        title: 'Hai cảnh',
        hook: 'Hook ngắn',
        cta: 'Theo dõi để xem clip tiếp.',
        caption: 'Clip thử.',
        hashtags: ['#cauca', '#fishingvietnam', '#tiktok'],
        scenes: [
          { narration: 'Cảnh một.', visualDescription: 'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.', screenText: '' },
          { narration: 'Cảnh hai.', visualDescription: 'Subject: a. Action: b. Location: c. Time/lighting: d. Camera: e. Equipment: f. Avoid: g.', screenText: '' },
        ],
      }
    }
    if (fail === 'too_long') {
      const long = 'Lời thoại dài cố ý để vượt hạn mức. '.repeat(12).slice(0, 260)
      return {
        title: 'Quá dài',
        hook: 'Hook',
        cta: 'CTA',
        caption: 'Caption',
        hashtags: ['#cauca', '#fishingvietnam', '#tiktok'],
        scenes: Array.from({ length: 6 }, (_, i) => ({
          narration: long,
          visualDescription:
            'Subject: test. Action: test. Location: test. Time/lighting: test. Camera: test. Equipment: test. Avoid: test.',
          screenText: String(i),
        })),
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 40))
    return buildFakeDraft(input)
  }

  async generateTikTokCaption(
    _prompt: string,
    script: TikTokCaptionScriptContext,
  ): Promise<TikTokCaptionLlmResult> {
    throwFakeUpstreamLlmFailIfSet()
    if (process.env.FAKE_LLM_FAIL === 'caption_invalid_json') {
      throw new Error('fake invalid caption json')
    }
    const failCaption = process.env.FAKE_LLM_FAIL === 'caption_weak'
    if (failCaption) {
      return {
        caption:
          '🎣 So sánh PE 4 và 8 — bạn hay chọn loại nào? PE 8 sợi mượt và dễ ném xa hơn khi ra hồ câu. Anh em setup sao?',
        hashtags: ['#cauca', '#docau', '#fishingvietnam', '#fishinglab'],
      }
    }
    return buildSafeTikTokCaptionFallback(script)
  }

  async fetchDraftPayload(input: LlmDraftInput): Promise<LlmDraftFetchResult> {
    try {
      const parsed = await this.generateDraft(input)
      const rawText = typeof parsed === 'string' ? parsed : JSON.stringify(parsed, null, 2)
      if (typeof parsed === 'string') {
        const err = new GeminiJsonParseError('fake non-json', rawText)
        return { ok: false, kind: 'parse_failed', rawText, error: err }
      }
      return { ok: true, rawText, parsed }
    } catch (error) {
      if (error instanceof Error) throw error
      throw new Error(String(error))
    }
  }
}

export function buildFakeDraft(topicOrInput: string | LlmDraftInput): LlmDraft {
  const input: LlmDraftInput =
    typeof topicOrInput === 'string' ? { topic: topicOrInput } : topicOrInput
  const topic = input.topic.trim() || 'chủ đề câu cá ngắn'
  const { pillar, scenes, sharedVisualContext } = buildScenesForTopic({ ...input, topic })
  const firstLine = scenes[0]?.narration.split(/[.!?]/)[0]?.trim() || scenes[0]?.narration || ''
  const hook =
    fitNarrationToCharBudget(firstLine, HOOK_MAX_CHARS) || 'Mở đầu ngắn, rõ ý trong vài giây đầu.'
  return {
    title: trimTitle(`TikTok: ${topic}`),
    hook,
    cta: 'Bình luận trải nghiệm của bạn — mình chỉ chia góc nhìn thực tế.',
    caption: buildFakeCaption(topic, pillar),
    hashtags: hashtagsForPillar(pillar),
    sharedVisualContext,
    scenes,
  }
}

function buildFakeCaption(topic: string, pillar: ReturnType<typeof resolvePillar>): string {
  const label = pillar.replace(/_/g, ' ').toLowerCase()
  const slice = topic.trim().slice(0, 72)
  return `🎣 ${slice} — bạn đang chọn hướng nào?\n\nGóc ${label} thực tế, không lý thuyết suông. Anh em hay áp dụng thế nào ở hồ bạn?`
}

function trimTitle(title: string) {
  return title.length > 80 ? `${title.slice(0, 77)}...` : title
}

function hashtagsForPillar(pillar: ReturnType<typeof resolvePillar>) {
  const common = ['#cauca', '#fishingvietnam']
  const extra: Record<string, string[]> = {
    FISHING: ['#caudem', '#meocau'],
    FISH_FARMING: ['#nuoica', '#aoca'],
    FISH_CARE: ['#cacao', '#bebenuoc'],
    FISHING_GEAR: ['#reviewcau', '#docau'],
    FISH_DISCOVERY: ['#loaica', '#khampha'],
  }
  return [...common, ...(extra[pillar] || ['#fishing'])].slice(0, 5)
}

export type { IdeaSuggestionDto }
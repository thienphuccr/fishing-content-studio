import { Type, type Schema } from '@google/genai'
import type { DraftPlan } from '@fcs/shared'
import {
  geminiNarrationSchemaHints,
  geminiPerSceneNarrationMaxLength,
} from './llm-draft-narration-guidance'
import type { LlmSceneVisualFields } from './llm.types'
import { IMAGE_PROMPT_EN_MIN } from './llm-image-prompt-en'

/** Độ dài tối thiểu — khớp Zod sharedVisualSchema và resolveSceneVisualFields. */
export const DRAFT_SHARED_VISUAL_MIN = {
  setting: 4,
  timeLighting: 4,
  mainSubject: 4,
  equipment: 2,
  imageStyle: 4,
  consistencyNotes: 4,
} as const

export const DRAFT_SHARED_VISUAL_KEYS = Object.keys(
  DRAFT_SHARED_VISUAL_MIN,
) as (keyof typeof DRAFT_SHARED_VISUAL_MIN)[]

export const DRAFT_SCENE_VISUAL_MIN: Record<keyof LlmSceneVisualFields, number> = {
  subject: 4,
  action: 4,
  location: 4,
  timeLighting: 4,
  camera: 4,
  equipment: 2,
  avoid: 4,
}

export const DRAFT_SCENE_VISUAL_KEYS = Object.keys(
  DRAFT_SCENE_VISUAL_MIN,
) as (keyof LlmSceneVisualFields)[]

export function draftStructuralVisualGuidance(): string {
  return `- sharedVisualContext (BẮT BUỘC trong JSON): đủ 6 trường với nội dung có nghĩa (không để trống, không placeholder kiểu "n/a").
  setting, timeLighting, mainSubject, imageStyle, consistencyNotes: mỗi trường ≥4 ký tự; equipment ≥2 ký tự.
- Mỗi cảnh BẮT BUỘC sceneVisual (không chỉ visualDescription) đủ 7 trường:
  subject, action, location, timeLighting, camera (≥4 ký tự); equipment (≥2); avoid (≥4) — avoid ghi cụ thể điều cần tránh khi tạo ảnh (vd. không chữ/watermark trên ảnh, không collage).
- location/timeLighting/equipment có thể trùng ý sharedVisualContext khi cùng bối cảnh; vẫn phải ghi đủ độ dài.
- imagePromptEn mỗi cảnh ≥${IMAGE_PROMPT_EN_MIN} ký tự tiếng Anh.`
}

function geminiStringProp(description: string): Schema {
  return { type: Type.STRING, description }
}

function buildSceneVisualGeminiSchema(): Schema {
  return {
    type: Type.OBJECT,
    description: 'Mô tả hình cho cảnh — tất cả trường bắt buộc, khớp pipeline Zod.',
    properties: {
      subject: geminiStringProp(`≥${DRAFT_SCENE_VISUAL_MIN.subject} ký tự`),
      action: geminiStringProp(`≥${DRAFT_SCENE_VISUAL_MIN.action} ký tự`),
      location: geminiStringProp(`≥${DRAFT_SCENE_VISUAL_MIN.location} ký tự — bối cảnh cụ thể`),
      timeLighting: geminiStringProp(`≥${DRAFT_SCENE_VISUAL_MIN.timeLighting} ký tự`),
      camera: geminiStringProp(`≥${DRAFT_SCENE_VISUAL_MIN.camera} ký tự — góc 9:16`),
      equipment: geminiStringProp(`≥${DRAFT_SCENE_VISUAL_MIN.equipment} ký tự`),
      avoid: geminiStringProp(
        `≥${DRAFT_SCENE_VISUAL_MIN.avoid} ký tự — ví dụ: no text on image, no collage, no watermark`,
      ),
    },
    required: [...DRAFT_SCENE_VISUAL_KEYS],
  }
}

function buildSharedVisualGeminiSchema(): Schema {
  return {
    type: Type.OBJECT,
    description: 'VISUAL bible chung — bắt buộc đầy đủ trường.',
    properties: {
      setting: geminiStringProp(`≥${DRAFT_SHARED_VISUAL_MIN.setting} ký tự`),
      timeLighting: geminiStringProp(`≥${DRAFT_SHARED_VISUAL_MIN.timeLighting} ký tự`),
      mainSubject: geminiStringProp(`≥${DRAFT_SHARED_VISUAL_MIN.mainSubject} ký tự — chủ thể chính video`),
      equipment: geminiStringProp(`≥${DRAFT_SHARED_VISUAL_MIN.equipment} ký tự`),
      imageStyle: geminiStringProp(`≥${DRAFT_SHARED_VISUAL_MIN.imageStyle} ký tự`),
      consistencyNotes: geminiStringProp(`≥${DRAFT_SHARED_VISUAL_MIN.consistencyNotes} ký tự`),
    },
    required: [...DRAFT_SHARED_VISUAL_KEYS],
  }
}

const sceneItemGeminiSchemaPlain: Schema = {
  type: Type.OBJECT,
  properties: {
    narration: { type: Type.STRING },
    screenText: { type: Type.STRING },
    durationSeconds: {
      type: Type.NUMBER,
      description: 'Positive integer seconds only — never a decimal.',
    },
    sceneVisual: buildSceneVisualGeminiSchema(),
    imagePromptEn: geminiStringProp(`English, ≥${IMAGE_PROMPT_EN_MIN} chars`),
  },
  required: ['narration', 'imagePromptEn', 'sceneVisual'],
}

function buildSceneItemGeminiSchemaWithNarrationHints(
  hints: ReturnType<typeof geminiNarrationSchemaHints>,
  perSceneMaxLength: number,
): Schema {
  return {
    type: Type.OBJECT,
    properties: {
      narration: {
        type: Type.STRING,
        maxLength: String(perSceneMaxLength),
        description: `Vietnamese only. ONE beat per scene, 1–2 short sentences. ALL scenes combined ≤${hints.totalMaxChars} chars. Scene 1 ≤~${hints.scene1MaxChars}; middle ≤~${hints.typicalSceneMaxChars}. Not caption/imagePromptEn length.`,
      },
      screenText: { type: Type.STRING },
      durationSeconds: {
        type: Type.NUMBER,
        description: 'Positive integer seconds only — never a decimal.',
      },
      sceneVisual: buildSceneVisualGeminiSchema(),
      imagePromptEn: geminiStringProp(`English, ≥${IMAGE_PROMPT_EN_MIN} chars`),
    },
    required: ['narration', 'imagePromptEn', 'sceneVisual'],
  }
}

export type GeminiDraftResponseSchemaOptions = {
  draftPlan?: DraftPlan
  /** Dùng cho phân bổ ký tự; mặc định draftPlan.targetSceneCount hoặc midpoint sceneMin–sceneMax. */
  targetSceneCount?: number
}

/**
 * Structured output Gemini — đồng bộ field bắt buộc với Zod/materialize (không thay validator Zod).
 */
export function buildGeminiDraftResponseSchema(
  sceneMin: number,
  sceneMax: number,
  options?: GeminiDraftResponseSchemaOptions,
): Schema {
  const min = Math.max(1, Math.floor(sceneMin))
  const max = Math.max(min, Math.floor(sceneMax))
  const sceneCount =
    options?.targetSceneCount ??
    options?.draftPlan?.targetSceneCount ??
    Math.round((min + max) / 2)
  const narrationHints =
    options?.draftPlan != null ? geminiNarrationSchemaHints(options.draftPlan, sceneCount) : null
  const perSceneMaxLength =
    options?.draftPlan != null
      ? geminiPerSceneNarrationMaxLength(options.draftPlan, sceneCount)
      : 0
  const sceneItem = narrationHints
    ? buildSceneItemGeminiSchemaWithNarrationHints(narrationHints, perSceneMaxLength)
    : sceneItemGeminiSchemaPlain
  return {
    type: Type.OBJECT,
    required: ['title', 'hook', 'cta', 'caption', 'hashtags', 'scenes'],
    properties: {
      title: { type: Type.STRING },
      hook: narrationHints
        ? geminiStringProp(
            `≤${narrationHints.hookMaxChars} chars — short TikTok opening; scene 1 narration may briefly extend the same idea.`,
          )
        : { type: Type.STRING },
      cta: { type: Type.STRING },
      caption: { type: Type.STRING },
      hashtags: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        minItems: '3',
        maxItems: '5',
      },
      sharedVisualContext: buildSharedVisualGeminiSchema(),
      scenes: {
        type: Type.ARRAY,
        minItems: String(min),
        maxItems: String(max),
        items: sceneItem,
      },
    },
  }
}

/** Unit test: narration budget trong schema khớp DraftPlan khi truyền draftPlan. */
export function geminiDraftSchemaNarrationHints(schema: Schema): {
  totalMaxChars: number | null
  scene1MaxChars: number | null
  narrationMaxLength: number | null
} {
  const scenes = schema.properties?.scenes as Schema | undefined
  const item = scenes?.items as Schema | undefined
  const narr = item?.properties?.narration as { description?: string } | undefined
  const desc = narr?.description ?? ''
  const totalMatch = desc.match(/(?:combined |Sum of ALL scene narrations )≤(\d+)/i) ?? desc.match(/≤(\d+) chars/)
  const scene1Match = desc.match(/Scene 1 ≤~(\d+)/)
  const maxLen = (narr as { maxLength?: string })?.maxLength
  return {
    totalMaxChars: totalMatch ? Number(totalMatch[1]) : null,
    scene1MaxChars: scene1Match ? Number(scene1Match[1]) : null,
    narrationMaxLength: maxLen != null && maxLen !== '' ? Number(maxLen) : null,
  }
}

/** Kiểm tra schema builder phản ánh contract (unit test). */
export function geminiDraftSchemaStructuralFlags(schema: Schema): {
  requiresSharedVisual: boolean
  sceneVisualRequiredKeys: string[]
  sceneItemRequiresSceneVisual: boolean
} {
  const shared = schema.properties?.sharedVisualContext as Schema | undefined
  const scenes = schema.properties?.scenes as Schema | undefined
  const item = scenes?.items as Schema | undefined
  const sv = item?.properties?.sceneVisual as Schema | undefined
  return {
    requiresSharedVisual: (schema.required ?? []).includes('sharedVisualContext'),
    sceneVisualRequiredKeys: [...(sv?.required ?? [])],
    sceneItemRequiresSceneVisual: (item?.required ?? []).includes('sceneVisual'),
  }
}
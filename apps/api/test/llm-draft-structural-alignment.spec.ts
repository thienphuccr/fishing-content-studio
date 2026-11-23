import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import {
  buildGeminiDraftResponseSchema,
  DRAFT_SCENE_VISUAL_KEYS,
  DRAFT_SHARED_VISUAL_KEYS,
  geminiDraftSchemaStructuralFlags,
} from '../src/modules/llm/llm-draft-structural-contract'
import { DraftPipelineError } from '../src/modules/llm/llm-draft-pipeline'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'
import { runDraftPipelineFromOptions } from '../src/modules/llm/llm-schema'

const sharedOk = {
  setting: 'Bờ biển Việt Nam sau buổi câu',
  timeLighting: 'Chiều mát, ánh vàng dịu',
  mainSubject: 'Cần thủ rửa máy câu',
  equipment: 'Máy câu trolling',
  imageStyle: 'Ảnh tài liệu 9:16',
  consistencyNotes: 'Cùng người và cùng bãi biển',
}

function sceneVisualFull(avoid = 'Không chữ trên ảnh, không collage') {
  return {
    subject: 'Người câu xử lý máy',
    action: 'Rửa sạch máy câu bằng nước',
    location: 'Ven bờ biển đá',
    timeLighting: 'Ánh chiều vàng',
    camera: 'Góc cận tay 9:16',
    equipment: 'Máy + khăn lau',
    avoid,
  }
}

function rawDraftWithScenes(count: number, sceneOverrides?: { avoid?: string }) {
  return {
    title: 'Vệ sinh máy sau câu biển',
    hook: 'Muối biển kẹt máy?',
    cta: 'Rửa nước ngọt ngay sau câu.',
    caption: 'Vì sao nên rửa máy sau câu biển — gọn cho TikTok.',
    hashtags: ['#cauca', '#maycau', '#bien'],
    sharedVisualContext: sharedOk,
    scenes: Array.from({ length: count }, (_, i) => ({
      narration: `Cảnh ${i + 1}: quan sát và thao tác vệ sinh máy câu đúng cách.`,
      screenText: '',
      sceneVisual: sceneVisualFull(sceneOverrides?.avoid),
      imagePromptEn:
        `Photorealistic vertical 9:16 documentary photograph scene ${i + 1}. Angler rinsing spinning reel with fresh water on Vietnamese beach shore. Natural afternoon light. Close-up on hands and reel. No text or watermark on image. Distinct composition per beat.`,
    })),
  }
}

describe('Gemini ↔ Zod structural contract (Wave 2C)', () => {
  it('responseSchema requires full sceneVisual; sharedVisualContext optional ở top-level (khớp Zod)', () => {
    const schema = buildGeminiDraftResponseSchema(6, 7)
    const flags = geminiDraftSchemaStructuralFlags(schema)
    expect(flags.requiresSharedVisual).toBe(false)
    expect(flags.sceneItemRequiresSceneVisual).toBe(true)
    expect(flags.sceneVisualRequiredKeys.sort()).toEqual([...DRAFT_SCENE_VISUAL_KEYS].sort())
    const shared = schema.properties?.sharedVisualContext as { required?: string[] }
    expect(shared.required?.sort()).toEqual([...DRAFT_SHARED_VISUAL_KEYS].sort())
  })

  it('prompt mentions sharedVisualContext và avoid bắt buộc', () => {
    const prompt = buildScriptDraftPrompt({ topic: 'test', targetDurationSec: 30, pillar: 'FISHING_GEAR' })
    expect(prompt).toMatch(/sharedVisualContext.*BẮT BUỘC/s)
    expect(prompt).toMatch(/avoid.*≥4/i)
    expect(prompt).toMatch(/mainSubject/i)
  })

  it('rejects missing sharedVisualContext.mainSubject via Zod', () => {
    const raw = rawDraftWithScenes(6)
    raw.sharedVisualContext = { ...sharedOk, mainSubject: '' }
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    expect(() => runDraftPipelineFromOptions(raw, { plan, durationMode: 'manual' })).toThrow(DraftPipelineError)
    try {
      runDraftPipelineFromOptions(raw, { plan, durationMode: 'manual' })
    } catch (e) {
      expect(e).toMatchObject({ stage: 'structural_parse', errorCode: 'schema_invalid' })
      expect(String(e)).toMatch(/mainSubject/i)
    }
  })

  it('rejects short sceneVisual.avoid as scene_visual_invalid', () => {
    const raw = rawDraftWithScenes(6, { avoid: 'no' })
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    try {
      runDraftPipelineFromOptions(raw, { plan, durationMode: 'manual' })
      expect.unreachable('expected throw')
    } catch (e) {
      expect(e).toBeInstanceOf(DraftPipelineError)
      const err = e as DraftPipelineError
      expect(err.stage).toBe('structural_parse')
      expect(err.errorCode).toBe('scene_visual_invalid')
      expect(err.message).toMatch(/avoid/i)
    }
  })
})
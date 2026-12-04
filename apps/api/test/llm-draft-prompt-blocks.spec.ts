import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import {
  draftPillarImageEnvironmentPhrase,
  draftPillarTechnicalGuidance,
  resolveDraftPromptPillar,
} from '../src/modules/llm/llm-draft-prompt-blocks'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'

const baseInput = {
  topic: 'Chủ đề test',
  targetDurationSec: 30,
  maxScenes: 7,
  visualStyle: 'CINEMATIC_3D' as const,
  targetSceneCount: 7,
}

describe('draft prompt blocks by pillar (Wave 2A)', () => {
  it('resolves pillar from ideaContext when input.pillar missing', () => {
    expect(resolveDraftPromptPillar({ ideaContext: { pillar: 'FISH_CARE' } })).toBe('FISH_CARE')
  })

  it('FISHING_GEAR includes gear terms and fishing environment image', () => {
    const tech = draftPillarTechnicalGuidance('FISHING_GEAR')
    expect(tech).toMatch(/swivel|mono|PE/i)
    expect(draftPillarImageEnvironmentPhrase('FISHING_GEAR')).toMatch(/tackle|rod/i)
    const prompt = buildScriptDraftPrompt({ ...baseInput, pillar: 'FISHING_GEAR' })
    expect(prompt).toContain('FISHING_GEAR')
    expect(prompt).toMatch(/swivel|mono/i)
    expect(prompt).toContain('backend TỰ TÍNH')
  })

  it('FISH_DISCOVERY avoids default gear jargon and uses nature image env', () => {
    const tech = draftPillarTechnicalGuidance('FISH_DISCOVERY')
    expect(tech).toMatch(/thủy sinh|sinh thái/i)
    expect(tech).toMatch(/KHÔNG dùng thuật ngữ đồ câu/i)
    const img = draftPillarImageEnvironmentPhrase('FISH_DISCOVERY')
    expect(img).toMatch(/nature documentary|mangrove|ecology/i)
    expect(img).not.toMatch(/tackle bench/i)

    const prompt = buildScriptDraftPrompt({ ...baseInput, pillar: 'FISH_DISCOVERY' })
    expect(prompt).toMatch(/mangrove|nature documentary/i)
    expect(prompt).not.toMatch(/khóa linh hoạt/)
    expect(prompt).not.toContain('realistic Vietnamese fishing environment')
  })

  it('FISH_CARE focuses on aquarium not casting', () => {
    const prompt = buildScriptDraftPrompt({ ...baseInput, pillar: 'FISH_CARE' })
    expect(prompt).toMatch(/bể|aquarium|chất lượng nước/i)
    expect(prompt).not.toMatch(/fluoro|line twist/)
  })

  it('includes epistemic and hook guidance', () => {
    const prompt = buildScriptDraftPrompt({ ...baseInput, pillar: 'FISHING' })
    expect(prompt).toMatch(/Không lạm dụng.*có thể/i)
    expect(prompt).toMatch(/CÂU NGẮN TRỌN VẸN/)
    expect(prompt).toMatch(/KHÔNG chia thời lượng giả/)
  })

  it('states durationSeconds must be a positive integer', () => {
    const prompt = buildScriptDraftPrompt({ ...baseInput, pillar: 'FISHING_GEAR' })
    expect(prompt).toMatch(/durationSeconds must be a positive integer, never a decimal/i)
  })

  it('includes narration character budget aligned with DraftPlan (Wave 3)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30, maxScenes: 7 })
    const prompt = buildScriptDraftPrompt({ ...baseInput, pillar: 'FISH_DISCOVERY', durationMode: 'manual' })
    expect(prompt).toMatch(/Chi tiết ngân sách|ƯU TIÊN THỜI LƯỢNG/)
    expect(prompt).toContain(`≤${plan.maxNarrationChars} ký tự`)
    expect(prompt).toMatch(/Cảnh 1.*mở/i)
  })
})
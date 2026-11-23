import { resolveDraftPlan } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import {
  collageImagePromptError,
  scrubNegativeImageCompositionTerms,
} from '../src/modules/llm/llm-draft-scene-quality'
import { runDraftPipelineFromOptions } from '../src/modules/llm/llm-schema'

const OK_PROMPT =
  'Photorealistic close up of a clownfish skin surface covered in a protective translucent mucus layer, detailed macro view of fish scales and natural slime coating, deep blue ocean background, soft cinematic lighting, vertical 9:16 format, no text, no multi-panel.'

describe('collageImagePromptError — negatives vs real collage requests', () => {
  it('allows no collage / no multi-panel / avoid collage phrasing', () => {
    expect(collageImagePromptError(OK_PROMPT, 1)).toBeNull()
    expect(
      collageImagePromptError(
        'Single documentary photograph, vertical 9:16, angler at lake, no collage, no watermark.',
        0,
      ),
    ).toBeNull()
    expect(
      collageImagePromptError(
        'Macro shot of reel, not a collage, photorealistic 9:16, without montage.',
        0,
      ),
    ).toBeNull()
    expect(collageImagePromptError('Reef scene 9:16, avoid: collage, sharp focus.', 0)).toBeNull()
  })

  it('scrub removes negative composition terms before pattern scan', () => {
    const scrubbed = scrubNegativeImageCompositionTerms(OK_PROMPT)
    expect(scrubbed.toLowerCase()).not.toMatch(/multi-panel/)
    expect(collageImagePromptError('no collage, no multi-panel', 0)).toBeNull()
  })

  it('rejects true collage / multi-panel generation requests', () => {
    const bad =
      'Vietnamese sea fishing collage contact sheet with multiple panels showing reel steps. Vertical 9:16.'
    expect(collageImagePromptError(bad, 0)).toMatch(/collage/)
    expect(collageImagePromptError('A multi-panel layout of four fishing scenes in one image.', 0)).toMatch(
      /collage/,
    )
    expect(collageImagePromptError('Photorealistic grid of images showing reel setup steps.', 0)).toMatch(
      /collage/,
    )
  })

  it('wave3b Live QA scene 2 imagePromptEn passes scene_distinct collage check', () => {
    expect(collageImagePromptError(OK_PROMPT, 1)).toBeNull()
    const plan = resolveDraftPlan({ targetDurationSec: 30, pillar: 'FISH_DISCOVERY' })
    const raw = buildFakeDraft({ topic: 'cá hề', pillar: 'FISH_DISCOVERY', targetDurationSec: 30 })
    raw.scenes[1]!.imagePromptEn = OK_PROMPT
    expect(() =>
      runDraftPipelineFromOptions(raw, { plan, durationMode: 'manual' }),
    ).not.toThrow(/collage/)
  })
})
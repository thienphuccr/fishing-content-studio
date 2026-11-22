import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
describe('narration soft trim (deprecated 5.8.16)', () => {
  it('parseScriptDraft no longer calls soft trim — narration unchanged when over old budget', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu', targetDurationSec: 30 })
    const last = raw.scenes.length - 1
    const extra = ' thêm'.repeat(15)
    raw.scenes[last]!.narration += extra
    const before = raw.scenes[last]!.narration
    parseScriptDraft(raw, { plan, durationMode: 'manual' })
    expect(raw.scenes[last]!.narration).toBe(before)
  })
})
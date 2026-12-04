import { describe, expect, it, vi } from 'vitest'
import { planVisualEnvironment, readEnvironmentPlan } from '@fcs/shared'
import { persistEnvironmentPlanAndSyncPrompts } from '../src/modules/scripts/environment-plan-apply'

describe('draft create auto environment', () => {
  it('persists AUTO plan and appends Environment clause to scene prompts', async () => {
    const plan = planVisualEnvironment({
      title: 'Kỹ thuật câu ngâm biển sâu',
      narrations: ['Thả mồi trên tàu.', 'Macro dây trên boong.'],
      scenes: [
        { sceneOrder: 1, narration: 'Thả mồi trên tàu.', visualDescription: 'deck wide', imagePromptEn: 'boat deck wide' },
        { sceneOrder: 2, narration: 'Macro dây.', visualDescription: 'macro braid', imagePromptEn: '' },
      ],
    })
    expect(plan.environmentMode).toBe('AUTO')

    const sceneUpdates: string[] = []
    let introOut = ''
    const tx = {
      script: {
        update: vi.fn(async ({ data }: { data: { introduction: string } }) => {
          introOut = data.introduction
        }),
      },
      scriptScene: {
        update: vi.fn(async ({ data }: { data: { imagePromptEn: string } }) => {
          sceneUpdates.push(data.imagePromptEn)
        }),
      },
    }

    const row = {
      id: 'script-1',
      title: 'Kỹ thuật câu ngâm biển sâu',
      hook: 'hook',
      introduction: 'Bản nháp AI.',
      scenes: [
        {
          id: 's1',
          sceneOrder: 1,
          narration: 'Thả mồi trên tàu.',
          visualDescription: 'deck wide',
          imagePromptEn: 'boat deck wide',
        },
        {
          id: 's2',
          sceneOrder: 2,
          narration: 'Macro dây.',
          visualDescription: 'macro braid',
          imagePromptEn: '',
        },
      ],
    }

    const { promptsUpdated } = await persistEnvironmentPlanAndSyncPrompts(tx as never, row, plan)
    expect(promptsUpdated).toBe(2)
    expect(readEnvironmentPlan(introOut)?.primaryEnvironment).toMatch(/Biển|tàu/)
    expect(sceneUpdates.every((p) => /Environment:/i.test(p))).toBe(true)
    expect(sceneUpdates[1]).toContain('macro braid')
  })
})
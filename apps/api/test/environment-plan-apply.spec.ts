import { describe, expect, it, vi } from 'vitest'
import { planVisualEnvironment } from '@fcs/shared'
import { embedEnvironmentPlan } from '@fcs/shared'
import {
  autoApplyEnvironmentPlan,
  countPromptsSynced,
  sceneSkipsImagePromptEnvironmentSync,
  deriveEnvironmentApplyStatus,
  detectVisualBibleEnvironmentConflict,
  embedEnvironmentApplyError,
  environmentNoteForScene,
  readEnvironmentApplyError,
  composeImagePromptWithEnvironment,
  formatVisualBibleSettingLine,
  reconcileVisualBibleSettingOnly,
  scenePromptSyncedWithPlan,
  stripEnvironmentClauseFromPrompt,
} from '../src/modules/scripts/environment-plan-apply'

describe('environment plan apply', () => {
  it('derives applied status only when stored and prompts sync', () => {
    expect(
      deriveEnvironmentApplyStatus({
        stored: true,
        promptsSynced: true,
        conflict: null,
        confidence: 'high',
      }),
    ).toBe('applied')
    expect(
      deriveEnvironmentApplyStatus({
        stored: true,
        promptsSynced: false,
        conflict: null,
        confidence: 'high',
      }),
    ).toBe('needs_review')
    expect(
      deriveEnvironmentApplyStatus({
        stored: false,
        promptsSynced: false,
        conflict: null,
        confidence: 'medium',
      }),
    ).toBe('pending')
  })

  it('detects visual bible conflict with sea primary', () => {
    const plan = planVisualEnvironment({
      title: 'Câu ngâm biển',
      narrations: ['Trên tàu câu ngoài khơi.'],
    })
    const intro = `VISUAL_BIBLE (giữ nhất quán giữa các cảnh):
Bối cảnh: hồ dịch vụ ven hồ nước ngọt
Chủ thể: cần thủ nữ`
    const msg = detectVisualBibleEnvironmentConflict(intro, plan)
    expect(msg).toMatch(/VISUAL_BIBLE/)
  })

  it('flags bench plan when visual bible is farm pond', () => {
    const plan = planVisualEnvironment({
      title: 'Bảo dưỡng máy trên bàn',
      narrations: ['So sánh dây PE trên bàn thao tác.'],
    })
    const intro = `VISUAL_BIBLE (giữ nhất quán):
Bối cảnh: bờ ao nuôi cá tra, mặt nước rộng`
    expect(detectVisualBibleEnvironmentConflict(intro, plan)).toMatch(/VISUAL_BIBLE/)
  })

  it('does not flag bible when setting matches', () => {
    const plan = planVisualEnvironment({
      title: 'Bảo dưỡng máy câu',
      narrations: ['Bảo dưỡng máy trên bàn thao tác.'],
    })
    const intro = `VISUAL_BIBLE (giữ nhất quán):
Bối cảnh: bàn thao tác trong nhà`
    expect(detectVisualBibleEnvironmentConflict(intro, plan)).toBeNull()
  })

  it('reconciles VISUAL_BIBLE setting to plan (giữ chủ thể)', () => {
    const plan = planVisualEnvironment({
      title: 'Câu ngâm biển',
      narrations: ['Trên tàu câu ngoài khơi.'],
    })
    const intro = `VISUAL_BIBLE (giữ nhất quán):
Bối cảnh: hồ dịch vụ ven hồ
Chủ thể: cần thủ nữ
Thiết bị: máy PE`
    const next = reconcileVisualBibleSettingOnly(intro, plan)
    expect(next).toContain('Chủ thể: cần thủ nữ')
    expect(next).toContain(`Bối cảnh: ${formatVisualBibleSettingLine(plan)}`)
    expect(next).not.toContain('hồ dịch vụ')
  })

  it('reconciles bible when primary đúng nhưng mô tả trong ngoặc là biển', () => {
    const plan = planVisualEnvironment({
      title: 'Ao nuôi thiếu oxy',
      narrations: ['Quan sát mặt nước ao nuôi.'],
    })
    const intro = `VISUAL_BIBLE:
Bối cảnh: Ao nuôi (Boong tàu, vùng biển và kỹ thuật câu nước mặn)
Chủ thể: người quản ao`
    const next = reconcileVisualBibleSettingOnly(intro, plan)
    expect(next).toContain(`Bối cảnh: ${formatVisualBibleSettingLine(plan)}`)
    expect(next).toContain('Chủ thể: người quản ao')
    expect(next).not.toMatch(/Boong|biển/)
  })

  it('records apply errors on introduction without silent fallback', () => {
    const intro = 'Bản nháp AI.'
    const withErr = embedEnvironmentApplyError(intro, 'DB timeout')
    expect(readEnvironmentApplyError(withErr)).toBe('DB timeout')
    expect(
      deriveEnvironmentApplyStatus({
        stored: false,
        promptsSynced: false,
        conflict: null,
        confidence: 'medium',
        lastError: 'DB timeout',
      }),
    ).toBe('error')
  })

  it('does not auto-apply over a manual stored plan', async () => {
    const manualPlan = planVisualEnvironment({
      title: 'Bàn dây',
      narrations: ['So sánh trên bàn.'],
      manual: { primaryEnvironment: 'Bến thuyền nhỏ', environmentDescription: 'Tùy chỉnh' },
    })
    const intro = embedEnvironmentPlan('intro', manualPlan)
    const tx = { script: { update: vi.fn() }, scriptScene: { update: vi.fn() } }
    const row = {
      id: 's',
      title: 'Bàn dây',
      hook: '',
      introduction: intro,
      scenes: [],
    }
    const result = await autoApplyEnvironmentPlan(tx as never, row, [])
    expect(result.plan.primaryEnvironment).toBe('Bến thuyền nhỏ')
    expect(tx.script.update).not.toHaveBeenCalled()
  })

  it('fixes primary/description mismatch for manual Ao nuôi preset', () => {
    const plan = planVisualEnvironment({
      title: 'Ao nuôi thiếu oxy',
      narrations: ['Quan sát mặt nước ao nuôi.'],
      manual: {
        primaryEnvironment: 'Ao nuôi',
        environmentDescription: 'Boong tàu, vùng biển và kỹ thuật câu nước mặn.',
      },
    })
    expect(plan.primaryEnvironment).toBe('Ao nuôi')
    expect(plan.environmentDescription).toMatch(/Bờ ao nuôi|ao nuôi/i)
    expect(plan.environmentDescription).not.toMatch(/Boong|biển/)
  })

  it('strip removes consistency before Environment and sync 3x is stable', () => {
    const base = 'Pond shore documentary wide shot, 9:16'
    const note =
      'Environment: Ao nuôi. Bờ ao nuôi. Keep person, clothes, tackle, time of day and light consistent.'
    const legacy = `${base} Keep person, clothes, tackle, time of day and light consistent. ${note}`
    expect(stripEnvironmentClauseFromPrompt(legacy)).toBe(base)

    let prompt = legacy
    for (let i = 0; i < 3; i++) {
      prompt = composeImagePromptWithEnvironment(prompt, note)
    }
    const once = composeImagePromptWithEnvironment(base, note)
    expect(prompt).toBe(once)
    expect((prompt.match(/Keep person, clothes, tackle/g) ?? []).length).toBe(1)
  })

  it('syncs scene prompts with per-scene environment notes', () => {
    const plan = planVisualEnvironment({
      title: 'Câu ngâm biển',
      narrations: ['Thả mồi trên tàu.', 'Macro dây trên boong.'],
      scenes: [
        { sceneOrder: 1, narration: 'Thả mồi trên tàu.' },
        { sceneOrder: 2, narration: 'Macro dây trên boong.', visualDescription: 'không người' },
      ],
    })
    const note1 = environmentNoteForScene(plan, 1)
    const prompt1 = `${stripEnvironmentClauseFromPrompt('wide boat deck')} ${note1}`
    expect(scenePromptSyncedWithPlan(prompt1, plan, 1)).toBe(true)
    const counts = countPromptsSynced(
      [
        { id: 'a', sceneOrder: 1, narration: '', visualDescription: '', imagePromptEn: prompt1 },
        { id: 'b', sceneOrder: 2, narration: '', visualDescription: '', imagePromptEn: 'no env' },
      ],
      plan,
    )
    expect(counts.synced).toBe(1)
    expect(counts.total).toBe(2)
  })

  it('excludes VIDEO scenes with valid MP4 from prompt sync counts', () => {
    const plan = planVisualEnvironment({
      title: 'Mixed',
      narrations: ['On boat.', 'Macro reel.'],
    })
    const videoScene = {
      id: 'v',
      sceneOrder: 1,
      duration: 5,
      narration: '',
      visualDescription: '',
      imagePromptEn: 'legacy prompt without Environment marker',
      renderMediaKind: 'VIDEO' as const,
      footageAssetId: 'f1',
      footage: { id: 'f1', durationMs: 4000 },
    }
    expect(sceneSkipsImagePromptEnvironmentSync(videoScene)).toBe(true)
    const counts = countPromptsSynced(
      [
        videoScene,
        {
          id: 'i',
          sceneOrder: 2,
          narration: '',
          visualDescription: '',
          imagePromptEn: composeImagePromptWithEnvironment(
            'wide shot',
            environmentNoteForScene(plan, 2),
          ),
        },
      ],
      plan,
    )
    expect(counts.total).toBe(1)
    expect(counts.synced).toBe(1)
    expect(
      deriveEnvironmentApplyStatus({
        stored: true,
        promptsSynced: counts.synced === counts.total,
        conflict: null,
        confidence: 'high',
      }),
    ).toBe('applied')
  })
})
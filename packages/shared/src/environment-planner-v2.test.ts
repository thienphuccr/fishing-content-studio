import { describe, expect, it } from 'vitest'
import {
  debugEnvironmentPlannerScores,
  embedEnvironmentPlan,
  planVisualEnvironment,
  readEnvironmentPlan,
  stripEnvironmentPlan,
} from './environment-planner-v2'

const peScenes = [
  { sceneOrder: 1, narration: 'Dây 4 sợi hay 8 sợi bền hơn?' },
  { sceneOrder: 2, narration: 'Điểm khác biệt chính là số bó sợi được bện thành dây.' },
  { sceneOrder: 6, narration: 'Dây 8 sợi thường chạy qua khoen êm hơn.' },
]

describe('environment planner v2', () => {
  it('does not default PE line comparison to a lake', () => {
    const plan = planVisualEnvironment({
      title: 'So sánh dây PE 4 sợi và 8 sợi cho máy câu',
      narrations: peScenes.map((s) => s.narration),
      scenes: peScenes,
    })
    expect(plan.primaryEnvironment).not.toMatch(/Hồ/)
    expect(plan.primaryEnvironment).toMatch(/Bàn|thao tác/)
  })

  it('picks sea for squid topic', () => {
    const plan = planVisualEnvironment({
      title: 'Câu mực đêm trên tàu',
      narrations: ['Thả mực giả khi tàu câu trôi.'],
    })
    expect(plan.primaryEnvironment).toMatch(/Biển/)
  })

  it('keeps reel maintenance on a bench', () => {
    const plan = planVisualEnvironment({
      title: 'Bảo dưỡng máy câu sau buổi đi',
      narrations: ['Tra dầu máy và kiểm tra dây.'],
    })
    expect(plan.primaryEnvironment).toMatch(/Bàn|bảo dưỡng/)
  })

  it('does not move a river topic to the sea', () => {
    const plan = planVisualEnvironment({
      title: 'Câu cá sông mùa nước đổ',
      narrations: ['Đứng bờ sông, quan sát dòng chảy.'],
    })
    expect(plan.primaryEnvironment).toMatch(/Sông/)
    expect(plan.primaryEnvironment).not.toMatch(/Biển/)
  })

  it('handles an unseen topic without forcing a lake', () => {
    const plan = planVisualEnvironment({
      title: 'Cách bảo quản lưỡi câu trong hộp',
      topicHint: 'NEW_PILLAR_XYZ',
      narrations: ['Phân ngăn hộp để lưỡi không gỉ.'],
    })
    expect(plan.primaryEnvironment).not.toMatch(/Hồ/)
  })

  it('avoids repeating a non-required environment across recent videos', () => {
    const history = ['Hồ / ao nước ngọt', 'Hồ / ao nước ngọt', 'Hồ / ao nước ngọt']
    const plan = planVisualEnvironment({
      title: 'Mồi giả và dây PE trên bàn',
      narrations: ['So dây PE và mồi giả trên bàn thao tác, không ra hồ.'],
      recentPrimaryEnvironments: history,
    })
    expect(plan.warnings.some((w) => /lặp|Chưa có/.test(w)) || plan.primaryEnvironment).toBeTruthy()
    expect(plan.primaryEnvironment).not.toBe('Hồ / ao nước ngọt')
  })

  it('keeps required freshwater even if recent videos used it', () => {
    const plan = planVisualEnvironment({
      title: 'Câu hồ dịch vụ buổi sáng',
      narrations: ['Chọn chòi ven hồ câu.'],
      recentPrimaryEnvironments: ['Hồ / ao nước ngọt', 'Hồ / ao nước ngọt'],
    })
    expect(plan.primaryEnvironment).toMatch(/Hồ/)
    expect(plan.warnings.some((w) => w.includes('Giữ'))).toBe(true)
  })

  it('accepts manual override and round-trips storage without dropping bible text', () => {
    const plan = planVisualEnvironment({
      title: 'Dây PE',
      narrations: ['So bó sợi.'],
      manual: { primaryEnvironment: 'Bến thuyền nhỏ', environmentDescription: 'Bến gỗ, không hồ dịch vụ.' },
    })
    expect(plan.environmentMode).toBe('MANUAL')
    const intro = embedEnvironmentPlan('VISUAL_BIBLE (giữ):\nBối cảnh: bàn', plan)
    expect(stripEnvironmentPlan(intro)).toContain('VISUAL_BIBLE')
    expect(readEnvironmentPlan(intro)?.primaryEnvironment).toBe('Bến thuyền nhỏ')
  })

  it('marks no-human macro scenes', () => {
    const plan = planVisualEnvironment({
      title: 'Dây PE macro',
      narrations: ['Cận cảnh bó sợi.'],
      scenes: [
        {
          sceneOrder: 2,
          narration: 'Macro bó sợi trên bàn.',
          visualDescription: 'Avoid: không người',
          imagePromptEn: 'macro braid, no anglers',
        },
      ],
    })
    expect(plan.sceneEnvironmentAssignments[0]?.kind).toBe('no_human')
    expect(plan.sceneEnvironmentAssignments[0]?.includeHuman).toBe(false)
  })

  it('rejects invalid stored json', () => {
    expect(readEnvironmentPlan('---ENVIRONMENT_PLAN_V2---\nnot-json\n---END_ENVIRONMENT_PLAN_V2---')).toBeNull()
  })

  it('picks offshore boat for deep slow jig title (Lab #11 class)', () => {
    const title = 'Kỹ thuật câu ngâm biển sâu 100–150 m'
    const scenes = [
      { sceneOrder: 1, narration: 'Ngâm biển sâu đòi hỏi nhịp kéo ổn định trên tàu câu.' },
      { sceneOrder: 2, narration: 'Chuẩn bị dây PE và máy câu trên boong tàu.' },
      { sceneOrder: 3, narration: 'Thả mồi xuống tầng 120 m, quan sát dòng chảy.' },
      { sceneOrder: 4, narration: 'Macro khoen và cuộn dây khi không người trong khung hình.' },
    ]
    const plan = planVisualEnvironment({ title, narrations: scenes.map((s) => s.narration), scenes })
    const dbg = debugEnvironmentPlannerScores({ title, narrations: scenes.map((s) => s.narration), scenes })

    expect(plan.primaryEnvironment).toMatch(/Biển|tàu/)
    expect(plan.primaryEnvironment).not.toMatch(/^Bàn/)
    expect(dbg.chosenPrimaryId).toBe('sea')
    expect(dbg.offshoreFieldHits).toBeGreaterThan(0)

    const envs = plan.sceneEnvironmentAssignments.map((a) => a.environment)
    expect(envs.some((e) => /Boong|Biển|tàu/i.test(e))).toBe(true)
    expect(envs.some((e) => /macro|thiết bị/i.test(e))).toBe(true)
  })

  it('picks sea for slow jig offshore', () => {
    const plan = planVisualEnvironment({
      title: 'Slow jig ngoài khơi buổi chiều',
      narrations: ['Kéo nhịp jig trên boong tàu khi sóng nhẹ.'],
    })
    expect(plan.primaryEnvironment).toMatch(/Biển|tàu/)
  })

  it('varies scene environments for offshore script', () => {
    const scenes = [
      { sceneOrder: 1, narration: 'Tàu câu rời bến ra khơi.' },
      { sceneOrder: 2, narration: 'Kiểm tra máy câu và cuộn PE trên boong.' },
      { sceneOrder: 3, narration: 'Thả mồi ngâm xuống 150 m.' },
    ]
    const plan = planVisualEnvironment({
      title: 'Câu ngâm độ sâu',
      scenes,
      narrations: scenes.map((s) => s.narration),
    })
    const unique = new Set(plan.sceneEnvironmentAssignments.map((a) => a.environment))
    expect(unique.size).toBeGreaterThan(1)
  })

  it('picks farm pond when bible and scenes are aquaculture', () => {
    const introSetting = 'Bờ ao nuôi cá tra, mặt nước bình yên'
    const scenes = [
      { sceneOrder: 1, narration: 'Quan sát mặt nước ao nuôi buổi sáng.', visualDescription: 'Location: bờ ao nuôi' },
      { sceneOrder: 2, narration: 'Bật sục khí khi cá nổi.', visualDescription: 'Location: bờ ao' },
      { sceneOrder: 3, narration: 'Cho ăn đúng khẩu phần.', visualDescription: 'Location: ao nuôi' },
    ]
    const plan = planVisualEnvironment({
      title: 'Dấu hiệu thiếu oxy ở ao nuôi',
      visualBibleSetting: introSetting,
      scenes,
      narrations: scenes.map((s) => s.narration),
    })
    expect(plan.primaryEnvironment).toMatch(/Ao nuôi/)
    expect(plan.primaryEnvironment).not.toMatch(/^Bàn/)
  })

  it('picks lake for pond fishing', () => {
    const plan = planVisualEnvironment({
      title: 'Câu hồ dịch vụ',
      narrations: ['Chọn góc ven hồ câu sáng sớm.'],
    })
    expect(plan.primaryEnvironment).toMatch(/Hồ/)
  })
})

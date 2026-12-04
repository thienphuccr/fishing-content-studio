import { describe, expect, it } from 'vitest'
import { runProductionPreflight } from './production-qa-preflight'
import { formatProductionPack } from './production-pack'
import {
  buildSceneImageContracts,
  detectSceneContentConflicts,
  formatSceneContractForPack,
  normalizeMustNotShowForChatGptExport,
  stripChatGptOverlayNegativeClauses,
  stripFluxBackgroundNegativeClauses,
} from './scene-image-contract'

const baseIntro = `VISUAL_BIBLE (giữ):
Bối cảnh: tàu câu biển
Thiết bị: Cần biển, máy ngang
Chủ thể: cần thủ nam`

describe('production qa preflight', () => {
  it('blocks máy ngang + spinning reel', () => {
    const report = runProductionPreflight({
      id: 's1',
      title: 'Câu ngâm biển sâu 100-150m',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 5,
          narration: 'Khi thu dây từ độ sâu, quay tay đều.',
          screenText: 'Thu dây',
          visualDescription: 'Equipment: máy câu ngang, cần biển',
          imagePromptEn: 'spinning reel on boat rod',
          duration: 7,
        },
      ],
    })
    expect(report.blockerCount).toBeGreaterThan(0)
    expect(report.findings.some((f) => f.code === 'reel_terminology')).toBe(true)
  })

  it('passes valid offshore scene without spinning', () => {
    const report = runProductionPreflight({
      id: 's2',
      title: 'Câu ngâm biển',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 5,
          narration: 'Khi thu dây, quay tay đều có thể giữ căng dây.',
          screenText: 'Thu dây',
          visualDescription: 'Equipment: máy câu ngang',
          imagePromptEn: 'saltwater conventional overhead reel on boat rod',
          duration: 7,
        },
      ],
    })
    expect(report.readyForProduction).toBe(true)
  })

  it('blocks fish showcase during retrieve narration', () => {
    const report = runProductionPreflight({
      id: 's3',
      title: 'Câu biển',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 1,
          narration: 'Khi thu dây từ độ sâu.',
          screenText: 'Thu dây',
          visualDescription: 'Action: cầm cá lớn',
          imagePromptEn: 'angler holding big fish',
          duration: 6,
        },
      ],
    })
    expect(report.findings.some((f) => f.code === 'action_fish_mismatch')).toBe(true)
  })

  it('builds contracts with mustNotShow for horizontal reel', () => {
    const contracts = buildSceneImageContracts(baseIntro, [
      {
        sceneOrder: 1,
        narration: 'n',
        screenText: 't',
        visualDescription: 'Equipment: máy câu ngang · Avoid: không chữ',
        imagePromptEn: 'conventional overhead',
        duration: 5,
      },
    ])
    expect(contracts[0]!.mustNotShow.some((m) => /spinning/i.test(m))).toBe(true)
  })

  it('production pack is self-contained', () => {
    const report = runProductionPreflight({
      id: 'x',
      title: 'T',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 1,
          narration: 'n',
          screenText: 's',
          visualDescription: 'Subject: tàu',
          imagePromptEn: 'boat',
          duration: 5,
        },
      ],
    })
    const script = {
      id: 'x',
      title: 'T',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 1,
          narration: 'n',
          screenText: 's',
          visualDescription: 'Subject: tàu',
          imagePromptEn: 'boat',
          duration: 5,
        },
      ],
    }
    const pack = formatProductionPack(script, report)
    expect(pack).toContain('PRODUCTION PACK')
    expect(pack).toContain('logo')
    expect(pack).toContain('CHATGPT — WORKFLOW')
    expect(pack).toContain('FISH & TREE')
  })

  it('warns foam-only filter/organic diagnosis', () => {
    const report = runProductionPreflight({
      id: 'aq1',
      title: 'Bọt bể cá',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 3,
          narration: 'Bọt lâu tan trên mặt nước chính là lọc quá tải do hữu cơ dư thừa.',
          screenText: 'Bọt bể',
          visualDescription: 'Subject: bọt mặt bể',
          imagePromptEn: 'aquarium surface foam',
          duration: 6,
        },
      ],
    })
    expect(report.findings.some((f) => f.code === 'aquarium_foam_diagnosis')).toBe(true)
  })

  it('does not suggest screen_text drift for đong thức ăn vs điều chỉnh lượng', () => {
    const report = runProductionPreflight({
      id: 'feed5',
      title: 'Cho ăn',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 5,
          narration: 'Nên điều chỉnh lượng thức ăn mỗi ngày theo mức ăn thực tế của cá.',
          screenText: 'Đong thức ăn',
          visualDescription: 'Action: đong thức ăn · Equipment: muỗng đong',
          imagePromptEn: 'measuring fish food scoop aquarium',
          duration: 6,
        },
      ],
    })
    expect(report.findings.some((f) => f.code === 'screen_text_alignment')).toBe(false)
  })

  it('blocks maintenance narration with passive clean-tank visual only', () => {
    const report = runProductionPreflight({
      id: 'maint6',
      title: 'Bảo dưỡng',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 6,
          narration: 'Cuối tuần nhớ thay nước một phần và vệ sinh lọc cẩn thận.',
          screenText: 'Thay nước, vệ sinh lọc',
          visualDescription: 'Subject: bể cá sạch đẹp, nước trong',
          imagePromptEn: 'pristine clean aquarium, crystal clear water, no people',
          duration: 6,
        },
      ],
    })
    expect(report.findings.some((f) => f.code === 'narration_visual_maintenance_mismatch')).toBe(true)
  })

  it('strips overlay-conflicting Avoid clauses in pack export', () => {
    expect(normalizeMustNotShowForChatGptExport(['no text, no logo, no watermark'])).toEqual([])
    expect(stripChatGptOverlayNegativeClauses('avoid clutter, no logo, no text')).toBe('avoid clutter')
    expect(stripChatGptOverlayNegativeClauses('macro fish, no text on image, no collage')).toBe(
      'macro fish, no collage',
    )
    expect(stripChatGptOverlayNegativeClauses('aquarium, no text, on image')).toBe('aquarium')
  })

  it('skips action_prompt_drift when feeding prep matches hand/food EN prompt', () => {
    const conflicts = detectSceneContentConflicts([
      {
        sceneOrder: 5,
        narration: 'Chuẩn bị đong thức ăn trước khi rải.',
        screenText: 'Đong thức ăn',
        visualDescription: 'Action: tay cầm thức ăn, đong · Subject: bể cá',
        imagePromptEn: 'hand holding fish food scoop over aquarium',
        duration: 6,
      },
    ])
    expect(conflicts.some((c) => c.code === 'action_prompt_drift')).toBe(false)
  })

  it('warns bio filter tap rinse without tank water', () => {
    const report = runProductionPreflight({
      id: 'bio1',
      title: 'Lọc',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 4,
          narration: 'Rửa vật liệu lọc sinh học dưới vòi nước máy cho sạch.',
          screenText: 'Rửa lọc',
          visualDescription: 'Action: rửa filter media dưới tap water',
          imagePromptEn: 'rinse bio filter under tap water',
          duration: 6,
        },
      ],
    })
    expect(report.findings.some((f) => f.code === 'equipment_maintenance_protocol')).toBe(true)
  })

  it('strips Flux no-text clauses in pack contract export only', () => {
    expect(stripFluxBackgroundNegativeClauses('macro fish, no text, no watermark')).toBe('macro fish')
    const contracts = buildSceneImageContracts(baseIntro, [
      {
        sceneOrder: 1,
        narration: 'n',
        screenText: 's',
        visualDescription: 'Subject: tàu',
        imagePromptEn: 'boat, no text',
        duration: 5,
      },
    ])
    const block = formatSceneContractForPack(contracts[0]!)
    expect(block).not.toMatch(/\bno text\b/i)
    expect(block).toContain('boat')
  })

  it('warns cross-scene observation to unhedged mechanism', () => {
    const report = runProductionPreflight({
      id: 'xs1',
      title: 'Dấu hiệu',
      introduction: baseIntro,
      scenes: [
        {
          sceneOrder: 1,
          narration: 'Bọt trắng nổi dày ở viền mặt nước.',
          screenText: 'Bọt',
          visualDescription: 'Subject: bọt',
          imagePromptEn: 'foam',
          duration: 5,
        },
        {
          sceneOrder: 2,
          narration: 'Đây là dấu hiệu chất hữu cơ hòa tan bị dư thừa.',
          screenText: 'Hữu cơ',
          visualDescription: 'Subject: bể',
          imagePromptEn: 'tank',
          duration: 5,
        },
        {
          sceneOrder: 3,
          narration: 'Hệ thống lọc chưa xử lý kịp lượng chất thải này.',
          screenText: 'Lọc',
          visualDescription: 'Subject: filter',
          imagePromptEn: 'filter',
          duration: 5,
        },
      ],
    })
    expect(report.findings.some((f) => f.code === 'cross_scene_causal_weak')).toBe(true)
  })

  it('blocks legacy Fishing Lab logo reference on FT default pack', () => {
    const report = runProductionPreflight({
      id: 'ft1',
      title: 'Oxy ao nuôi',
      introduction: 'Logo: apps/web/public/logo.png',
      scenes: [
        {
          sceneOrder: 1,
          narration: 'Có thể quan sát nước đục.',
          screenText: 'Nước đục',
          visualDescription: 'Subject: ao',
          imagePromptEn: 'pond, no text',
          duration: 5,
        },
      ],
    })
    expect(report.findings.some((f) => f.code === 'brand_logo_legacy')).toBe(true)
  })
})
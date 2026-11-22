import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import {
  narrationsOverlapTooMuch,
  sceneVisualTooSimilar,
  technicalOverassertError,
  validateDraftSceneDistinctness,
} from '../src/modules/llm/llm-draft-scene-quality'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { IMAGE_PROMPT_EN_MIN } from '../src/modules/llm/llm-image-prompt-en'

const SHARED = {
  setting: 'Ao hồ ven làng Việt Nam',
  timeLighting: 'Sáng sớm',
  mainSubject: 'Cần thủ',
  equipment: 'Cần máy câu',
  imageStyle: 'Photorealistic',
  consistencyNotes: 'Cùng nhân vật và tông màu',
}

function visual(action: string, subject = 'Cần thủ') {
  return `Subject: ${subject}. Action: ${action}. Location: Bờ ao. Time/lighting: Sáng. Camera: Trung cảnh. Equipment: Cần máy. Avoid: cartoon.`
}

function enPrompt(action: string, suffix: string) {
  const core = `Photorealistic vertical 9:16 documentary photograph. ${action}. Realistic Vietnamese fishing. ${suffix}. No text.`
  return core.length >= IMAGE_PROMPT_EN_MIN ? core : `${core} ${'detail '.repeat(12)}`
}

function sceneRow(
  narration: string,
  action: string,
  screenText: string,
  enSuffix: string,
  durationSeconds = 4,
) {
  return {
    narration,
    screenText,
    durationSeconds,
    visualDescription: visual(action),
    imagePromptEn: enPrompt(action, enSuffix),
  }
}

function padScenesToPlan(
  scenes: ReturnType<typeof sceneRow>[],
  plan: ReturnType<typeof resolveDraftPlan>,
): ReturnType<typeof sceneRow>[] {
  if (scenes.length >= plan.sceneMin) return scenes
  const padded = [...scenes]
  const extras = [
    ['Ghi chú nhanh trên điện thoại.', 'Ghi chú', 'Kiểm tra lưỡi dao', 'note pad'],
    ['So sánh với lần câu trước, không kết luận vội.', 'So sánh', 'Xem lại thùng đồ', 'compare gear'],
    ['An toàn trước: tắt nguồn khi tra dầu/mỡ.', 'An toàn', 'Tắt công tắc', 'safety off'],
  ] as const
  let i = 0
  while (padded.length < plan.sceneMin) {
    const [narration, screenText, action, suffix] = extras[i % extras.length]!
    padded.push(sceneRow(narration, action, screenText, `${suffix}-${padded.length}`))
    i += 1
  }
  return padded
}

function draftForTopic(title: string, hook: string, scenes: ReturnType<typeof sceneRow>[]) {
  return {
    title,
    hook,
    cta: 'Lưu lại để xem lại bước kiểm tra.',
    caption: `${title.slice(0, 80)} — góc thực tế.`,
    hashtags: ['#cauca', '#fishingvietnam', '#meocau'],
    sharedVisualContext: SHARED,
    scenes,
  }
}

describe('llm draft scene quality', () => {
  it('detects technical overassert', () => {
    expect(technicalOverassertError('Nguyên nhân chính là do trục mòn.', 1)).toMatch(/khẳng định/)
    expect(technicalOverassertError('Có thể do trục cần kêu khi khô.', 1)).toBeNull()
  })

  it('detects narration overlap across non-adjacent scenes', () => {
    const a =
      'Giữa trưa cá thường ít cắn khi nước ấm, nên giảm nhịp thả và quan sát thêm.'
    const b =
      'Giữa trưa cá thường ít cắn khi nước ấm, đừng vội đổi mồi vì có thể chỉ là nhiệt nước.'
    expect(narrationsOverlapTooMuch(a, b)).toBe(true)
  })

  it('rejects duplicate Action/Subject visuals', () => {
    const a = {
      visualDescription: visual('Quan sát mồi nổi'),
      imagePromptEn: enPrompt('observing floating bait', 'wide shot'),
    }
    const b = {
      visualDescription: visual('Quan sát mồi nổi'),
      imagePromptEn: enPrompt('observing floating bait', 'close-up only'),
    }
    expect(sceneVisualTooSimilar(a, b)).toBe(true)
    const c = {
      visualDescription: visual('Thả mồi nhẹ'),
      imagePromptEn: enPrompt('casting bait gently', 'medium shot'),
    }
    expect(sceneVisualTooSimilar(a, c)).toBe(false)
  })

  it('accepts máy câu tiếng lạo xạo progression draft', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const core = [
      sceneRow('Nghe tiếng lạo khi quay tay — ghi nhận chứ chưa kết luận.', 'Lắng nghe tiếng máy', 'Tiếng lạo', 'listen reel'),
      sceneRow('Có thể do trục hoặc ổ bi khô — thử xoay tay nhẹ.', 'Xoay tay kiểm tra', 'Trục/bi', 'spin handle'),
      sceneRow('Tra mỡ đúng điểm, không nhồi nhầm chỗ.', 'Bôi mỡ vòng bi', 'Bôi mỡ', 'grease bearing'),
      sceneRow('Quay thử vài vòng xem tiếng có giảm.', 'Quay tay thử', 'Quay thử', 'test spin'),
      sceneRow('Nếu vẫn kêu, có thể cần xem tại hãng.', 'Đóng hộp cần', 'Theo dõi', 'close housing'),
    ]
    const raw = draftForTopic(
      'Máy câu ngang kêu lạo xạo — kiểm tra gì trước?',
      'Tiếng lạo không phải lúc nào cũng do cá.',
      padScenesToPlan(core, plan),
    )
    expect(() => parseScriptDraft(raw, plan)).not.toThrow()
  })

  it('accepts cá nổi đầu sáng sớm draft', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const core = [
      sceneRow('Sáng sớm thấy cá rình mặt nước.', 'Quan sát mặt ao', 'Sáng sớm', 'dawn surface'),
      sceneRow('Nhiều khi là đổi tầng oxy, chưa chắc đói.', 'Chiếu đèn mặt nước', 'Tầng oxy', 'oxygen layer'),
      sceneRow('Soi bọt và nhịp thả, có thể thử nhịp chậm.', 'Cầm mồi thả nhẹ', 'Nhịp chậm', 'slow pitch'),
      sceneRow('Nếu không cắn, có thể chờ nắng nhẹ hơn.', 'Ngồi quan sát bờ', 'Chờ nắng', 'wait sun'),
    ]
    const raw = draftForTopic(
      'Cá nổi đầu sáng sớm — có phải lúc nào cũng đói?',
      'Sáng sớm thấy nổi bọt — đừng vội đổi mồi.',
      padScenesToPlan(core, plan),
    )
    expect(() => parseScriptDraft(raw, plan)).not.toThrow()
  })

  it('accepts PE vs mono draft', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const core = [
      sceneRow('PE nhạy, mono có độ giãn khác.', 'So sánh cuộn dây', 'Hai cuộn', 'spool compare'),
      sceneRow('Câu đánh đáy biển thường ưu tiên PE.', 'Thả chì biển', 'Đáy biển', 'surf cast'),
      sceneRow('Câu đơn ao nhỏ mono có thể dễ kiểm soát.', 'Gánh đơn ven bờ', 'Ao nhỏ', 'pond float'),
      sceneRow('Chọn theo địa hình, không một loại cho mọi chỗ.', 'Gấp dây vào túi', 'Chọn dây', 'pack line'),
    ]
    const raw = draftForTopic(
      'Dây PE và mono — khi nào cần mỗi loại?',
      'PE mỏng nhưng mono đôi khi êm tay hơn.',
      padScenesToPlan(core, plan),
    )
    expect(() => parseScriptDraft(raw, plan)).not.toThrow()
  })

  it('accepts discovery fish topic draft', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 25 })
    const core = [
      sceneRow('Cá chép cỏ thường kiếm vùng mát.', 'Quan sát bụi ven bờ', 'Cá chép cỏ', 'grass carp'),
      sceneRow('Rìa bóng mát có thể có oxy tốt hơn giữa trưa.', 'Đứng rìa bóng', 'Rìa bóng', 'shade edge'),
      sceneRow('Quan sát trước khi thả mồi đặt.', 'Thả mồi thăm dò', 'Thăm dò', 'probe cast'),
    ]
    const hook = 'Bụi lách chưa chắc là điểm tốt nhất.'
    const coreWithHook = core.map((row, i) =>
      i === 0 ? { ...row, narration: `${hook} ${row.narration}` } : row,
    )
    const raw = draftForTopic(
      'Cá chép cỏ thích chỗ nào trong ao?',
      hook,
      padScenesToPlan(coreWithHook, plan),
    )
    expect(() => parseScriptDraft(raw, plan)).not.toThrow()
  })

  it('rejects repeated narration in 5-scene draft', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const line = 'Dòng xiết khiến chì trôi — xem setup trước khi thả.'
    const raw = draftForTopic('Chì trôi', 'Chì trôi?', [
      sceneRow(line, 'A1', '1', 'shot a'),
      sceneRow('Chì tròn có thể cản dòng.', 'A2', '2', 'shot b'),
      sceneRow(line, 'A3', '3', 'shot c'),
      sceneRow('Thử chì dẹt.', 'A4', '4', 'shot d'),
      sceneRow('Quan sát điểm thả.', 'A5', '5', 'shot e'),
    ])
    expect(() => parseScriptDraft(raw, plan)).toThrow(/trùng ý|Lời thoại bị lặp/)
  })

  it('fake draft still passes distinctness', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({
      topic: 'Máy câu ngang tiếng lạo xạo',
      targetDurationSec: 30,
    })
    const draft = parseScriptDraft(raw, plan)
    expect(() => validateDraftSceneDistinctness(draft)).not.toThrow()
    expect(draft.scenes.length).toBeGreaterThanOrEqual(plan.sceneMin)
  })
})
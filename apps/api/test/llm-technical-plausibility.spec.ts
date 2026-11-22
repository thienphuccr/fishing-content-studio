import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import {
  ideaTechnicalPlausibilityError,
  technicalPlausibilityError,
  validateDraftTechnicalPlausibility,
} from '../src/modules/llm/llm-technical-plausibility'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'

describe('llm technical plausibility', () => {
  it('rejects heavy bait as certain twist cause', () => {
    const bad =
      'Mồi nặng bay trong không khí là nguyên nhân chính khiến dây trục bị xoắn tít sau vài cú ném.'
    expect(technicalPlausibilityError(bad, 'Test')).toMatch(/mồi|xoắn|nhân quả/)
  })

  it('rejects rotor spinning as certain twist cause', () => {
    const bad =
      'Rotor máy đứng quay khi thu dây chính là nguyên nhân gây xoắn tít trên spool.'
    expect(technicalPlausibilityError(bad, 'Test')).toMatch(/rotor|Rotor/)
  })

  it('rejects vague khóa linh hoạt without swivel/snap', () => {
    expect(technicalPlausibilityError('Thay khóa linh hoạt là xong.', 'Test')).toMatch(/swivel|snap/)
    expect(
      technicalPlausibilityError('Dùng swivel chống xoắn giữa leader và lure.', 'Test'),
    ).toBeNull()
  })

  it('rejects grass line dump as full untwist', () => {
    const bad = 'Thả vài mét dây chùng xuống cỏ để tự xả hết xoắn trong vài phút.'
    expect(technicalPlausibilityError(bad, 'Test')).toMatch(/xả|xoắn|cỏ/)
  })

  it('rejects reel rattle certainly dry grease', () => {
    const bad = 'Tiếng lạo xạo chắc chắn là do trục khô mỡ.'
    expect(technicalPlausibilityError(bad, 'Test')).toMatch(/mỡ|lạo/)
  })

  it('rejects fish surfacing as certain disease', () => {
    const bad = 'Cá nổi đầu sáng sớm chắc chắn là do bệnh nấm.'
    expect(technicalPlausibilityError(bad, 'Test')).toMatch(/dấu hiệu|bệnh/)
  })

  it('allows hedged plausible explanations', () => {
    const ok =
      'Rotor quay khi thu là bình thường — xoắn có thể do thiếu swivel hoặc vặn dây khi lure xoay.'
    expect(technicalPlausibilityError(ok, 'Test')).toBeNull()
    const ok2 =
      'Nổi đầu nhiều khi là đổi tầng oxy — chưa chắc là bệnh, cần quan sát thêm.'
    expect(technicalPlausibilityError(ok2, 'Test')).toBeNull()
    const ok3 = 'Tiếng lạo có thể do ổ bi khô — thử xoay tay trước khi kết luận.'
    expect(technicalPlausibilityError(ok3, 'Test')).toBeNull()
  })

  it('parseScriptDraft rejects bad narration and accepts fake draft', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm ven ao', targetDurationSec: 30 })
    raw.scenes[2]!.narration =
      'Thả vài mét dây chùng xuống cỏ để tự xả hết xoắn sau khi ném lure nặng.'
    expect(() => parseScriptDraft(raw, plan)).toThrow(/xoắn|cỏ|xả/)
    expect(() => parseScriptDraft(buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 }), plan)).not.toThrow()
  })

  it('ideaTechnicalPlausibility filters suggest content', () => {
    expect(
      ideaTechnicalPlausibilityError({
        title: 'Vì sao mồi nặng gây xoắn dây?',
        hook: 'Mồi nặng bay là nguyên nhân chính gây xoắn dây.',
        contentAngle: 'Giải thích quỹ đạo lure.',
      }),
    ).toMatch(/mồi|xoắn/)
  })

  it('validateDraftTechnicalPlausibility on minimal good draft', () => {
    const raw = buildFakeDraft({ topic: 'kiểm tra mặt ao', targetDurationSec: 15 })
    expect(() => validateDraftTechnicalPlausibility(raw)).not.toThrow()
  })
})
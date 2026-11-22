import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { validateDraftSceneDistinctness } from '../src/modules/llm/llm-draft-scene-quality'
import { validateDraftNarrationVoice } from '../src/modules/llm/llm-narration-voice'
import {
  ideaTechnicalPlausibilityError,
  technicalPlausibilityError,
  validateDraftTechnicalPlausibility,
} from '../src/modules/llm/llm-technical-plausibility'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import type { LlmDraft } from '../src/modules/llm/llm.types'

/** Mẫu tay user: lăng xê xoắn dây — 5 cảnh ~53s, durationMode auto. */
function buildSpringFeederLineTwistGoldenDraft(): LlmDraft {
  const en = (s: string) => s
  return {
    title: 'Nguyên nhân dây trục lăng xê xoắn tít và cách hạn chế',
    hook: 'Mới quăng vài lần mà dây câu đã xoắn như lò xo? Coi chừng ba vấn đề này!',
    cta: 'Bạn gặp xoắn dây khi nào nhiều nhất — lăng xê hay lure? Comment cho mình biết.',
    caption:
      'Mới quăng vài đường lăng xê mà cước mono xoắn như lò xo? Không phải lúc nào cũng do cuộn cước — xem swivel, thu dây và cách xử lý.',
    hashtags: ['#cauca', '#fishingvietnam', '#docau', '#caurong', '#meocau'],
    sharedVisualContext: {
      setting: 'Hồ nước ngọt Việt Nam',
      timeLighting: 'Buổi sáng, ánh nắng nhẹ',
      mainSubject: 'Cần thủ câu lăng xê',
      equipment: 'Cần máy đứng, cước mono, bộ mồi lăng xê',
      imageStyle: 'Photorealistic documentary',
      consistencyNotes: 'Cùng bối cảnh hồ buổi sáng',
    },
    scenes: [
      {
        narration:
          'Mới quăng vài đường lăng xê mà dây đã xoắn như lò xo? Đừng vội đổ lỗi cho cuộn cước nhé!',
        screenText: 'Dây câu xoắn như lò xo',
        durationSeconds: 9,
        visualDescription:
          'Subject: Tay cần thủ. Action: Nâng đoạn cước mono xoắn vòng nhỏ gần đầu cần. Location: Bờ hồ sáng. Camera: Cận cảnh. Equipment: Cần máy đứng. Avoid: collage.',
        imagePromptEn: en(
          'Photorealistic documentary photograph, vertical 9:16. Close-up of a Vietnamese angler holding a visibly twisted monofilament fishing line forming small corkscrew loops near the tip of a spinning fishing rod. Freshwater lake in Vietnam, soft morning sunlight, realistic fishing equipment, sharp focus on twisted line, no collage.',
        ),
      },
      {
        narration:
          'Khi bộ mồi lăng xê xoay liên tục mà khóa xoay không hoạt động tốt, lực vặn có thể truyền ngược lên dây trục.',
        screenText: 'Bộ mồi xoay gây xoắn',
        durationSeconds: 11,
        visualDescription:
          'Subject: Bộ mồi lăng xê. Action: Treo dưới đầu cần, hơi nghiêng như xoay. Location: Ven hồ. Camera: Cận cảnh. Equipment: Spring feeder rig. Avoid: mũi tên giả.',
        imagePromptEn: en(
          'Photorealistic documentary photograph, vertical 9:16. Detailed close-up of a realistic Vietnamese freshwater spring feeder fishing rig hanging freely below the tip of a spinning rod, with properly connected leader lines and hooks, the rig slightly turned as if rotating. Clear fishing line connection, natural lakeside morning light, shallow depth of field, no diagrams, no collage.',
        ),
      },
      {
        narration:
          'Thu dây khi cước quá chùng còn khiến dây xếp lỏng trên ổ cước, dễ tạo vòng dây và gây rối ở lần ném tiếp theo.',
        screenText: 'Thu dây chùng dễ rối',
        durationSeconds: 11,
        visualDescription:
          'Subject: Máy câu đứng trên cần. Action: Vòng cước lỏng trên spool khi quay tay. Location: Bờ hồ. Camera: Macro. Equipment: Spinning reel. Avoid: collage.',
        imagePromptEn: en(
          'Photorealistic documentary macro photograph, vertical 9:16. Close-up of a realistic spinning fishing reel on a rod, showing a few loose monofilament line loops unevenly laid on the spool while the angler turns the handle with insufficient line tension. Mechanically accurate spinning reel, bail arm and rotor visible, freshwater lakeside background, natural morning light, no collage.',
        ),
      },
      {
        narration:
          'Nhớ kiểm tra khóa xoay nối dây trục với thẻo. Nếu swivel bị kẹt, nó sẽ khó giúp bộ mồi giải phóng lực xoắn.',
        screenText: 'Kiểm tra khóa xoay',
        durationSeconds: 10,
        visualDescription:
          'Subject: Hai tay cần thủ. Action: Xoay nhẹ khóa xoay kiểm tra. Location: Ven hồ. Camera: Macro. Equipment: Barrel swivel. Avoid: nhầm snap.',
        imagePromptEn: en(
          'Photorealistic macro documentary photograph, vertical 9:16. Two hands carefully checking a real metal barrel fishing swivel connected between monofilament main line and leader, gently testing whether the swivel rotates freely. Mechanically accurate swivel with two eyelets and rotating body, sharp focus on connector and knots, Vietnamese freshwater lakeside morning, no collage.',
        ),
      },
      {
        narration:
          'Nếu dây đã xoắn nặng, hãy tháo bộ mồi, xả dây ở nơi an toàn để nó được tháo xoắn, rồi thu lại dưới lực căng nhẹ.',
        screenText: 'Xả xoắn rồi thu dây',
        durationSeconds: 12,
        visualDescription:
          'Subject: Cần thủ trên bãi cỏ rộng. Action: Xả cước không vướng, chuẩn bị thu lại. Location: Bờ hồ. Camera: Trung cảnh. Equipment: Spinning rod. Avoid: quăng khi dây chùng cỏ.',
        imagePromptEn: en(
          'Photorealistic documentary photograph, vertical 9:16. Vietnamese angler at a spacious clear grassy area beside a freshwater lake, spinning rod and reel in hand, fishing rig and hooks removed, a length of monofilament fishing line laid out unobstructed with a free end for untwisting before careful rewinding under light tension. Realistic safe fishing maintenance demonstration, natural morning light, no collage.',
        ),
      },
    ],
  }
}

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

  it('accepts spring feeder line-twist golden draft (user sample)', () => {
    const raw = buildSpringFeederLineTwistGoldenDraft()
    expect(() => validateDraftTechnicalPlausibility(raw)).not.toThrow()
    expect(() => validateDraftNarrationVoice(raw)).not.toThrow()
    expect(() => validateDraftSceneDistinctness(raw)).not.toThrow()
    const plan = resolveDraftPlan({ targetDurationSec: 53 })
    const forParse = {
      ...raw,
      hook: 'Mới quăng vài lần mà dây xoắn như lò xo?',
    }
    expect(() => parseScriptDraft(forParse, { plan, durationMode: 'auto' })).not.toThrow()
  })
})
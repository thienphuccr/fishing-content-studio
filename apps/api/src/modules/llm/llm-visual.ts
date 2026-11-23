import type { ContentPillar } from '@fcs/shared'
import { isContentPillar } from '@fcs/shared'
import { DRAFT_SCENE_VISUAL_MIN } from './llm-draft-structural-contract'
import type { LlmSceneVisualFields, LlmSharedVisualContext } from './llm.types'

export type PartialSceneVisualFields = Partial<Record<keyof LlmSceneVisualFields, string | undefined | null>>

export type ResolveSceneVisualResult =
  | { ok: true; fields: LlmSceneVisualFields }
  | { ok: false; field: keyof LlmSceneVisualFields; message: string }

/**
 * Gộp sceneVisual từ Gemini — chỉ fallback từ sharedVisualContext trong cùng JSON
 * (setting → location, timeLighting, equipment), không bịa địa điểm ngoài payload.
 */
export function resolveSceneVisualFields(
  partial: PartialSceneVisualFields,
  shared?: LlmSharedVisualContext,
): ResolveSceneVisualResult {
  const trim = (v: string | undefined | null) => (typeof v === 'string' ? v.trim() : '')
  const subject = trim(partial.subject)
  const action = trim(partial.action)
  const location = trim(partial.location) || trim(shared?.setting)
  const timeLighting = trim(partial.timeLighting) || trim(shared?.timeLighting)
  const camera = trim(partial.camera)
  const equipment = trim(partial.equipment) || trim(shared?.equipment)
  const avoid = trim(partial.avoid)

  const fields: LlmSceneVisualFields = {
    subject,
    action,
    location,
    timeLighting,
    camera,
    equipment,
    avoid,
  }

  const locationHint = shared?.setting
    ? 'Ghi location hoặc dùng sharedVisualContext.setting làm bối cảnh.'
    : undefined
  const timeHint = shared?.timeLighting ? 'Có thể lấy từ sharedVisualContext.timeLighting.' : undefined
  const equipHint = shared?.equipment ? 'Có thể lấy từ sharedVisualContext.equipment.' : undefined
  const hints: Partial<Record<keyof LlmSceneVisualFields, string>> = {
    location: locationHint,
    timeLighting: timeHint,
    equipment: equipHint,
  }
  const minLens = (Object.keys(DRAFT_SCENE_VISUAL_MIN) as (keyof LlmSceneVisualFields)[]).map((key) => ({
    key,
    min: DRAFT_SCENE_VISUAL_MIN[key],
    hint: hints[key],
  }))

  for (const { key, min, hint } of minLens) {
    if (fields[key].length < min) {
      return {
        ok: false,
        field: key,
        message:
          `thiếu hoặc quá ngắn (cần ≥${min} ký tự).` + (hint ? ` ${hint}` : ''),
      }
    }
  }

  return { ok: true, fields }
}

export function formatSceneVisualDescription(fields: LlmSceneVisualFields): string {
  return [
    `Subject: ${fields.subject.trim()}`,
    `Action: ${fields.action.trim()}`,
    `Location: ${fields.location.trim()}`,
    `Time/lighting: ${fields.timeLighting.trim()}`,
    `Camera: ${fields.camera.trim()}`,
    `Equipment: ${fields.equipment.trim()}`,
    `Avoid: ${fields.avoid.trim()}`,
  ].join(' · ')
}

export function hasStructuredVisual(visualDescription: string) {
  const v = visualDescription.trim()
  return /Subject:/i.test(v) && /Action:/i.test(v) && /Location:/i.test(v)
}

export function formatVisualBibleBlock(ctx: LlmSharedVisualContext): string {
  return [
    'VISUAL_BIBLE (giữ nhất quán giữa các cảnh):',
    `Bối cảnh: ${ctx.setting}`,
    `Thời gian/ánh sáng: ${ctx.timeLighting}`,
    `Chủ thể: ${ctx.mainSubject}`,
    `Thiết bị: ${ctx.equipment}`,
    `Phong cách hình: ${ctx.imageStyle}`,
    `Nhất quán: ${ctx.consistencyNotes}`,
  ].join('\n')
}

export type PillarVisualDefaults = {
  shared: LlmSharedVisualContext
  equipmentBase: string
  locationBase: string
  avoidBase: string
}

export function resolvePillarVisualDefaults(pillarRaw?: string, category?: string): PillarVisualDefaults {
  const pillar = pillarRaw && isContentPillar(pillarRaw) ? pillarRaw : inferPillarFromCategory(category)

  switch (pillar) {
    case 'FISH_FARMING':
      return {
        shared: {
          setting: 'Ao hoặc bể nuôi cá nông thôn Việt Nam, ván bờ ao, nước đục vừa phải',
          timeLighting: 'Buổi sáng sớm hoặc chiều mát, ánh sáng tự nhiên dịu',
          mainSubject: 'Người nuôi cá hoặc cận cảnh hoạt động chăm ao',
          equipment: 'Xô thức ăn, lưới vớt mẫu, máy sục khí tuỳ bối cảnh ao',
          imageStyle: 'Ảnh thực tế 9:16, không infographic',
          consistencyNotes: 'Cùng một ao trong toàn kịch bản',
        },
        equipmentBase: 'Dụng cụ nuôi phù hợp ao bà ba, cá tra, cá rô',
        locationBase: 'Ven bờ ao nuôi, không phòng thí nghiệm',
        avoidBase: 'Không số liệu giả, không cam kết năng suất',
      }
    case 'FISH_CARE':
      return {
        shared: {
          setting: 'Bể cá cảnh hoặc hồ nhỏ trong nhà/sân vườn Việt Nam',
          timeLighting: 'Ánh sáng bể + đèn phụ mềm, không chói',
          mainSubject: 'Cá trong bể và người quan sát',
          equipment: 'Ống hút nước, lưới mịn, que thử (nếu cần)',
          imageStyle: 'Cận và trung cảnh, nước trong vừa đủ nhìn cá',
          consistencyNotes: 'Cùng bể/cùng loài cá xuyên suốt',
        },
        equipmentBase: 'Dụng cụ chăm sóc cơ bản, không mang thương hiệu giả',
        locationBase: 'Gần bể, mặt nước và thành bể rõ',
        avoidBase: 'Không chẩn đoán bệnh cụ thể, không kê đơn thuốc',
      }
    case 'FISHING_GEAR':
      return {
        shared: {
          setting: 'Bàn làm việc hoặc bờ câu ngoài trời Việt Nam',
          timeLighting: 'Ánh sáng tự nhiên chiếu sản phẩm, không studio quá sáng',
          mainSubject: 'Cần, máy, dây hoặc mồi đang được giới thiệu/thao tác',
          equipment: 'Sản phẩm câu cá thực tế (không logo giả)',
          imageStyle: 'Close-up chi tiết + thao tác sử dụng',
          consistencyNotes: 'Cùng sản phẩm xuyên suốt',
        },
        equipmentBase: 'Cần máy dây mồi theo chủ đề, không bịa thông số',
        locationBase: 'Tay người + nền bờ hoặc bàn gọn',
        avoidBase: 'Không giá ảo, không watermark shop, không claim đã test nếu chưa nói',
      }
    case 'FISH_DISCOVERY':
      return {
        shared: {
          setting: 'Môi trường sống tự nhiên hoặc thủy sinh quan sát tại Việt Nam',
          timeLighting: 'Ánh sáng tự nhiên theo môi trường (nước ngọt/mặn)',
          mainSubject: 'Loài cá và môi trường quanh nó',
          equipment: 'Không bắt buộc; có thể lưới quan sát nhỏ',
          imageStyle: 'Tài liệu ngắn, rõ loài và bối cảnh',
          consistencyNotes: 'Cùng loài và cùng vùng trong video',
        },
        equipmentBase: 'Chỉ dụng cụ quan sát nếu cần',
        locationBase: 'Sông, hồ, biển nông nước Việt Nam (đúng chủ đề)',
        avoidBase: 'Không bịa tên khoa học sai, không claim hiếm quý nếu không chứng minh',
      }
    case 'FISHING':
    default:
      return {
        shared: {
          setting: 'Bờ sông, ao hoặc ven biển Việt Nam đúng chủ đề',
          timeLighting: 'Đêm hoặc hoàng hôn nếu chủ đề đêm; tránh ban ngày rực nếu kịch bản đêm',
          mainSubject: 'Người câu với cần máy tại bờ',
          equipment: 'Cần spinning, máy, dây nylon/PE phù hợp',
          imageStyle: 'Ảnh 9:16 điện ảnh, thực tế',
          consistencyNotes: 'Cùng địa điểm và cùng buổi câu trong toàn bộ cảnh',
        },
        equipmentBase: 'Cần câu, máy quay, dây, đèn pin nếu đêm',
        locationBase: 'Đứng bờ, không thuyền giữa hồ lớn trừ khi chủ đề nói rõ',
        avoidBase: 'Không hồ Alpine, không thuyền kayak giả, không chữ số liệu trên màn',
      }
  }
}

function inferPillarFromCategory(category?: string): ContentPillar {
  const c = (category || '').toUpperCase()
  if (c.includes('GEAR') || c.includes('PRODUCT')) return 'FISHING_GEAR'
  if (c.includes('SPECIES') || c.includes('FISH_SPECIES')) return 'FISH_DISCOVERY'
  if (c.includes('ENTERTAINMENT')) return 'FISH_DISCOVERY'
  return 'FISHING'
}
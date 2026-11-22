import {
  CONTENT_PILLARS,
  PILLAR_DEFAULT_IDEA_CATEGORY,
  VISUAL_STYLE_PROMPT,
  type ContentPillar,
  defaultVisualStyleForPillar,
  isVisualStyle,
  normalizeTitleForDedupe,
  isContentPillar,
  pickTargetSceneCount,
  resolveDraftPlan,
} from '@fcs/shared'
import type { IdeaSuggestionDto, LlmDraftInput, LlmSceneVisualFields } from './llm.types'
import { formatSceneVisualDescription, resolvePillarVisualDefaults } from './llm-visual'

type SceneBlueprint = {
  narration: string
  visual: Omit<LlmSceneVisualFields, 'avoid'> & Partial<Pick<LlmSceneVisualFields, 'avoid'>>
  screenText?: string
}

const IDEA_POOL: Record<ContentPillar, Array<Omit<IdeaSuggestionDto, 'suggestedCategory'>>> = {
  FISHING: [
    {
      pillar: 'FISHING',
      title: 'Ba lỗi mồi khi câu đêm ven ao',
      hook: 'Đêm có cắn nhưng toàn lờ — có thể do mồi.',
      contentAngle: 'Sai mồi, sai mồm, sai nhịp thả',
      targetAudience: 'Người mới câu đêm ao nhỏ',
      appealReason: 'Lỗi phổ biến, dễ áp dụng ngay buổi câu tới',
    },
    {
      pillar: 'FISHING',
      title: 'Chọn điểm đứng khi câu sông ngầm',
      hook: 'Đứng sai chỗ — cá đi lạnh.',
      contentAngle: 'Quan sát dòng, bụi, gốc cây ven bờ',
      targetAudience: 'Cần thủ đường sông',
      appealReason: 'Thực hành, không hứa “dính 100%”',
    },
  ],
  FISH_FARMING: [
    {
      pillar: 'FISH_FARMING',
      title: 'Cho ăn đúng nhịp buổi sáng ở ao bà ba',
      hook: 'Cho thừa một bữa — nước đục hẳn.',
      contentAngle: 'Lượng thức ăn, thời điểm, quan sát mặt ao',
      targetAudience: 'Chủ ao nhỏ gia đình',
      appealReason: 'Vận hành hằng ngày, tránh lãng phí thức ăn',
    },
    {
      pillar: 'FISH_FARMING',
      title: 'Kiểm tra sục khí ao trước mùa mưa',
      hook: 'Thiếu oxy — cá lên miệng cả đám.',
      contentAngle: 'Nghe máy sục, quan sát bọt, soi buổi tối',
      targetAudience: 'Chủ ao quy mô nhỏ',
      appealReason: 'Phòng rủi ro mùa mưa, checklist ngắn',
    },
    {
      pillar: 'FISH_FARMING',
      title: 'Ghi sổ lượng thức ăn mỗi tuần',
      hook: 'Không cần app — sổ tay vẫn đủ.',
      contentAngle: 'So sánh tuần này và tuần trước',
      targetAudience: 'Người nuôi tự học',
      appealReason: 'Thói quen quản lý, không cam kết lợi nhuận',
    },
  ],
  FISH_CARE: [
    {
      pillar: 'FISH_CARE',
      title: 'Cá bơi lơ đãng — kiểm tra gì trước?',
      hook: 'Không vội thêm thuốc, xem nước trước.',
      contentAngle: 'Quan sát hành vi, mặt nước, lọc',
      targetAudience: 'Người nuôi cá cảnh mới',
      appealReason: 'Cảnh báo mềm, không kê đơn',
    },
  ],
  FISHING_GEAR: [
    {
      pillar: 'FISHING_GEAR',
      title: 'Dây PE mỏng: khi nào đổi?',
      hook: 'Sợi cáu — đừng chờ đứt hẳn.',
      contentAngle: 'Dấu hiệu mòn, nút, bảo quản',
      targetAudience: 'Cần thủ dùng PE thường xuyên',
      appealReason: 'Tiết kiệm dây, tránh mất cá vì đứt',
    },
  ],
  FISH_DISCOVERY: [
    {
      pillar: 'FISH_DISCOVERY',
      title: 'Cá rô phi — vì sao “sống khỏe” ở ao vỉa hè?',
      hook: 'Một loài quen nhưng ít người quan sát kỹ.',
      contentAngle: 'Tập tính, môi trường chịu được',
      targetAudience: 'Người thích khám phá thiên nhiên',
      appealReason: 'Giáo dục nhẹ, không sensatiom',
    },
  ],
}

const GENERIC_EXTRA_NARRATIONS = [
  'Giữ nhịp thở đều — tay cầm ổn mới cảm được phản hồi từ mồi hoặc môi trường.',
  'Quan sát thêm vài giây trước khi đổi mồi hoặc chỉnh độ sâu.',
  'Ghi nhớ điểm này để lần sau không lặp cùng một sai sót.',
  'Ánh sáng và góc quay giữ ổn định để người xem theo dõi dễ hơn.',
  'Chỉ điều chỉnh một yếu tố mỗi lần — đừng đổi hết cùng lúc.',
  'Dọn dẹp nhanh quanh khu vực làm việc để an toàn và gọn hình.',
  'So sánh trước và sau thao tác để thấy khác biệt rõ ràng.',
  'Nếu không chắc, dừng lại quan sát thêm thay vì làm gấp.',
  'Giữ cùng nhân vật và bối cảnh để mạch video liền mạch.',
  'Kết cảnh bằng một chi tiết nhỏ dễ nhớ cho người xem.',
  'Tránh phóng đại — chỉ mô tả những gì có thể thấy trong khung hình.',
]

const SCRIPT_BLUEPRINTS: Record<ContentPillar, SceneBlueprint[]> = {
  FISHING: [
    {
      narration: 'Đêm nay mình thử một nhịp chậm ven bờ, xem nước trước khi thả.',
      visual: {
        subject: 'Người câu đứng bờ ao, cầm đèn pin',
        action: 'Chiếu đèn pin theo mặt nước lặng, quan sát không vội thả',
        location: 'Bờ ao nông thôn Việt Nam, đất bùn ven nước',
        timeLighting: 'Ban đêm trời tối, sáng chủ yếu từ đèn pin',
        camera: 'Trung cảnh từ bờ, tia đèn rõ trên nước, khung 9:16',
        equipment: 'Cần spinning, máy quay, đèn pin cầm tay',
      },
      screenText: 'Câu đêm — nhịp chậm',
    },
    {
      narration: 'Trước khi thả, mình luôn kiểm tra dây và ổ câu một lần.',
      visual: {
        subject: 'Tay người và máy quay spinning',
        action: 'Luồn ngón kiểm tra dây, xoay spool nhẹ',
        location: 'Cùng bờ ao đêm, nền tối',
        timeLighting: 'Đèn pin phụ chiếu tay và máy',
        camera: 'Cận cảnh tay — máy, tiêu cự ngắn',
        equipment: 'Máy quay, dây nylon, lure nhỏ',
      },
    },
    {
      narration: 'Thả mồi nhẹ, chờ — có giật thì nâng cần từ từ.',
      visual: {
        subject: 'Đầu cần và mặt nước ao',
        action: 'Cần hơi cong, dây vào nước lặng, chờ tín hiệu',
        location: 'Mặt ao lặng, bờ bùn gần',
        timeLighting: 'Đêm, phản chiếu đèn pin trên nước',
        camera: 'Trung cận cần chéo trong khung dọc',
        equipment: 'Cần, lure, dây',
      },
    },
    {
      narration: 'Tối nay chỉ ghi nhận cảm giác — bạn hay câu giờ nào?',
      visual: {
        subject: 'Người câu thu dây ở bờ',
        action: 'Quay tay thu dây về máy, không khoe cá',
        location: 'Bờ ao đêm, thùng nhựa trống bên chân (có thể không)',
        timeLighting: 'Đèn pin bờ, nền trời tối',
        camera: 'Trung cảnh ngang tầm tay — nước',
        equipment: 'Cần, máy, thùng trống tuỳ chọn',
        avoid: 'Không cá nhảy, không bắt cá khoe',
      },
    },
  ],
  FISH_FARMING: [
    {
      narration: 'Sáng nay xuống ao, mình xem mặt nước trước khi cho ăn.',
      visual: {
        subject: 'Người nuôi đứng bờ ao',
        action: 'Quan sát mặt ao, cầm xô thức ăn chưa tung',
        location: 'Bờ ao bà ba nông thôn Việt Nam',
        timeLighting: 'Sáng sớm, ánh sáng dịu',
        camera: 'Trung cảnh bờ ao, nước và người trong khung',
        equipment: 'Xô thức ăn hạt, vợt rổ mỏng',
      },
    },
    {
      narration: 'Cho từng ít, quan sát bọt — đừng ném một lúc quá nhiều.',
      visual: {
        subject: 'Tay rải thức ăn',
        action: 'Rải thức ăn theo vòng nhỏ trên mặt ao',
        location: 'Sát bờ ao, nước đục vừa',
        timeLighting: 'Ánh sáng sáng tự nhiên',
        camera: 'Cận tay — mặt nước',
        equipment: 'Xô, thức ăn hạt',
      },
    },
    {
      narration: 'Sau ăn, đi một vòng — xem cá có lên không, không đoán bừa.',
      visual: {
        subject: 'Người đi ven ao',
        action: 'Đi chậm dọc bờ, nhìn vết bọt và động nước',
        location: 'Bờ ao dài, cỏ úng',
        timeLighting: 'Sáng, bóng nhẹ từ người',
        camera: 'Góc theo vai hoặc trung cảnh đi dọc bờ',
        equipment: 'Ống nhìn nước (tuỳ chọn)',
      },
    },
    {
      narration: 'Ghi chú nhịp hôm nay — mai điều chỉnh, không hứa tăng trưởng.',
      visual: {
        subject: 'Sổ tay hoặc điện thoại trên bờ',
        action: 'Ghi vài dòng ngắn sau buổi cho ăn',
        location: 'Bàn gỗ tạm bờ ao',
        timeLighting: 'Sáng gần trưa nhẹ',
        camera: 'Cận tay ghi chú, ao mờ nền',
        equipment: 'Sổ, bút',
        avoid: 'Không biểu đồ số liệu giả',
      },
    },
  ],
  FISH_CARE: [
    {
      narration: 'Sáng nay cá bơi chậm — mình nhìn mặt nước trước.',
      visual: {
        subject: 'Bể cá cảnh nhà, cá bơi lớp giữa',
        action: 'Quan sát hành vi bơi, không chạm vội',
        location: 'Phòng khách, bể kính đặt sát tường',
        timeLighting: 'Đèn bể + sáng cửa sổ dịu',
        camera: 'Trung cảnh bể, cá rõ hành động',
        equipment: 'Đèn bể, lọc (hiện nhẹ nền)',
      },
    },
    {
      narration: 'Kiểm tra chỗ bị cáu trên kính — có thể chỉ là rêu.',
      visual: {
        subject: 'Cận thành kính bể',
        action: 'Ngón trỏ chỉ vệt mờ, soi ánh sáng',
        location: 'Mặt kính bể',
        timeLighting: 'Đèn bể phản chiếu nhẹ',
        camera: 'Cận kính, nước phía sau',
        equipment: 'Giẻ cotton (chưa chạm nước)',
      },
    },
    {
      narration: 'Hút phần đáy nhẹ — không dọn hết ecosystem một lúc.',
      visual: {
        subject: 'Ống hút và tay',
        action: 'Hút cặn đáy từng đoạn ngắn',
        location: 'Đáy bể nhà',
        timeLighting: 'Đèn bể ổn định',
        camera: 'Góc từ trên xuống nghiêng',
        equipment: 'Ống hút cơ bản',
      },
    },
    {
      narration: 'Theo dõi thêm vài ngày — không tự kết luận bệnh.',
      visual: {
        subject: 'Cá và ghi chú trên điện thoại',
        action: 'Chụp nhanh bể để so sánh sau',
        location: 'Cạnh bể',
        timeLighting: 'Ánh sáng bể đồng nhất',
        camera: 'Trung cảnh tay cầm điện thoại',
        equipment: 'Điện thoại',
        avoid: 'Không chai thuốc, không chẩn đoán',
      },
    },
  ],
  FISHING_GEAR: [
    {
      narration: 'Dây PE mòn — nhìn chỗ cáu trước khi đổi.',
      visual: {
        subject: 'Cuộn dây PE trên bàn',
        action: 'Kéo dây qua ngón, chỉ chỗ sợi bông',
        location: 'Bàn gỗ nhà, nền gọn',
        timeLighting: 'Ánh sáng cửa sổ tự nhiên',
        camera: 'Cận dây và đầu ngón',
        equipment: 'Cuộn PE, kéo tỉa',
      },
    },
    {
      narration: 'Tháo đoạn cáu — đừng nối chồng quá nhiều.',
      visual: {
        subject: 'Tay cắt và nút dây',
        action: 'Cắt đoạn mòn, chuẩn bị nối leader mới',
        location: 'Cùng bàn làm việc',
        timeLighting: 'Sáng tự nhiên',
        camera: 'Cận macro nút dây',
        equipment: 'Kéo, leader mới',
      },
    },
    {
      narration: 'Thử kéo nhẹ — cảm nhận độ trơn trước khi ra bờ.',
      visual: {
        subject: 'Tay kéo dây qua ổ cây',
        action: 'Kéo chậm đoạn dây mới',
        location: 'Bàn + cây đứng',
        timeLighting: 'Sáng trong nhà',
        camera: 'Trung cận dây chảy',
        equipment: 'Cây đứng tạm',
      },
    },
    {
      narration: 'Ghi nhớ ngày đổi — bạn hay kiểm tra dây lúc nào?',
      visual: {
        subject: 'Nhãn dán trên hộp phụ kiện',
        action: 'Viết ngày tháng đổi dây',
        location: 'Kệ dụng cụ',
        timeLighting: 'Sáng đều',
        camera: 'Cận nhãn và tay',
        equipment: 'Bút, nhãn',
        avoid: 'Không giá sản phẩm, không logo shop giả',
      },
    },
  ],
  FISH_DISCOVERY: [
    {
      narration: 'Cá rô phi ven bờ ao — bạn có để ý cách chúng nghỉ?',
      visual: {
        subject: 'Đàn cá rô phi gần bờ nông',
        action: 'Cá lượn chậm sát bờ bùn',
        location: 'Ao nông ven đường làng Việt Nam',
        timeLighting: 'Sáng, nước trong vừa',
        camera: 'Góc thấp sát mặt nước',
        equipment: 'Không bắt buộc',
      },
    },
    {
      narration: 'Chúng thích chỗ yên — bụi cỏ úng che nắng.',
      visual: {
        subject: 'Bụi cỏ úng và nước',
        action: 'Vài con ló đầu rồi lặn',
        location: 'Góc ao có bụi',
        timeLighting: 'Ánh sáng xuyên cỏ',
        camera: 'Trung cảnh bụi — nước',
        equipment: 'Không',
      },
    },
    {
      narration: 'Không bắt để khoe — chỉ quan sát từ xa.',
      visual: {
        subject: 'Người đứng xa bờ',
        action: 'Đứng im quan sát, không vớt',
        location: 'Bờ xa, cá nhỏ dưới nước',
        timeLighting: 'Sáng dịu',
        camera: 'Toàn cảnh nhỏ người — ao',
        equipment: 'Không',
        avoid: 'Không giữ cá trên tay',
      },
    },
    {
      narration: 'Bạn quen loài nào ở quê mình? Comment tên địa phương.',
      visual: {
        subject: 'Cận một con cá lẻ',
        action: 'Cá bơi chậm trong khung hình',
        location: 'Nước ngọt ao',
        timeLighting: 'Sáng tự nhiên',
        camera: 'Cận cá ngang nước',
        equipment: 'Không',
        avoid: 'Không tên khoa học bịa',
      },
    },
  ],
}

export function resolvePillar(input: LlmDraftInput): ContentPillar {
  if (input.pillar && isContentPillar(input.pillar)) return input.pillar
  const c = (input.category || '').toUpperCase()
  if (c.includes('GEAR')) return 'FISHING_GEAR'
  if (c.includes('SPECIES')) return 'FISH_DISCOVERY'
  if (c.includes('PRODUCT')) return 'FISHING_GEAR'
  if (c.includes('ENTERTAINMENT')) return 'FISH_DISCOVERY'
  if (c.includes('KNOWLEDGE') && input.topic.match(/nuôi|ao/i)) return 'FISH_FARMING'
  if (input.topic.match(/bể|chăm|bệnh|cảnh/i)) return 'FISH_CARE'
  return 'FISHING'
}

export function buildSuggestions(input: {
  pillars?: string[]
  count: number
  existingTitles: string[]
}): IdeaSuggestionDto[] {
  const pillars =
    input.pillars && input.pillars.length
      ? input.pillars.filter(isContentPillar)
      : [...CONTENT_PILLARS]
  const existing = new Set(input.existingTitles.map(normalizeTitleForDedupe))
  const out: IdeaSuggestionDto[] = []
  let guard = 0
  let idx = 0

  while (out.length < input.count && guard < 200) {
    guard++
    const pillar = pillars[idx % pillars.length] as ContentPillar
    idx++
    const pool = IDEA_POOL[pillar]
    const pick = pool[(idx + guard) % pool.length]
    const variant = out.length > 0 ? ` — góc ${out.length + 1}` : ''
    const title = `${pick.title}${variant}`
    const finalKey = normalizeTitleForDedupe(title)
    if (existing.has(finalKey)) continue
    existing.add(finalKey)
    out.push({
      ...pick,
      title,
      suggestedCategory: PILLAR_DEFAULT_IDEA_CATEGORY[pillar],
    })
  }
  return out
}

export function buildScenesForTopic(input: LlmDraftInput): {
  pillar: ContentPillar
  scenes: Array<{ narration: string; visualDescription: string; screenText: string; durationSeconds: number }>
  sharedVisualContext: ReturnType<typeof resolvePillarVisualDefaults>['shared']
} {
  const pillar = resolvePillar(input)
  const defaults = resolvePillarVisualDefaults(pillar, input.category)
  const blueprint = SCRIPT_BLUEPRINTS[pillar]
  const topic = input.topic.trim() || blueprint[0].narration
  const plan = resolveDraftPlan({
    targetDurationSec: input.targetDurationSec,
    maxScenes: input.maxScenes,
    visualStyle: input.visualStyle,
    pillar,
    category: input.category,
  })
  const targetCount = input.targetSceneCount ?? pickTargetSceneCount(plan.targetDurationSec, plan.maxScenes)
  const perSceneDuration = Math.max(1, Math.min(15, Math.round(plan.targetDurationSec / targetCount)))

  const visualStyle =
    input.visualStyle && isVisualStyle(input.visualStyle)
      ? input.visualStyle
      : defaultVisualStyleForPillar(pillar, input.category)

  const scenes: Array<{ narration: string; visualDescription: string; screenText: string; durationSeconds: number }> =
    []

  for (let index = 0; index < targetCount; index++) {
    const row = blueprint[index % blueprint.length]
    const cycle = Math.floor(index / blueprint.length)
    const avoid = row.visual.avoid ?? defaults.avoidBase
    const subject =
      cycle === 0 ? row.visual.subject : `${row.visual.subject} (góc ${index + 1}, chi tiết bổ sung)`
    const action =
      cycle === 0 ? row.visual.action : `${row.visual.action}, thể hiện bước ${index + 1} trong chuỗi`
    const visual: LlmSceneVisualFields = {
      subject,
      action,
      location: row.visual.location || defaults.locationBase,
      timeLighting: row.visual.timeLighting || defaults.shared.timeLighting,
      camera: row.visual.camera,
      equipment: row.visual.equipment || defaults.equipmentBase,
      avoid,
    }
    let narration = row.narration
    if (index === 0 && input.topic.trim()) {
      narration = topic.length < 220 ? topic : row.narration
    } else if (index >= blueprint.length) {
      narration =
        GENERIC_EXTRA_NARRATIONS[index - blueprint.length] ??
        `Góc ${index + 1}: ${topic.slice(0, 72)} — bổ sung nhịp cho video ~${plan.targetDurationSec}s.`
    }
    scenes.push({
      narration,
      visualDescription: formatSceneVisualDescription(visual),
      screenText: index < blueprint.length ? (row.screenText ?? '') : '',
      durationSeconds: perSceneDuration,
    })
  }

  const sharedVisualContext = {
    ...defaults.shared,
    imageStyle: `${VISUAL_STYLE_PROMPT[visualStyle]} · ${defaults.shared.imageStyle}`,
  }

  return { pillar, scenes, sharedVisualContext }
}
import type { Script, ScriptScene } from '@/types/api'
import {
  buildVisualConsistencyV2CopyBrief,
  parseEpisodeNumberFromTitle,
  readEnvironmentPlan,
  resolveContentBrand,
  productionLogoNote,
  productionSceneBrandingNote,
  stripEnvironmentPlan,
  stripProductionLock,
  visualConsistencyV2CoverCopy,
  productionCoverDisplayTitle,
  buildSceneImageContracts,
  PRODUCTION_CHATGPT_IMAGE_VISUAL_STANDARDS,
  PRODUCTION_CHATGPT_PER_SCENE_COMMANDS,
  PRODUCTION_CHATGPT_SCENE_DATA_GUIDE,
  PRODUCTION_CHATGPT_SEQUENTIAL_IMAGE_WORKFLOW,
  PRODUCTION_CONTENT_ANTI_DRIFT_RULES,
  normalizeMustNotShowForChatGptExport,
  stripChatGptOverlayNegativeClauses,
  type SceneImageContract,
} from '@fcs/shared'

export function buildChatGptImageGenerationInstruction(episodeNumber?: number | null): string {
  const brand = resolveContentBrand(episodeNumber)
  const identityHeader = `=== NHẬN DIỆN ${brand.channelName.toUpperCase()} ===`
  return `Tạo bộ ảnh ${brand.channelName} từ kịch bản dưới đây (Visual Consistency V2).

=== QUY TẮC TẠO ẢNH ===
- Production Pack dưới đây + các mục CHATGPT là nguồn chuẩn xuyên suốt cuộc trò chuyện.
- cover.png + scene_01.png … scene_NN.png; không collage/grid/contact sheet.

${PRODUCTION_CHATGPT_PER_SCENE_COMMANDS}

${PRODUCTION_CHATGPT_SCENE_DATA_GUIDE}

${PRODUCTION_CHATGPT_SEQUENTIAL_IMAGE_WORKFLOW}

${PRODUCTION_CHATGPT_IMAGE_VISUAL_STANDARDS}

${PRODUCTION_CONTENT_ANTI_DRIFT_RULES}

=== KHÓA BỐI CẢNH (Scene Consistency) ===
- Đọc toàn bộ kịch bản (các cảnh + mục đồng nhất bên dưới) để xác định môi trường chính.
- Giữ địa hình, cây cối, thời gian trong ngày và ánh sáng nhất quán giữa các cảnh liên quan.
- Cảnh dưới nước phải cùng hệ môi trường với cảnh trên bờ (cùng hồ/ao/sông, không đổi sang biển).
- Không tự đổi loại môi trường (ví dụ kịch bản là hồ nước ngọt thì không thêm biển, sóng biển, ghềnh đá ven biển hoặc thiết bị câu biển).

=== KHÓA NHÂN VẬT & THIẾT BỊ ===
- Dùng đúng nhân vật, trang phục, màu nón, màu phao và loại cần ghi trong từng sceneVisual/imagePromptEn.
- Không thêm máy câu (reel machine) nếu kịch bản chỉ mô tả cần tay / float rod.
- Không đổi nhân vật hoặc trang phục giữa các cảnh trừ khi kịch bản mô tả khác rõ ràng.
- Giữa các video: đa dạng nhân vật và outfit (xem Visual Consistency V2); không lặp navy/olive/nón giống nhau mọi video — trừ khi kịch bản đã duyệt ghi rõ.

${identityHeader}
- Photorealistic documentary photography, khung dọc 9:16 (ưu tiên ~1080×1920).
- Cover logo: ${productionLogoNote(episodeNumber)}
- Ảnh cảnh: ${productionSceneBrandingNote(episodeNumber)} Kiểm tra theo TẠO ẢNH TỪNG CẢNH / QUY CHUẨN HÌNH ẢNH.
- Chú thích dưới ảnh cảnh ~8–14 từ khi contract yêu cầu — đúng pack, không tự sửa narration.

=== imagePromptEn vs overlay (ChatGPT) ===
- imagePromptEn mô tả lớp nền (Flux/EN). "no text" / "no watermark" chỉ cấm chữ trong nền ảnh chụp — không cấm số cảnh, screenText hay chú thích theo khối/contract.
- PNG cảnh: overlay số cảnh + screenText (không logo). Cover: logo + tiêu đề — không vì "no text" trong EN mà bỏ chữ/overlay được phép.
- Không thêm chữ ngoài contract. Studio có thể tách nền + overlay; ChatGPT gộp nền theo imagePromptEn + lớp chữ overlay ${brand.channelName}.`
}

/** Mặc định Fish & Tree (không số tập); Fishing Lab chỉ khi episode #1–11. */
export const CHATGPT_IMAGE_GENERATION_INSTRUCTION = buildChatGptImageGenerationInstruction(null)

const VISUAL_FIELD_SEP = ' · '

type ParsedVisual = Partial<{
  subject: string
  action: string
  location: string
  timeLighting: string
  camera: string
  equipment: string
  avoid: string
}>

function parseSceneVisual(visual: string): ParsedVisual {
  const out: ParsedVisual = {}
  if (!visual.trim()) return out
  for (const chunk of visual.split(VISUAL_FIELD_SEP)) {
    const m = chunk.match(
      /^(Subject|Action|Location|Time\/lighting|Camera|Equipment|Avoid):\s*(.+)$/i,
    )
    if (!m) continue
    const key = m[1]!.toLowerCase()
    const value = m[2]!.trim()
    if (key === 'subject') out.subject = value
    else if (key === 'action') out.action = value
    else if (key === 'location') out.location = value
    else if (key === 'time/lighting') out.timeLighting = value
    else if (key === 'camera') out.camera = value
    else if (key === 'equipment') out.equipment = value
    else if (key === 'avoid') out.avoid = value
  }
  return out
}

function uniqueNonEmpty(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const v of values) {
    const t = v.trim()
    if (!t) continue
    const norm = t.toLowerCase()
    if (seen.has(norm)) continue
    seen.add(norm)
    out.push(t)
  }
  return out
}

const SHORE_SCENE_PATTERN =
  /\b(bờ hồ|bờ sông|bờ ao|ven hồ|ven sông|ven ao|lakeside|river bank|on (the )?shore|shoreline|trên bờ|bank of)\b/i

function sceneContextBlob(scene: Pick<ScriptScene, 'visualDescription' | 'imagePromptEn' | 'narration'>): string {
  return `${scene.visualDescription} ${scene.imagePromptEn} ${scene.narration}`
}

/** Cảnh dưới nước / trong cột nước — không suy từ “hồ”, “mặt nước” hoặc ánh sáng ban ngày. */
export function scriptSceneLooksUnderwater(
  scene: Pick<ScriptScene, 'visualDescription' | 'imagePromptEn' | 'narration'>,
): boolean {
  const blob = sceneContextBlob(scene).toLowerCase()
  return (
    /\b(underwater|dưới nước|submerged|below (the )?surface|in the water column)\b/.test(blob) ||
    /\bngang dưới nước\b/.test(blob) ||
    /underwater (macro|wide|photography|photo|shot)/.test(blob)
  )
}

/** Cảnh trên bờ / ven nước có người hoặc setup bờ — không suy từ tên hồ/ao đơn thuần. */
/** Cảnh trên boong / tàu câu biển. */
export function scriptSceneLooksOnBoat(
  scene: Pick<ScriptScene, 'visualDescription' | 'imagePromptEn' | 'narration'>,
): boolean {
  const blob = sceneContextBlob(scene)
  return (
    /\b(boong|boong tàu|trên tàu|tàu câu|mạn tàu|trên boong|boat deck|on (a )?fishing boat|fishing vessel)\b/i.test(
      blob,
    ) || /\blocation:\s*[^·]*(tàu|boong|boat)/i.test(scene.visualDescription)
  )
}

export function scriptSceneLooksOnShore(
  scene: Pick<ScriptScene, 'visualDescription' | 'imagePromptEn' | 'narration'>,
): boolean {
  const blob = sceneContextBlob(scene)
  if (SHORE_SCENE_PATTERN.test(blob)) return true
  const loc = extractVisualFieldForEnv(scene.visualDescription, 'Location')
  if (loc) {
    if (SHORE_SCENE_PATTERN.test(loc)) return true
    if (/(^|\s)(bờ hồ|bờ sông|bờ ao|ven hồ|ven sông|trên bờ)(\s|$)/i.test(loc)) return true
    if (/\bshore\b|\bbank\b/i.test(loc) && !/dưới nước|underwater/i.test(loc)) return true
  }
  if (/location:\s*[^·]*(bờ hồ|bờ sông|ven hồ|trên bờ)/i.test(scene.visualDescription)) return true
  return false
}

function extractVisualFieldForEnv(visual: string, label: string): string {
  const re = new RegExp(`${label}:\\s*([^.·\\n]+)`, 'iu')
  return visual.match(re)?.[1]?.trim() ?? ''
}

export function scriptSceneLooksScientificIllustration(
  scene: Pick<ScriptScene, 'visualDescription' | 'imagePromptEn' | 'narration'>,
): boolean {
  const blob = sceneContextBlob(scene).toLowerCase()
  return (
    /scientific (3d )?illustration|cross-section|cutaway|3d render|minh họa khoa học|cắt lớp|educational cutaway/.test(
      blob,
    ) || /\bsubject:\s*cắt lớp/i.test(scene.visualDescription)
  )
}

export type ScriptConsistencyBriefOptions = {
  introduction?: string | null
  primaryEnvironment?: string | null
  episodeNumber?: number | null
}

/** Tóm tắt đồng nhất lấy từ dữ liệu cảnh — không hardcode chủ đề/người/số cảnh. */
export function buildScriptConsistencyBrief(
  scenes: ScriptScene[],
  options?: ScriptConsistencyBriefOptions,
): string {
  const { channelName } = resolveContentBrand(options?.episodeNumber)
  const sorted = [...scenes].sort((a, b) => a.sceneOrder - b.sceneOrder)
  const parsed = sorted.map((s) => parseSceneVisual(s.visualDescription))

  const subjects = uniqueNonEmpty(parsed.map((p) => p.subject ?? ''))
  const locations = uniqueNonEmpty(parsed.map((p) => p.location ?? ''))
  const lightings = uniqueNonEmpty(parsed.map((p) => p.timeLighting ?? ''))
  const equipments = uniqueNonEmpty(parsed.map((p) => p.equipment ?? ''))
  const cameras = uniqueNonEmpty(parsed.map((p) => p.camera ?? ''))

  const underwater = sorted.some((s) => scriptSceneLooksUnderwater(s))
  const onShore = sorted.some((s) => scriptSceneLooksOnShore(s))
  const onBoat = sorted.some((s) => scriptSceneLooksOnBoat(s))
  const scientific = sorted.filter((s) => scriptSceneLooksScientificIllustration(s))
  const primaryFromPlan =
    options?.primaryEnvironment?.trim() ||
    readEnvironmentPlan(options?.introduction ?? '')?.primaryEnvironment?.trim() ||
    ''
  const offshorePrimary =
    (primaryFromPlan && /biển|tàu|khơi|boong/i.test(primaryFromPlan)) || onBoat

  const lines: string[] = [
    '=== ĐỒNG NHẤT TỪ DỮ LIỆU KỊCH BẢN (ưu tiên khi vẽ) ===',
    `Thương hiệu / kênh: ${channelName}.`,
    `Số ảnh cảnh cần tạo: ${sorted.length} (file scene_01 … scene_${String(sorted.length).padStart(2, '0')}) + cover.png.`,
  ]

  if (subjects.length) lines.push(`Chủ thể / nhân vật (Subject): ${subjects.join(' | ')}`)
  if (locations.length) lines.push(`Địa điểm / Location: ${locations.join(' | ')}`)
  if (lightings.length) lines.push(`Thời gian & ánh sáng: ${lightings.join(' | ')}`)
  if (equipments.length) lines.push(`Thiết bị ghi trong kịch bản: ${equipments.join(' | ')}`)
  if (cameras.length) lines.push(`Gợi ý góc máy (Camera): ${cameras.join(' | ')}`)

  if (offshorePrimary) {
    const label = primaryFromPlan || 'Tàu câu biển ngoài khơi / boong tàu'
    lines.push(
      `Môi trường chính: ${label} — giữ nhất quán nhân vật, trang phục, thiết bị, ánh sáng và cùng con tàu.`,
    )
    if (underwater) {
      lines.push(
        'Cảnh dưới nước / minh họa tầng sâu là góc bổ trợ; không đổi sang hồ, sông hay bàn bảo dưỡng làm bối cảnh chính.',
      )
    }
  } else if (underwater && onShore) {
    lines.push(
      'Lưu ý: Kịch bản có cảnh trên bờ và dưới nước — giữ cùng một hệ môi trường (cùng hồ/ao/sông), không đổi sang biển hoặc địa hình khác.',
    )
  } else if (underwater && !onShore && !onBoat) {
    lines.push(
      'Môi trường chính: dưới nước / trong nước — không thêm cảnh trên bờ hoặc cần thủ nếu kịch bản không mô tả.',
    )
  }

  if (scientific.length) {
    const nums = scientific.map((s) => String(s.sceneOrder).padStart(2, '0')).join(', ')
    lines.push(
      `Cảnh minh họa khoa học (scene_${nums}): scientific illustration / cutaway — phân biệt với ảnh chụp thực tế; không trình bày như ảnh hiển vi thật.`,
    )
  }

  const envHints = uniqueNonEmpty(
    sorted.flatMap((s) => {
      const blob = `${s.visualDescription} ${s.imagePromptEn} ${s.narration}`
      const hints: string[] = []
      if (/nước ngọt|freshwater|hồ nước|lake/i.test(blob)) hints.push('môi trường nước ngọt / hồ')
      if (/biển|sea |ocean|saltwater/i.test(blob)) hints.push('môi trường biển / nước mặn')
      return hints
    }),
  )
  if (envHints.length === 1) {
    lines.push(`Môi trường gợi ý từ kịch bản: ${envHints[0]} — không tự chuyển sang loại nước khác.`)
  } else if (envHints.length > 1) {
    lines.push(`Môi trường gợi ý từ kịch bản: ${envHints.join(', ')} — giữ nhất quán theo từng cảnh, không trộn sai bối cảnh.`)
  }

  lines.push(
    `imagePromptEn = nền ảnh (EN có thể "no text" = không chữ trong nền); overlay số/screenText theo khối cảnh (không logo) — bắt buộc khi contract có screenText.`,
  )

  return lines.join('\n')
}

function optionalBlock(label: string, value: string | null | undefined): string {
  const text = value?.trim() ?? ''
  if (!text) return ''
  return `${label}:\n${text}\n`
}

function formatChatGptSceneDataBlock(
  c: SceneImageContract,
  scene: ScriptScene,
  displayIndex: number,
): string {
  const num = String(displayIndex).padStart(2, '0')
  const screen =
    c.screenText.trim() || '(trống trong pack — không tự thêm chữ ảnh)'
  const lines = [
    `=== KHỐI CẢNH ${num} | scene_${num}.png ===`,
    `Lệnh: «Tạo ảnh ${displayIndex}» / «Tạo cảnh ${displayIndex}» — chỉ khối này.`,
    `Số cảnh: ${num}`,
    `Tiêu đề / screenText (CHỈ chữ được phép trên ảnh): ${screen}`,
    'Narration (kiến thức — KHÔNG in lên ảnh):',
    c.narration.trim() || '(trống)',
    ...(scene.visualDescription?.trim()
      ? ['sceneVisual (nguyên văn):', scene.visualDescription.trim()]
      : [`Chủ thể minh họa: ${c.mustShow.filter(Boolean).join(' · ') || '(trống)'}`]),
    `Thiết bị: ${c.equipmentLock.join(' · ') || '—'}`,
    `Bối cảnh: ${c.environmentLock}`,
    `Nhân vật: ${c.characterLock}`,
    `Tránh (pack ChatGPT — đã bỏ cấm chữ/logo xung đột overlay): ${normalizeMustNotShowForChatGptExport(c.mustNotShow).join(' · ') || '—'}`,
    'imagePromptEn (nền ChatGPT — đã bỏ cấm chữ/watermark Flux; overlay số/screenText, không logo):',
    stripChatGptOverlayNegativeClauses(c.imagePromptEn) || '(trống)',
  ]
  return lines.join('\n')
}

function formatChatGptCoverDataBlock(title: string, episodeNumber?: number | null): string {
  const coverTitle = productionCoverDisplayTitle(title)
  return [
    '=== KHỐI COVER | cover.png ===',
    'Lệnh: «Tạo cover» — chỉ khối này.',
    `Tiêu đề bìa (CHỈ chữ cover, không số cảnh): ${coverTitle}`,
    visualConsistencyV2CoverCopy(episodeNumber),
    'Must not: narration, screenText cảnh, số cảnh.',
  ].join('\n')
}

export type ChatGptScriptCopyInput = Pick<
  Script,
  'title' | 'hook' | 'caption' | 'hashtags' | 'introduction'
> & {
  scenes: ScriptScene[]
  episodeNumber?: number | null
}

export type ChatGptCopyMode = 'draft' | 'official'

/** Pure formatter — dùng dữ liệu API, không đọc DOM. */
export function formatScriptForChatGptCopy(script: ChatGptScriptCopyInput, mode: ChatGptCopyMode = 'draft'): string {
  const scenes = [...script.scenes].sort((a, b) => a.sceneOrder - b.sceneOrder)
  const episodeNumber = script.episodeNumber ?? parseEpisodeNumberFromTitle(script.title)
  const introRaw = script.introduction ?? ''
  const strippedIntro = stripProductionLock(stripEnvironmentPlan(introRaw))
  const envPlan = readEnvironmentPlan(introRaw)

  const v2Brief = buildVisualConsistencyV2CopyBrief(
    scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      narration: s.narration,
    })),
    { introduction: strippedIntro, episodeNumber },
  )

  const draftBanner =
    mode === 'draft'
      ? [
          '=== BẢN NHÁP — CHƯA KHÓA SẢN XUẤT ===',
          'Prompt/ảnh có thể lệch bản đã duyệt. Khóa sản xuất và dùng Copy Production Pack cho bản chính thức.',
          '',
        ]
      : ['=== BẢN ĐÃ KHÓA — DÙNG SNAPSHOT SẢN XUẤT ===', '']

  const parts: string[] = [
    draftBanner.join('\n'),
    buildChatGptImageGenerationInstruction(episodeNumber),
    '',
    v2Brief,
    '',
    buildScriptConsistencyBrief(scenes, {
      introduction: strippedIntro,
      primaryEnvironment: envPlan?.primaryEnvironment ?? null,
      episodeNumber,
    }),
    '',
    '=== KỊCH BẢN ===',
    '',
  ]

  parts.push(optionalBlock('Tiêu đề video', script.title).trimEnd())
  if (script.hook?.trim()) {
    parts.push(optionalBlock('Hook', script.hook).trimEnd())
  }

  if (script.caption?.trim() || (script.hashtags?.length ?? 0) > 0) {
    parts.push('', '--- TikTok ---')
    if (script.caption?.trim()) parts.push(optionalBlock('Caption', script.caption).trimEnd())
    if (script.hashtags?.length) {
      parts.push(`Hashtag: ${script.hashtags.join(' ')}`)
    }
  }

  const contracts = buildSceneImageContracts(
    introRaw,
    scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      narration: s.narration,
      screenText: s.screenText,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      duration: s.duration,
    })),
    episodeNumber,
  )

  parts.push('', '=== KHỐI DỮ LIỆU ẢNH (nguồn từng file) ===', '')
  parts.push(formatChatGptCoverDataBlock(script.title, episodeNumber), '')
  parts.push(`--- Cảnh (${contracts.length}) — «Tạo ảnh N» → KHỐI CẢNH NN ---`, '')
  for (let i = 0; i < contracts.length; i++) {
    parts.push(formatChatGptSceneDataBlock(contracts[i]!, scenes[i]!, i + 1))
    if (i < contracts.length - 1) parts.push('')
  }

  return parts.join('\n').trimEnd() + '\n'
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  if (typeof document === 'undefined') {
    throw new Error('Clipboard không khả dụng trong môi trường này.')
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)
  textarea.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(textarea)
  if (!ok) throw new Error('Trình duyệt không cho phép sao chép.')
}
import {
  buildCharacterLockImagePromptSuffix,
  readEnvironmentPlan,
  resolveCharacterProfileLock,
  sceneOmitsHumanSubjects,
} from '@fcs/shared'
import {
  buildCloudflarePromptFromImagePromptEn,
  buildGeminiImagePromptFromEn,
  GEMINI_IMAGE_HINTS,
} from '../llm/llm-image-prompt-en'
import { hasStructuredVisual } from '../llm/llm-visual'

export type ScenePromptInput = {
  visualDescription: string
  imagePromptEn?: string
  narration: string
  screenText: string
  sceneOrder: number
}

export type CloudflarePromptContext = {
  scriptTitle?: string
  sceneOrder?: number
  introduction?: string | null
  allScenes?: ScenePromptInput[]
}

export type StructuredCloudflarePrompt = {
  sceneNoteVi: string
  subject: string
  action: string
  location: string
  timeLighting: string
  camera: string
  equipment: string
  negative: string
  /** Parsed from Subject/Action/Location — compact prompt, no duplicate scene note. */
  fromStructuredParse: boolean
}

export type ScriptSharedContext = {
  label: string
  location: string
  timeLighting: string
  equipment: string
  globalNegative: string
}

export const CLOUDFLARE_PROMPT_MAX = 2048

const OUTPUT_GUARDRAILS =
  'Ultra-sharp photorealistic photograph, vertical 9:16 frame. Single photograph — not collage or storyboard. No readable text, logos, or watermarks on the image.'

const GLOBAL_RENDER_NEGATIVE =
  'No storyboard layout, no split-screen UI, no labels burned into the image.'

const VN_SERVICE_POND_SHARED: ScriptSharedContext = {
  label: 'vn-service-pond',
  location:
    'Commercial fishing pond (hồ dịch vụ) in Vietnam with grassy banks, wooden or thatched fishing shelters (chòi/lán câu), calm freshwater, optional carp visible underwater.',
  timeLighting:
    'Bright natural daylight or golden sun with realistic reflections on rippling water; lens flare acceptable when sunny.',
  equipment:
    'Rod, reel, seat box, landing net, bait bowls, aerator paddlewheel when scene mentions oxygen or water flow.',
  globalNegative:
    'No alpine lake, no unrelated ocean surf, no studio white backdrop, no CGI cartoon.',
}

/** Kịch bản demo 5.5D — chỉ dùng tests / preview, không ghi DB. */
export const DEMO_DONG_BUN_SCENES = [
  {
    sceneOrder: 1,
    visualDescription: 'Cảnh bờ đêm, đèn pin chiếu mặt nước, không cần chữ số liệu.',
  },
  {
    sceneOrder: 2,
    visualDescription: 'Cận cảnh tay kiểm tra dây, máy, không zoom thông số kỹ thuật.',
  },
  {
    sceneOrder: 3,
    visualDescription: 'Cần hơi cong nhẹ, mặt nước lặng, giữ góc 9:16.',
  },
  {
    sceneOrder: 4,
    visualDescription: 'Cảnh thu dây, thùng cá hoặc tay không, tùy footage có sẵn.',
  },
] as const

const MUDDY_POND_NIGHT_SHARED: ScriptSharedContext = {
  label: 'vn-muddy-pond-night',
  location:
    'Muddy pond and field edge in rural Vietnam, angler standing on the bank, still freshwater, not open sea or large scenic lake.',
  timeLighting:
    'Nighttime, dark sky, no sunlight, primary light from a handheld flashlight beam on the water.',
  equipment: 'Spinning fishing rod and reel with nylon line, tackle suited to Vietnamese pond fishing.',
  globalNegative:
    'No wooden boats on a wide lake, no mountain lake panorama, no daytime blue sky unless described, no on-screen text or logos.',
}

const STRUCTURED_FIELD_MARKERS = [
  'Subject',
  'Action',
  'Location',
  'Time/lighting',
  'Time and lighting',
  'Camera',
  'Equipment',
  'Avoid',
] as const

const STRUCTURED_MARKER_RE = new RegExp(
  `\\b(?:${STRUCTURED_FIELD_MARKERS.map((m) => m.replace(/\//g, '\\/')).join('|')})\\s*:`,
  'gi',
)

function normalizeVisualSeparators(visual: string) {
  return visual.replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\s*·\s*/g, '\n').trim()
}

function indexStructuredFieldPositions(text: string) {
  const hits: Array<{ label: string; valueStart: number; index: number }> = []
  const re = new RegExp(STRUCTURED_MARKER_RE.source, 'gi')
  let m: RegExpExecArray | null
  while ((m = re.exec(text)) !== null) {
    const label = text.slice(m.index, m.index + m[0].length).replace(/\s*:\s*$/, '')
    hits.push({ label: label.trim(), valueStart: m.index + m[0].length, index: m.index })
  }
  hits.sort((a, b) => a.index - b.index)
  return hits
}

function sliceFieldValue(text: string, valueStart: number, nextIndex: number | undefined) {
  const end = nextIndex ?? text.length
  return text
    .slice(valueStart, end)
    .replace(/\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function fieldByLabel(hits: ReturnType<typeof indexStructuredFieldPositions>, text: string, labels: string[]) {
  for (let i = 0; i < hits.length; i += 1) {
    const hit = hits[i]!
    const canonical = hit.label.toLowerCase()
    for (const label of labels) {
      if (canonical === label.toLowerCase()) {
        const next = hits[i + 1]?.index
        return sliceFieldValue(text, hit.valueStart, next)
      }
    }
  }
  return ''
}

export function visualMentionsNight(visual: string) {
  return /(đêm|ban đêm|đèn pin|ánh sáng đêm|nighttime|flashlight|torch beam)/i.test(visual)
}

export function visualMentionsMidday(visual: string) {
  return /(giữa trưa|trưa nắng|nắng gắt|buổi trưa|noon|midday|harsh sun)/i.test(visual)
}

/** Minimum fields required before any provider runs. */
export function assertSceneHasImageFields(scene: ScenePromptInput) {
  const parts = [scene.visualDescription.trim(), scene.narration.trim(), scene.screenText.trim()].filter(Boolean)
  const prompt = parts.join(' · ')
  if (prompt.length < 3) {
    return { ok: false as const, message: 'Cảnh cần mô tả hình hoặc lời thoại trước khi tạo ảnh.' }
  }
  if (prompt.length > 4000) {
    return { ok: false as const, message: 'Mô tả cảnh quá dài để tạo ảnh.' }
  }
  return { ok: true as const, base: prompt }
}

export function resolveScriptSharedContext(scriptTitle?: string): ScriptSharedContext | null {
  const title = (scriptTitle || '').toLowerCase()
  if (/(hồ dịch vụ|ao câu|hồ câu|cá chép|nắng gắt|bóng râm)/.test(title)) return VN_SERVICE_POND_SHARED
  if (/(đồng bùn|đổng bùn|bùn|đồng nước)/.test(title) && /(đêm|câu)/.test(title)) {
    return MUDDY_POND_NIGHT_SHARED
  }
  if (/(đồng bùn|đổng bùn)/.test(title)) return MUDDY_POND_NIGHT_SHARED
  return null
}

function detectSharedFromVisual(visual: string): ScriptSharedContext | null {
  const v = visual.toLowerCase()
  if (/(hồ dịch vụ|ao câu|hồ câu|chòi|lán câu|quạt nước|cá chép|bóng râm)/.test(v)) {
    return VN_SERVICE_POND_SHARED
  }
  if (/(đồng bùn|đổng bùn|bờ đêm|mặt nước)/.test(v) && visualMentionsNight(v)) {
    return MUDDY_POND_NIGHT_SHARED
  }
  return null
}

export function parseStructuredVisualFields(visual: string) {
  if (!hasStructuredVisual(visual)) return null
  const text = normalizeVisualSeparators(visual)
  const hits = indexStructuredFieldPositions(text)
  if (!hits.length) return null

  const subject = fieldByLabel(hits, text, ['Subject'])
  const action = fieldByLabel(hits, text, ['Action'])
  const location = fieldByLabel(hits, text, ['Location'])
  if (!subject || !action || !location) return null

  return {
    subject,
    action,
    location,
    timeLighting: fieldByLabel(hits, text, ['Time/lighting', 'Time and lighting']),
    camera: fieldByLabel(hits, text, ['Camera']),
    equipment: fieldByLabel(hits, text, ['Equipment']),
    avoid: fieldByLabel(hits, text, ['Avoid']),
  }
}

function defaultTimeLightingForFreeText(visual: string, shared: ScriptSharedContext | null) {
  if (visualMentionsNight(visual)) {
    return shared?.timeLighting?.includes('Night')
      ? shared.timeLighting
      : 'Nighttime or low ambient light as described; flashlight or lamp on water when mentioned.'
  }
  if (visualMentionsMidday(visual)) {
    return 'Bright midday sun, strong natural daylight as described.'
  }
  return shared?.timeLighting || 'Natural lighting faithful to the scene description.'
}

function structureFromFreeTextFallback(
  visual: string,
  sceneOrder: number,
  shared: ScriptSharedContext | null,
): StructuredCloudflarePrompt {
  const v = visual.toLowerCase()
  const timeLighting = defaultTimeLightingForFreeText(visual, shared)
  const negatives = [GLOBAL_RENDER_NEGATIVE, shared?.globalNegative].filter(Boolean).join(' ')

  return {
    sceneNoteVi: visual,
    subject: visual,
    action: 'Scene activity as described above.',
    location: 'Location and environment exactly as in the scene description.',
    timeLighting,
    camera: /(cận cảnh|close-up)/.test(v)
      ? 'Close-up framing as described, vertical 9:16'
      : /(toàn cảnh|wide)/.test(v)
        ? 'Wider shot, vertical 9:16'
        : `Scene ${sceneOrder}: vertical 9:16 photorealistic angle`,
    equipment: shared?.equipment || 'Fishing gear only if implied by the description.',
    negative: negatives,
    fromStructuredParse: false,
  }
}

function structureFromDemoHeuristics(
  visual: string,
  sceneOrder: number,
  shared: ScriptSharedContext | null,
): StructuredCloudflarePrompt | null {
  const v = visual.toLowerCase()
  const useDemo =
    /(đồng bùn|đổng bùn)/.test(v) ||
    (shared?.label === 'vn-muddy-pond-night' && !hasStructuredVisual(visual) && visual.length < 400)

  if (!useDemo) return null

  let subject = 'Vietnamese angler at the water edge'
  let action = 'Fishing activity matching the scene note'
  let camera = 'Natural camera angle, vertical 9:16 frame'

  const isReelIn = sceneOrder === 4 || /(thu dây|thùng cá)/.test(v)
  const isRodBite = sceneOrder === 3 || /(cần hơi cong|mặt nước lặng)/.test(v)
  const isHandsReel =
    sceneOrder === 2 || (/(cận cảnh)/.test(v) && /(dây|máy)/.test(v) && !isReelIn)
  const isBankFlash = visualMentionsNight(visual) && /(bờ|mặt nước|đèn pin|pond)/.test(v)

  if (isReelIn) {
    subject =
      'Angler at the muddy pond bank with spinning rod; optional fish bucket on the ground'
    action = 'Winding nylon line back onto the reel spool — line retrieval, not landing a fish'
    camera = 'Medium shot at bank height, rod toward still water; vertical 9:16'
  } else if (isRodBite) {
    subject = 'Fishing rod tip, line, and calm pond surface'
    action = 'Rod slightly bent, line entering still water'
    camera = 'Medium close-up, rod diagonal in vertical 9:16 frame'
  } else if (isHandsReel) {
    subject = "Angler's hands and spinning reel"
    action = 'Checking nylon line and reel mechanism'
    camera = 'Close-up on hands and reel'
  } else if (isBankFlash) {
    subject = 'Angler at the pond bank'
    action = 'Flashlight beam across still pond water'
    camera = 'Medium shot from bank level, beam visible on water'
  }

  let negative = `${shared?.globalNegative ?? ''} ${GLOBAL_RENDER_NEGATIVE}`.trim()
  if (isReelIn) negative += ' No fish visible in hands or bucket.'

  return {
    sceneNoteVi: visual,
    subject,
    action,
    location: shared?.location || 'Muddy pond bank in rural Vietnam as described.',
    timeLighting: shared?.timeLighting || defaultTimeLightingForFreeText(visual, shared),
    camera,
    equipment: shared?.equipment || 'Spinning rod and reel when appropriate.',
    negative,
    fromStructuredParse: false,
  }
}

export function structureCloudflareScene(
  visualDescription: string,
  sceneOrder: number,
  shared: ScriptSharedContext | null,
): StructuredCloudflarePrompt {
  const visual = visualDescription.trim()
  const parsed = parseStructuredVisualFields(visual)
  if (parsed) {
    const timeFromVisual = parsed.timeLighting.trim()
    let timeLighting = timeFromVisual || defaultTimeLightingForFreeText(visual, shared)
    if (visualMentionsMidday(visual) && visualMentionsNight(visual) === false && !timeFromVisual) {
      timeLighting = defaultTimeLightingForFreeText(visual, null)
    }
    if (visualMentionsMidday(visual) && /night|đêm|flashlight/i.test(timeLighting)) {
      timeLighting = defaultTimeLightingForFreeText(visual, null)
    }

    const camera =
      parsed.camera.trim() ||
      `Scene ${sceneOrder}: distinct camera angle — vertical 9:16 photorealistic frame`
    const negative = [parsed.avoid, baseNegatives(shared), GLOBAL_RENDER_NEGATIVE].filter(Boolean).join(' ')
    return {
      sceneNoteVi: visual,
      subject: parsed.subject,
      action: parsed.action,
      location: parsed.location,
      timeLighting,
      camera,
      equipment: parsed.equipment || shared?.equipment || 'Fishing gear only if implied.',
      negative,
      fromStructuredParse: true,
    }
  }

  const demo = structureFromDemoHeuristics(visual, sceneOrder, shared)
  if (demo) return demo

  return structureFromFreeTextFallback(visual, sceneOrder, shared)
}

function baseNegatives(shared: ScriptSharedContext | null) {
  return shared?.globalNegative ?? ''
}

export function renderStructuredEnglishPrompt(structured: StructuredCloudflarePrompt): string {
  const parts = [
    `Subject: ${structured.subject}`,
    `Action: ${structured.action}`,
    `Location: ${structured.location}`,
    `Time and lighting: ${structured.timeLighting}`,
    `Camera: ${structured.camera}`,
    `Equipment: ${structured.equipment}`,
  ]
  if (structured.negative.trim()) parts.push(`Avoid: ${structured.negative}`)
  parts.push(OUTPUT_GUARDRAILS)

  if (!structured.fromStructuredParse && structured.sceneNoteVi) {
    const note = structured.sceneNoteVi
    const lead = `Scene description: ${note}.`
    const body = parts.join(' ')
    const prompt = `${lead} ${body}`
    return prompt.length > CLOUDFLARE_PROMPT_MAX ? prompt.slice(0, CLOUDFLARE_PROMPT_MAX) : prompt
  }

  const prompt = parts.join(' ')
  if (prompt.length > CLOUDFLARE_PROMPT_MAX) {
    return prompt.slice(0, CLOUDFLARE_PROMPT_MAX)
  }
  return prompt
}

export function shouldAppendNarrationToCloudflarePrompt(visual: string, narration: string) {
  const n = narration.trim()
  if (!n) return false
  const parsed = parseStructuredVisualFields(visual)
  if (parsed?.subject && parsed.action && parsed.location && parsed.timeLighting) return false
  if (hasStructuredVisual(visual) && parsed) return false
  const v = visual.trim()
  if (v.length >= 80) return false
  return true
}

/** 5.5D prompt shape (reference for diff / tests only). */
export function buildCloudflarePromptLegacy55D(visualDescription: string): string {
  const visual = visualDescription.trim()
  const parts = [
    visual,
    visualMentionsNight(visual)
      ? 'Nighttime scene, dark sky, low ambient light; respect lighting in the scene (torch, lamp, moon) — not bright daylight.'
      : null,
    /(bờ|mặt nước|đồng)/i.test(visual)
      ? 'Riverbank, pond margin, or muddy field edge at the shoreline; stay at the bank — no idyllic wide lake with distant boats.'
      : null,
    /(đèn pin|flashlight)/i.test(visual) ? 'Flashlight or lamp beam on the water, directional light as described.' : null,
    OUTPUT_GUARDRAILS,
  ].filter(Boolean)
  return parts.join(' ').slice(0, CLOUDFLARE_PROMPT_MAX)
}

export function buildCloudflarePromptFromVisual(
  visualDescription: string,
  context: CloudflarePromptContext = {},
  narrationHint?: string,
): string {
  const visual = visualDescription.trim()
  if (!visual) throw new Error('Thiếu mô tả hình (visualDescription) cho Cloudflare.')

  const shared =
    resolveScriptSharedContext(context.scriptTitle) ?? detectSharedFromVisual(visual)
  const sceneOrder = context.sceneOrder ?? 1
  const structured = structureCloudflareScene(visual, sceneOrder, shared)
  const prompt = renderStructuredEnglishPrompt(structured)

  const hint = (narrationHint || '').trim().slice(0, 160)
  if (!shouldAppendNarrationToCloudflarePrompt(visual, hint)) return prompt

  const extra = `Narration context only (do not render as text): ${hint}`
  const merged = `${prompt} ${extra}`
  return merged.length > CLOUDFLARE_PROMPT_MAX ? merged.slice(0, CLOUDFLARE_PROMPT_MAX) : merged
}

export function previewCloudflarePromptsForScript(
  scriptTitle: string,
  scenes: ReadonlyArray<{ sceneOrder: number; visualDescription: string }>,
): Array<{ sceneOrder: number; legacy: string; structured: string; visualDescription: string }> {
  return scenes.map((scene) => ({
    sceneOrder: scene.sceneOrder,
    visualDescription: scene.visualDescription,
    legacy: buildCloudflarePromptLegacy55D(scene.visualDescription),
    structured: buildCloudflarePromptFromVisual(scene.visualDescription, {
      scriptTitle,
      sceneOrder: scene.sceneOrder,
    }),
  }))
}

function withStoredEnvironmentPlan(prompt: string, introduction?: string | null): string {
  const plan = readEnvironmentPlan(introduction ?? '')
  if (!plan) return prompt
  const note = `Environment lock: ${plan.primaryEnvironment}. ${plan.environmentDescription} Keep the same person, clothes, tackle, time of day and light. Do not switch this video to a lake, river, or sea unless the lock names that place.`
  return `${prompt} ${note}`.replace(/\s+/g, ' ').trim().slice(0, CLOUDFLARE_PROMPT_MAX)
}

function appendCharacterLockToPrompt(base: string, scene: ScenePromptInput, context: CloudflarePromptContext): string {
  if (
    sceneOmitsHumanSubjects(scene.visualDescription, scene.imagePromptEn ?? '') &&
    !/cần thủ|woman|man|angler/i.test(scene.visualDescription)
  ) {
    return base
  }
  const slices = (context.allScenes ?? [scene]).map((s, i) => ({
    sceneOrder: s.sceneOrder ?? context.sceneOrder ?? i + 1,
    visualDescription: s.visualDescription,
    imagePromptEn: s.imagePromptEn ?? '',
    narration: s.narration,
  }))
  const lock = resolveCharacterProfileLock(context.introduction, slices)
  const suffix = buildCharacterLockImagePromptSuffix(lock, {
    visualDescription: scene.visualDescription,
    imagePromptEn: scene.imagePromptEn ?? '',
  })
  if (!suffix) return base
  const merged = `${base} ${suffix}`
  return merged.replace(/\s+/g, ' ').trim().slice(0, CLOUDFLARE_PROMPT_MAX)
}

export function buildSceneImagePromptForGemini(
  scene: ScenePromptInput,
  context: CloudflarePromptContext = {},
): string {
  const en = scene.imagePromptEn?.trim()
  let base: string
  if (en) {
    try {
      base = buildGeminiImagePromptFromEn(en)
    } catch {
      base = buildSceneImagePrompt(scene, 'cloudflare', context)
      base = `${base} ${GEMINI_IMAGE_HINTS}`.replace(/\s+/g, ' ').trim()
    }
  } else {
    base = buildSceneImagePrompt(scene, 'cloudflare', context)
    base = `${base} ${GEMINI_IMAGE_HINTS}`.replace(/\s+/g, ' ').trim()
  }
  return withStoredEnvironmentPlan(appendCharacterLockToPrompt(base, scene, context), context.introduction)
}

/** Prompt stored on the asset and sent to the image provider. */
export function buildSceneImagePrompt(
  scene: ScenePromptInput,
  provider: 'fake' | 'cloudflare',
  context: CloudflarePromptContext = {},
): string {
  const check = assertSceneHasImageFields(scene)
  if (!check.ok) throw new Error(check.message)

  if (provider === 'cloudflare') {
    const en = scene.imagePromptEn?.trim()
    if (en) {
      try {
        return withStoredEnvironmentPlan(buildCloudflarePromptFromImagePromptEn(en), context.introduction)
      } catch {
        // imagePromptEn hỏng trong DB — fallback builder cũ
      }
    }
    const visual = scene.visualDescription.trim()
    if (visual) {
      return buildCloudflarePromptFromVisual(
        visual,
        {
          scriptTitle: context.scriptTitle,
          sceneOrder: context.sceneOrder ?? scene.sceneOrder,
        },
        scene.narration,
      )
    }
    return `${check.base}. ${OUTPUT_GUARDRAILS}`.slice(0, CLOUDFLARE_PROMPT_MAX)
  }
  return check.base
}
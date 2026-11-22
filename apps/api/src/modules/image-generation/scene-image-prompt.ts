export type ScenePromptInput = {
  visualDescription: string
  narration: string
  screenText: string
  sceneOrder: number
}

export type CloudflarePromptContext = {
  scriptTitle?: string
  sceneOrder?: number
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
  'Portrait 9:16 photorealistic photograph, cinematic. No text, no logo, no watermark.'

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
    'No wooden boats rowboats on a wide lake, no mountain lake panorama, no daytime blue sky, no marina, no crowds, no on-screen text or UI, no brand logos.',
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
  if (/(đồng bùn|đổng bùn|bùn|đồng nước)/.test(title) && /(đêm|câu)/.test(title)) {
    return MUDDY_POND_NIGHT_SHARED
  }
  if (/(đồng bùn|đổng bùn)/.test(title)) return MUDDY_POND_NIGHT_SHARED
  return null
}

function detectSharedFromVisual(visual: string): ScriptSharedContext | null {
  const v = visual.toLowerCase()
  if (/(đồng bùn|đổng bùn|bờ đêm|mặt nước)/.test(v) && /(đêm|đèn pin)/.test(v)) {
    return MUDDY_POND_NIGHT_SHARED
  }
  return null
}

export function structureCloudflareScene(
  visualDescription: string,
  sceneOrder: number,
  shared: ScriptSharedContext | null,
): StructuredCloudflarePrompt {
  const visual = visualDescription.trim()
  const v = visual.toLowerCase()
  const base = shared ?? {
    label: 'generic',
    location: 'Location exactly as described in the Vietnamese scene note.',
    timeLighting: /đêm|ban đêm/.test(v)
      ? 'Nighttime, dark sky, low ambient light.'
      : 'Lighting faithful to the scene description.',
    equipment: /cần câu|máy|dây|rod|reel/.test(v)
      ? 'Fishing rod, reel, and line as appropriate.'
      : 'Fishing gear only if implied by the scene.',
    globalNegative: 'No unrelated boats on a wide lake, no daytime unless described, no text or logos.',
  }

  let subject = 'Vietnamese angler at the water edge'
  let action = 'Fishing activity matching the scene note'
  let camera = 'Natural camera angle, vertical 9:16 frame'

  const isReelIn = sceneOrder === 4 || /(thu dây|thùng cá)/.test(v)
  const isRodBite = sceneOrder === 3 || /(cần hơi cong|mặt nước lặng)/.test(v)
  const isHandsReel =
    sceneOrder === 2 || (/(cận cảnh)/.test(v) && /(dây|máy)/.test(v) && !isReelIn)
  const isBankFlash = sceneOrder === 1 || /bờ đêm|đèn pin/.test(v)

  if (isReelIn) {
    subject =
      'Angler standing at the muddy pond bank with spinning rod; optional empty fish bucket on the ground to one side of their feet (may be absent if scene note says empty hands)'
    action =
      'Turning the reel handle to wind nylon line back onto the spool — end-of-session line retrieval only, not fighting or landing a fish; hands may hold only rod and line'
    camera =
      'Medium shot at bank height, rod angled toward still water; when bucket is shown, it sits on muddy ground in lower frame, not floating'
  } else if (isRodBite) {
    subject = 'Fishing rod tip, line, and calm pond surface'
    action = 'Rod slightly bent, line entering still water, waiting quietly for a bite'
    camera = 'Medium close-up, rod diagonal in vertical 9:16 frame, water in lower half'
  } else if (isHandsReel) {
    subject = "Angler's hands and spinning reel"
    action = 'Checking nylon line and reel mechanism before fishing, fingers on line'
    camera = 'Close-up, shallow depth of field, tight framing on hands and reel'
  } else if (isBankFlash) {
    subject = 'Single angler at the pond bank (or over-the-shoulder POV from the bank)'
    action = 'Shining a flashlight beam across still pond water, studying the surface'
    camera = 'Medium shot from bank level, flashlight beam clearly visible on water'
  }

  if (/(cận cảnh|close-up)/.test(v)) {
    camera = 'Close-up framing as described'
  }
  if (/(toàn cảnh|wide)/.test(v)) {
    camera = 'Wider environmental shot while keeping subject and action clear'
  }

  let negative = base.globalNegative
  if (isReelIn) {
    negative += ' No fish visible in hands, bucket, or air; no jumping or landed trophy catch.'
  }

  return {
    sceneNoteVi: visual,
    subject,
    action,
    location: base.location,
    timeLighting: base.timeLighting,
    camera,
    equipment: base.equipment,
    negative,
  }
}

export function renderStructuredEnglishPrompt(structured: StructuredCloudflarePrompt): string {
  const lines = [
    `Vietnamese scene note (authority): ${structured.sceneNoteVi}`,
    `Subject: ${structured.subject}`,
    `Action: ${structured.action}`,
    `Location: ${structured.location}`,
    `Time and lighting: ${structured.timeLighting}`,
    `Camera: ${structured.camera}`,
    `Equipment: ${structured.equipment}`,
    `Avoid: ${structured.negative}`,
    OUTPUT_GUARDRAILS,
  ]
  const prompt = lines.join(' ')
  if (prompt.length > CLOUDFLARE_PROMPT_MAX) {
    return prompt.slice(0, CLOUDFLARE_PROMPT_MAX)
  }
  return prompt
}

/** 5.5D prompt shape (reference for diff / tests only). */
export function buildCloudflarePromptLegacy55D(visualDescription: string): string {
  const visual = visualDescription.trim()
  const parts = [
    visual,
    /(đêm|ban đêm)/i.test(visual)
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
): string {
  const visual = visualDescription.trim()
  if (!visual) throw new Error('Thiếu mô tả hình (visualDescription) cho Cloudflare.')

  const shared =
    resolveScriptSharedContext(context.scriptTitle) ?? detectSharedFromVisual(visual)
  const sceneOrder = context.sceneOrder ?? 1
  const structured = structureCloudflareScene(visual, sceneOrder, shared)
  return renderStructuredEnglishPrompt(structured)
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

/** Prompt stored on the asset and sent to the image provider. */
export function buildSceneImagePrompt(
  scene: ScenePromptInput,
  provider: 'fake' | 'cloudflare',
  context: CloudflarePromptContext = {},
): string {
  const check = assertSceneHasImageFields(scene)
  if (!check.ok) throw new Error(check.message)

  if (provider === 'cloudflare') {
    const visual = scene.visualDescription.trim()
    if (visual) {
      return buildCloudflarePromptFromVisual(visual, {
        scriptTitle: context.scriptTitle,
        sceneOrder: context.sceneOrder ?? scene.sceneOrder,
      })
    }
    return `${check.base}. ${OUTPUT_GUARDRAILS}`.slice(0, CLOUDFLARE_PROMPT_MAX)
  }
  return check.base
}
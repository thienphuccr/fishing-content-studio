import type { LlmDraft } from './llm.types'

const VI_STOP = new Set([
  'này',
  'đó',
  'đây',
  'khi',
  'thì',
  'và',
  'một',
  'các',
  'cho',
  'với',
  'là',
  'có',
  'cần',
  'thử',
  'xem',
  'nên',
  'rất',
  'như',
  'để',
  'càng',
  'scene',
  'photorealistic',
  'documentary',
  'vertical',
  'fishing',
  'vietnamese',
  'distinct',
  'camera',
  'angle',
  'image',
  'text',
  'watermarks',
  'equipment',
  'bước',
  'tiếp',
  'theo',
  'nhắc',
  'lần',
])

export function significantWords(text: string, minLen = 4): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= minLen && !VI_STOP.has(w))
}

export function tokenOverlapRatio(a: string, b: string, minLen = 4): number {
  const wa = significantWords(a, minLen)
  const wb = significantWords(b, minLen)
  if (!wa.length || !wb.length) return 0
  const setA = new Set(wa)
  let shared = 0
  for (const w of wb) {
    if (setA.has(w)) shared += 1
  }
  return shared / Math.min(setA.size, new Set(wb).size)
}

/** Trùng ý: tỷ lệ token chung cao và (với cặp ngắn–dài) phần lớn token của đoạn ngắn nằm trong đoạn dài. */
export function narrationsOverlapTooMuch(a: string, b: string, threshold = 0.55): boolean {
  const ta = a.trim().toLowerCase()
  const tb = b.trim().toLowerCase()
  if (ta === tb) return true
  const ratio = tokenOverlapRatio(a, b)
  if (ratio < threshold) return false
  const wa = significantWords(a)
  const wb = significantWords(b)
  if (!wa.length || !wb.length) return false
  const short = wa.length <= wb.length ? wa : wb
  const long = wa.length <= wb.length ? wb : wa
  const longSet = new Set(long)
  let contained = 0
  for (const w of short) {
    if (longSet.has(w)) contained += 1
  }
  const containment = contained / short.length
  if (short.length <= 5) {
    return containment >= 0.85
  }
  return containment >= 0.7
}

const COLLAGE_IMAGE_PATTERNS: RegExp[] = [
  /\bcollage\b/i,
  /\bcontact\s+sheet\b/i,
  /\bsplit[- ]screen\b/i,
  /\bmulti[- ]panel\b/i,
  /\bmultiple\s+panels\b/i,
  /\b(grid|montage)\s+of\s+(images|photos|pictures)\b/i,
  /\bphoto\s+montage\b/i,
  /\bimage\s+montage\b/i,
  /\b\d+[- ]panel\b/i,
  /\btriptych\b/i,
  /\bstoryboard\s+(grid|panel)\b/i,
]

const NEGATIVE_COMPOSITION_SCRUB: RegExp[] = [
  /\b(no|not|without)\s+(a\s+)?(collage|multi[-\s]?panels?|contact\s+sheets?|split[-\s]?screens?|montages?|triptychs?)\b/gi,
  /\bnot\s+a\s+(collage|montage|multi[-\s]?panel)\b/gi,
  /\bavoid\s*(:\s*)?(collage|multi[-\s]?panels?|contact\s+sheets?|split[-\s]?screens?)\b/gi,
  /\b(collage|multi[-\s]?panel)\s*:\s*no\b/gi,
  /\b(single\s+(?:photo(?:graph)?|image|frame))\s*[,;]?\s*(?:no|not|without)\s+/gi,
]

/** Bỏ cảnh báo phủ định (Gemini hay ghi "no collage", "no multi-panel") — chỉ bắt yêu cầu ghép ảnh thật. */
export function scrubNegativeImageCompositionTerms(imagePromptEn: string): string {
  let t = imagePromptEn
  for (const re of NEGATIVE_COMPOSITION_SCRUB) {
    t = t.replace(re, ' ')
  }
  return t.replace(/\s+/g, ' ').trim()
}

function scrubCollageNegatives(imagePromptEn: string): string {
  return scrubNegativeImageCompositionTerms(imagePromptEn)
}

export function collageImagePromptError(imagePromptEn: string, sceneIndex: number): string | null {
  const t = scrubCollageNegatives(imagePromptEn.trim())
  for (const pattern of COLLAGE_IMAGE_PATTERNS) {
    if (pattern.test(t)) {
      return `Cảnh ${sceneIndex + 1}: imagePromptEn phải mô tả một ảnh đơn — không collage/contact sheet/panel ghép.`
    }
  }
  return null
}

const TECHNICAL_OVERASSERT_PATTERNS: RegExp[] = [
  /nguyên nhân chính là do/i,
  /nguyên nhân (chính|duy nhất) (là|do)/i,
  /chắc chắn (100\s*%|một trăm phần trăm|là|do|rằng)/i,
  /luôn luôn (đúng|hiệu quả|thành công)/i,
  /tuyệt đối không (sai|thất bại)/i,
  /khẳng định (là|chắc|rằng)/i,
  /đó chính là (nguyên nhân|lý do)/i,
  /100\s*%\s*(là|do)/i,
  /dấu hiệu (chắc chắn|chính xác) (là|cho thấy)/i,
]

export function technicalOverassertError(narration: string, sceneIndex: number): string | null {
  for (const pattern of TECHNICAL_OVERASSERT_PATTERNS) {
    if (pattern.test(narration)) {
      return `Cảnh ${sceneIndex + 1}: tránh khẳng định nguyên nhân chắc chắn — dùng “có thể”, “thường”, “một khả năng”.`
    }
  }
  return null
}

function extractVisualField(visualDescription: string, label: string): string {
  const re = new RegExp(`${label}:\\s*([^.·\\n]+)`, 'iu')
  const match = visualDescription.match(re)
  return match?.[1]?.trim().toLowerCase() ?? ''
}

function normalizeImagePromptEn(prompt: string): string {
  return prompt
    .toLowerCase()
    .replace(/scene\s*\d+/gi, '')
    .replace(/distinct\s+camera\s+angle[^.]*\.?/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function sceneVisualTooSimilar(
  prev: { visualDescription: string; imagePromptEn: string },
  next: { visualDescription: string; imagePromptEn: string },
): boolean {
  const prevAction = extractVisualField(prev.visualDescription, 'Action')
  const nextAction = extractVisualField(next.visualDescription, 'Action')
  const prevSubject = extractVisualField(prev.visualDescription, 'Subject')
  const nextSubject = extractVisualField(next.visualDescription, 'Subject')

  if (prevAction.length >= 4 && nextAction.length >= 4 && prevAction !== nextAction) {
    return false
  }
  if (prevSubject.length >= 3 && nextSubject.length >= 3 && prevSubject !== nextSubject) {
    return false
  }
  if (
    prevAction.length >= 4 &&
    nextAction.length >= 4 &&
    prevAction === nextAction &&
    prevSubject === nextSubject
  ) {
    return true
  }

  const prevEn = normalizeImagePromptEn(prev.imagePromptEn)
  const nextEn = normalizeImagePromptEn(next.imagePromptEn)
  if (prevEn.length >= 40 && nextEn.length >= 40 && prevEn === nextEn) {
    return true
  }

  return false
}

/** Kiểm tra cảnh khác ý narration và hình minh họa — không chỉ đổi góc máy. */
export function validateDraftSceneDistinctness(draft: LlmDraft): void {
  const scenes = draft.scenes
  for (let i = 0; i < scenes.length; i++) {
    const err = technicalOverassertError(scenes[i]!.narration, i)
    if (err) throw new Error(err)
    const collage = collageImagePromptError(scenes[i]!.imagePromptEn ?? '', i)
    if (collage) throw new Error(collage)

    for (let j = 0; j < i; j++) {
      if (narrationsOverlapTooMuch(scenes[j]!.narration, scenes[i]!.narration)) {
        throw new Error(
          `Cảnh ${i + 1} trùng ý lời thoại với cảnh ${j + 1} — mỗi cảnh cần thông tin hoặc bước mới.`,
        )
      }
    }

    if (i > 0 && sceneVisualTooSimilar(scenes[i - 1]!, scenes[i]!)) {
      throw new Error(
        `Cảnh ${i + 1} hình minh họa quá giống cảnh ${i} — đổi hành động/đối tượng minh họa, không chỉ góc máy.`,
      )
    }
  }
}
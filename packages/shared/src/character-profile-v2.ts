/**
 * Character Consistency V2 — VISUAL_BIBLE + khóa hồ sơ theo từng video.
 */

import { sceneOmitsHumanSubjects } from './scene-human-subjects'

export type SceneTextSlice = {
  sceneOrder: number
  visualDescription: string
  imagePromptEn: string
  narration: string
}

const BIBLE_MARKER = /VISUAL_BIBLE\s*\(/i

const BIBLE_FIELD_KEYS = [
  'Bối cảnh',
  'Thời gian/ánh sáng',
  'Chủ thể',
  'Thiết bị',
  'Phong cách hình',
  'Nhất quán',
] as const

export type ParsedVisualBible = {
  setting?: string
  timeLighting?: string
  mainSubject?: string
  equipment?: string
  imageStyle?: string
  consistencyNotes?: string
  rawBlock?: string
}

export type CharacterGenderHint = 'female' | 'male' | 'dual' | null

export type CharacterProfileLock = {
  locked: boolean
  sources: Array<'visual_bible' | 'scene_fields'>
  gender: CharacterGenderHint
  characterCount: 1 | 2 | null
  summaryLines: string[]
  bible: ParsedVisualBible | null
}

const GENERIC_SUBJECT_PATTERNS = [
  /^cần thủ$/i,
  /^người câu$/i,
  /^cần thủ\s+có\s+kinh nghiệm/i,
  /^người câu với cần/i,
  /^người câu với cần máy/i,
  /^chủ thể chính$/i,
]

export function parseVisualBibleFromIntroduction(introduction: string | undefined | null): ParsedVisualBible | null {
  const text = introduction?.trim() ?? ''
  if (!text || !BIBLE_MARKER.test(text)) return null

  const start = text.search(BIBLE_MARKER)
  const slice = text.slice(start)
  const endMatch = slice.search(/\nPhong cách hình:\s*[^\n]+\s*·\s*Thời lượng/i)
  const block = endMatch > 0 ? slice.slice(0, endMatch) : slice.split('\n\n')[0] ?? slice

  const parsed: ParsedVisualBible = { rawBlock: block.trim() }
  for (const line of block.split('\n')) {
    const trimmed = line.trim()
    for (const label of BIBLE_FIELD_KEYS) {
      const prefix = `${label}:`
      if (trimmed.startsWith(prefix)) {
        const value = trimmed.slice(prefix.length).trim()
        switch (label) {
          case 'Bối cảnh':
            parsed.setting = value
            break
          case 'Thời gian/ánh sáng':
            parsed.timeLighting = value
            break
          case 'Chủ thể':
            parsed.mainSubject = value
            break
          case 'Thiết bị':
            parsed.equipment = value
            break
          case 'Phong cách hình':
            parsed.imageStyle = value
            break
          case 'Nhất quán':
            parsed.consistencyNotes = value
            break
          default:
            break
        }
      }
    }
  }

  if (!parsed.mainSubject && !parsed.consistencyNotes && !parsed.setting) return null
  return parsed
}

export function isGenericCharacterSubject(text: string): boolean {
  const t = text.trim()
  if (!t) return true
  if (GENERIC_SUBJECT_PATTERNS.some((re) => re.test(t))) return true
  if (/^(cần thủ|người câu)\b/i.test(t) && !detectGenderInText(t) && !/\d{2}\s*[–-]\s*\d{2}/.test(t)) {
    if (!/sport fishing|nữ|nam|woman|man|female|male/i.test(t)) return true
  }
  return false
}

export function detectGenderInText(text: string): CharacterGenderHint {
  const t = text
  const dual =
    /cần thủ\s*[ab]\b/i.test(t) ||
    /\bangler\s*[ab]\b/i.test(t) ||
    /hai\s+(cần thủ|người|angler)/i.test(t) ||
    /two\s+(float\s+)?anglers/i.test(t)
  if (dual) return 'dual'

  const female =
    /cần thủ nữ|cô gái|phụ nữ/i.test(t) ||
    /(?:^|[\s,;(])nữ(?:$|[\s,;.])/i.test(t) ||
    /\b(women|woman|female)\b/i.test(t) ||
    /vietnamese woman/i.test(t) ||
    /\bcô\s+cần thủ\b/i.test(t)
  const male =
    /\bcần thủ nam\b/i.test(t) ||
    /\bđàn ông\b/i.test(t) ||
    /\b(man|men|male)\b/i.test(t) ||
    /vietnamese man/i.test(t) ||
    /\banh\s+cần thủ\b/i.test(t) ||
    /\byoung man\b/i.test(t)

  if (female && male) return 'dual'
  if (female) return 'female'
  if (male) return 'male'
  return null
}

function detectCharacterCountInText(text: string): 1 | 2 | null {
  if (/cần thủ\s*[ab]\b|hai\s+(cần thủ|người)|two\s+anglers/i.test(text)) return 2
  if (/\bmột\s+(nữ|nam|cần thủ)|single\s+angler|one\s+(woman|man)\s+angler/i.test(text)) return 1
  return null
}

function bibleLocksCharacterProfile(bible: ParsedVisualBible): boolean {
  const subject = bible.mainSubject ?? ''
  const notes = bible.consistencyNotes ?? ''
  const blob = `${subject} ${notes} ${bible.equipment ?? ''}`

  if (detectGenderInText(blob)) return true

  const hasAge = /\d{2}\s*[–-]\s*\d{2}\s*tuổi|\b\d{2}\s*tuổi|mid-20s|early 20s/i.test(blob)
  const hasStyle = /sport fishing|phong cách thể thao|athletic/i.test(blob)
  const hasIdentityLock =
    /cùng khuôn mặt|cùng tóc|giữ.*(khuôn mặt|tóc|trang phục)|same face|same outfit/i.test(notes)

  if (!isGenericCharacterSubject(subject) && (hasAge || hasStyle)) return true
  if (hasIdentityLock && !isGenericCharacterSubject(subject)) return true
  if (hasIdentityLock && detectGenderInText(notes)) return true

  return false
}

export function scriptHasExplicitCharacterProfile(allSceneText: string): boolean {
  const blob = allSceneText.toLowerCase()
  return (
    /cần thủ\s*[ab]\b/.test(blob) ||
    /\bangler\s*[ab]\b/.test(blob) ||
    /áo\s*navy/.test(blob) ||
    /nón\s*rêu|olive-green cap/.test(blob) ||
    /phao\s*đỏ|red float/.test(blob) ||
    /phao\s*xanh|green float/.test(blob) ||
    /áo\s*olive/.test(blob) ||
    /grey cap|nón\s*xám/.test(blob) ||
    detectGenderInText(allSceneText) === 'female' ||
    detectGenderInText(allSceneText) === 'male'
  )
}

function mergeGender(a: CharacterGenderHint, b: CharacterGenderHint): CharacterGenderHint {
  if (a === 'dual' || b === 'dual') return 'dual'
  if (a && b && a !== b) return 'dual'
  return a ?? b
}

export function resolveCharacterProfileLock(
  introduction: string | undefined | null,
  scenes: SceneTextSlice[],
): CharacterProfileLock {
  const bible = parseVisualBibleFromIntroduction(introduction)
  const allText = scenes
    .map((s) => `${s.visualDescription} ${s.imagePromptEn} ${s.narration}`)
    .join('\n')

  const sources: CharacterProfileLock['sources'] = []
  let locked = false

  if (bible && bibleLocksCharacterProfile(bible)) {
    locked = true
    sources.push('visual_bible')
  }
  if (scriptHasExplicitCharacterProfile(allText)) {
    locked = true
    if (!sources.includes('scene_fields')) sources.push('scene_fields')
  }

  const bibleBlob = bible
    ? `${bible.mainSubject ?? ''} ${bible.consistencyNotes ?? ''} ${bible.equipment ?? ''}`
    : ''
  const bibleGender = bible ? detectGenderInText(bibleBlob) : null
  const sceneGender = detectGenderInText(allText)

  let gender: CharacterGenderHint
  if (sources.includes('visual_bible') && bibleGender) {
    gender = bibleGender
  } else if (bibleGender && sceneGender && bibleGender !== sceneGender) {
    gender = bibleGender
  } else {
    gender = mergeGender(bibleGender, sceneGender)
  }

  let characterCount =
    detectCharacterCountInText(bibleBlob) ?? detectCharacterCountInText(allText) ?? null
  if (gender === 'dual') characterCount = 2

  const summaryLines: string[] = []
  if (bible?.mainSubject) summaryLines.push(`Chủ thể (VISUAL_BIBLE): ${bible.mainSubject}`)
  if (bible?.consistencyNotes) summaryLines.push(`Nhất quán: ${bible.consistencyNotes}`)
  if (gender === 'female') summaryLines.push('Giới tính khóa: nữ — không đổi sang nam.')
  if (gender === 'male') summaryLines.push('Giới tính khóa: nam — không đổi sang nữ.')
  if (gender === 'dual') summaryLines.push('Hai nhân vật — giữ đúng A/B hoặc cặp đã mô tả trong từng cảnh.')
  if (characterCount === 1) summaryLines.push('Một nhân vật có người xuyên suốt video.')
  if (characterCount === 2) summaryLines.push('Hai nhân vật — không gộp thành một người.')

  if (locked && summaryLines.length === 0 && bible?.mainSubject) {
    summaryLines.push(`Chủ thể: ${bible.mainSubject}`)
  }

  return {
    locked,
    sources,
    gender,
    characterCount,
    summaryLines,
    bible,
  }
}

export function formatVisualBibleCopyBlock(bible: ParsedVisualBible): string {
  const lines = ['=== VISUAL_BIBLE (hồ sơ nhân vật / bối cảnh video) ===']
  if (bible.setting) lines.push(`Bối cảnh: ${bible.setting}`)
  if (bible.timeLighting) lines.push(`Thời gian/ánh sáng: ${bible.timeLighting}`)
  if (bible.mainSubject) lines.push(`Chủ thể: ${bible.mainSubject}`)
  if (bible.equipment) lines.push(`Thiết bị: ${bible.equipment}`)
  if (bible.imageStyle) lines.push(`Phong cách hình: ${bible.imageStyle}`)
  if (bible.consistencyNotes) lines.push(`Nhất quán: ${bible.consistencyNotes}`)
  return lines.join('\n')
}

export function buildCharacterLockCopyBlock(lock: CharacterProfileLock): string {
  if (!lock.locked) return ''
  const parts = [
    '=== Visual Consistency V2 — CHARACTER LOCK ===',
    'Hồ sơ nhân vật đã khóa cho video này — KHÔNG tự chọn lại giới, tuổi, khuôn mặt, tóc, trang phục hay số người.',
    ...lock.summaryLines.map((l) => `- ${l}`),
    '- Giữ đúng Subject, sceneVisual và imagePromptEn từng cảnh; đồng nhất xuyên suốt các cảnh có người.',
    '- Không áp gợi ý luân phiên giới/trang phục (40/40/20) hay đổi outfit — kịch bản đã duyệt giữ nguyên.',
  ]
  return parts.join('\n')
}

function sceneSuggestsMale(blob: string): boolean {
  return (
    /\b(man|men|male)\b/i.test(blob) ||
    /\byoung man\b/i.test(blob) ||
    /\bhe\s+(holds|wears|stands)\b/i.test(blob) ||
    (/two\s+(float\s+)?anglers/i.test(blob) && !/\b(woman|women|female)\b/i.test(blob)) ||
    /\bangler\s*a\b.*\bangler\s*b\b/i.test(blob)
  )
}

function sceneSuggestsFemale(blob: string): boolean {
  return /\b(woman|women|female)\b/i.test(blob) || /\b(nữ|cô gái)\b/i.test(blob) || /vietnamese woman/i.test(blob)
}

export function detectCharacterProfileConflicts(
  lock: CharacterProfileLock,
  scenes: SceneTextSlice[],
): string[] {
  if (!lock.locked) return []

  const warnings: string[] = []
  const sorted = [...scenes].sort((a, b) => a.sceneOrder - b.sceneOrder)

  for (const s of sorted) {
    if (sceneOmitsHumanSubjects(s.visualDescription, s.imagePromptEn)) continue
    const blob = `${s.visualDescription} ${s.imagePromptEn}`
    const label = `scene_${String(s.sceneOrder).padStart(2, '0')}`

    if (lock.gender === 'female' && sceneSuggestsMale(blob) && !sceneSuggestsFemale(blob)) {
      warnings.push(
        `${label}: imagePromptEn/sceneVisual gợi ý nam (vd. man/male/anglers) trong khi CHARACTER LOCK là nữ — cần sửa dữ liệu kịch bản, không vẽ nam.`,
      )
    }
    if (lock.gender === 'male' && sceneSuggestsFemale(blob) && !sceneSuggestsMale(blob)) {
      warnings.push(
        `${label}: mô tả gợi ý nữ trong khi CHARACTER LOCK là nam — cần sửa dữ liệu kịch bản.`,
      )
    }
    if (lock.characterCount === 1 && /cần thủ\s*[ab]\b|hai\s+người|two\s+anglers/i.test(blob)) {
      warnings.push(`${label}: mô tả hai nhân vật nhưng hồ sơ khóa một người — kiểm tra Subject/imagePromptEn.`)
    }
  }

  if (lock.gender === 'female' && lock.bible) {
    const bibleMale = detectGenderInText(lock.bible.mainSubject ?? '') === 'male'
    if (bibleMale) {
      warnings.push('VISUAL_BIBLE Chủ thể ghi nam nhưng hồ sơ khóa nữ từ cảnh — ưu tiên chỉnh bible cho khớp.')
    }
  }

  return warnings
}

/** Prompt EN ngắn cho Gemini/Cloudflare khi hồ sơ đã khóa (cảnh có người). */
export function buildCharacterLockImagePromptSuffix(
  lock: CharacterProfileLock,
  scene: Pick<SceneTextSlice, 'visualDescription' | 'imagePromptEn'>,
): string {
  if (!lock.locked) return ''
  if (sceneOmitsHumanSubjects(scene.visualDescription, scene.imagePromptEn)) return ''

  const parts = [
    'Character consistency lock for this video:',
    ...lock.summaryLines.slice(0, 4),
  ]
  if (lock.gender === 'female') parts.push('Same young Vietnamese woman angler in every human scene; do not depict a man.')
  if (lock.gender === 'male') parts.push('Same male angler identity in every human scene; do not change gender.')
  if (lock.gender === 'dual') parts.push('Keep exactly two distinct anglers as described in scene Subject; do not merge into one person.')
  parts.push('Match approved scene visual and imagePromptEn; do not add extra people.')
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}
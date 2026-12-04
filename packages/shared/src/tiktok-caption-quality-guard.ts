import { parseEpisodeNumberFromTitle, resolveContentBrand } from './content-brand'
import {
  peEightCastSuperiorityError,
  peFourAbrasionSuperiorityError,
  peLineAbsolutePerformanceError,
  validatePeLineDraftText,
} from './script-quality-guard-pe-line'

export const TIKTOK_CAPTION_V2_MIN_CHARS = 80
export const TIKTOK_CAPTION_V2_MAX_CHARS = 280
export const TIKTOK_HASHTAG_MIN = 3
export const TIKTOK_HASHTAG_MAX = 5

const BANNED_HASHTAGS = new Set(['fyp', 'viral', 'xuhuong', 'trending', 'foryou', 'foryoupage'])
const HASHTAG_TOKEN = /^#[\p{L}\p{N}_]{2,39}$/u

const BORING_OPENERS = /^(trong video này|video này|clip này|phân tích(\s+chi tiết)?|hôm nay chúng ta|ở video)/i
const GENERIC_CAPTION = /^video này sẽ giúp bạn|^clip này sẽ giúp bạn|^xem ngay để biết cách/i
const CLICKBAIT_CAPTION = /(sốc kích|gây sốc kích|không thể tin|bí mật không ai|100\s*%\s*chắc)/i
const HOLLOW_CTA = /(follow ngay|tag \d|like và share|đăng ký kênh)/i

const CAPTION_LOCATION =
  /(ra hồ|ven hồ|bờ hồ|ở hồ|xuống hồ|hồ câu|câu ở hồ|đi câu hồ|sông lớn|ven sông|bờ biển|ra biển|câu biển)/i
const SCRIPT_LOCATION = /(hồ|sông|biển|ven hồ|bờ hồ|lake|river|sea|đại dương|nước mặn|nước ngọt)/i

const GENERIC_HASHTAG_KEYS = new Set([
  'cauca',
  'docau',
  'fishingvietnam',
  'fishinglab',
  'fishandtree',
  'fishinggear',
  'fishing',
])

export type TikTokCaptionScriptContext = {
  title: string
  hook: string
  narrations: string[]
  episodeNumber?: number
}

function resolveEpisodeForCaption(script?: TikTokCaptionScriptContext): number | undefined {
  if (!script) return undefined
  if (script.episodeNumber != null) return script.episodeNumber
  return parseEpisodeNumberFromTitle(script.title)
}

export function normalizeHashtagKey(tag: string): string {
  const t = tag.trim().replace(/^#+/, '').toLowerCase()
  return t.replace(/\s+/g, '')
}

export function normalizeHashtagDisplay(tag: string): string {
  const key = normalizeHashtagKey(tag)
  if (!key) return ''
  return `#${key}`
}

function normText(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

function emojiCount(text: string): number {
  const m = text.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu)
  return m?.length ?? 0
}

function hasEngagementQuestion(caption: string): boolean {
  const tail = caption.trim().slice(-140)
  return /\?/.test(tail)
}

/** Mở đầu caption: câu hỏi, so sánh, tình huống/kỹ thuật — không bắt buộc dấu hỏi. */
export function hasOpeningHook(caption: string): boolean {
  const first = caption.trim().split(/\n/)[0]?.trim() ?? ''
  if (first.length < 8) return false
  if (BORING_OPENERS.test(first)) return false
  if (/\?/.test(first)) return true
  if (/(hay|hay là|đừng|sai lầm|nhiều người|tại sao|liệu|so với|nào phù hợp|🎣)/i.test(first)) return true
  if (
    /(khi câu|mỗi khi|kỹ thuật|câu ngâm|ngâm biển|câu biển|câu sâu|độ sâu|ở biển|—)/i.test(first)
  ) {
    return true
  }
  return false
}

function topicHashtagHints(script: TikTokCaptionScriptContext): Set<string> {
  const blob = `${script.title} ${script.hook} ${script.narrations.join(' ')}`.toLowerCase()
  const hints = new Set<string>()
  const add = (k: string) => hints.add(k)
  if (/pe|dây pe|braid|bện|8 sợi|4 sợi/.test(blob)) add('daype')
  if (/máy câu|reel|máy trolling/.test(blob)) add('maycau')
  if (/phao|float/.test(blob)) add('phao')
  if (/mồi|lure|giả/.test(blob)) add('moicau')
  if (/cần|rod/.test(blob)) add('cancau')
  if (/nuôi|cá cảnh|ao cá/.test(blob)) add('nuoica')
  if (/cá rô|đường bên|sinh học/.test(blob)) add('loaica')
  return hints
}

export function captionInventedLocationError(
  caption: string,
  script: TikTokCaptionScriptContext,
): string | null {
  if (!CAPTION_LOCATION.test(caption)) return null
  const blob = [script.title, script.hook, ...script.narrations].join(' ')
  if (!SCRIPT_LOCATION.test(blob)) {
    return 'Caption thêm bối cảnh hồ/sông/biển không có trong kịch bản — bám chủ đề kỹ thuật/đồ câu.'
  }
  return null
}

export function validateTikTokHashtagsV2(
  hashtags: string[],
  script?: TikTokCaptionScriptContext,
): string | null {
  if (hashtags.length < TIKTOK_HASHTAG_MIN || hashtags.length > TIKTOK_HASHTAG_MAX) {
    return `Cần ${TIKTOK_HASHTAG_MIN}–${TIKTOK_HASHTAG_MAX} hashtag (hiện ${hashtags.length}), ưu tiên 4 tag.`
  }
  const seen = new Set<string>()
  for (const raw of hashtags) {
    if (/\s/.test(raw.trim())) return `Hashtag "${raw}" chứa khoảng trắng.`
    const display = normalizeHashtagDisplay(raw)
    if (!display || !HASHTAG_TOKEN.test(display)) return `Hashtag "${raw}" sai định dạng.`
    const key = normalizeHashtagKey(display)
    if (seen.has(key)) return `Hashtag trùng: #${key}`
    if (BANNED_HASHTAGS.has(key)) return `Hashtag #${key} spam/generic — không dùng.`
    seen.add(key)
  }
  const keys = [...seen]
  const brandKey = resolveContentBrand(resolveEpisodeForCaption(script)).brandHashtagKey
  if (!keys.includes(brandKey)) {
    const brandTag = resolveContentBrand(resolveEpisodeForCaption(script)).brandHashtag
    return `Hashtag phải có ${brandTag} (hoặc #${brandKey}).`
  }
  if (script) {
    const hints = topicHashtagHints(script)
    const hasTopic = keys.some((k) => hints.has(k) || !GENERIC_HASHTAG_KEYS.has(k))
    if (!hasTopic && keys.length <= 3) {
      return 'Hashtag quá chung — thêm ít nhất một tag theo chủ đề video (vd. #daype, #maycau).'
    }
  }
  return null
}

export function validateTikTokCaptionV2(
  caption: string,
  script: TikTokCaptionScriptContext,
): string | null {
  const cap = caption.trim()
  if (!cap) return 'Caption rỗng.'
  if (cap.length < TIKTOK_CAPTION_V2_MIN_CHARS) {
    return `Caption quá ngắn (${cap.length} ký tự) — ưu tiên ${TIKTOK_CAPTION_V2_MIN_CHARS}–${TIKTOK_CAPTION_V2_MAX_CHARS} ký tự (không tính hashtag).`
  }
  if (cap.length > TIKTOK_CAPTION_V2_MAX_CHARS) {
    return `Caption quá dài (${cap.length}) — tối đa ${TIKTOK_CAPTION_V2_MAX_CHARS} ký tự.`
  }
  for (const pattern of [BORING_OPENERS, GENERIC_CAPTION]) {
    if (pattern.test(cap)) return 'Caption mở đầu quá chung — dùng câu hỏi/so sánh thực tế.'
  }
  if (CLICKBAIT_CAPTION.test(cap)) return 'Caption giật tít quá mức — tránh từ sốc/100% chắc.'
  if (HOLLOW_CTA.test(cap)) return 'Kêu gọi tương tác sáo rỗng — hỏi kinh nghiệm câu cụ thể.'
  if (emojiCount(cap) > 3) return 'Quá nhiều emoji trong caption.'
  if (!hasOpeningHook(cap)) return 'Thiếu hook mở đầu — ưu tiên câu hỏi hoặc so sánh gắn chủ đề.'
  if (!hasEngagementQuestion(cap)) return 'Thiếu câu hỏi tương tác ở cuối caption.'

  const title = script.title.trim()
  const hook = script.hook.trim()
  if (title && normText(cap) === normText(title)) return 'Caption không được sao chép title.'
  if (hook && normText(cap) === normText(hook)) return 'Caption không được sao chép hook.'

  const pe =
    validatePeLineDraftText(cap, 'Caption') ??
    peLineAbsolutePerformanceError(cap, 'Caption') ??
    peFourAbrasionSuperiorityError(cap, 'Caption') ??
    peEightCastSuperiorityError(cap, 'Caption')
  if (pe) return pe

  const loc = captionInventedLocationError(cap, script)
  if (loc) return loc

  const scriptBlob = [script.title, script.hook, ...script.narrations].join(' ').toLowerCase()
  const capLow = cap.toLowerCase()
  if (/(luôn|chắc chắn|nhất định)/i.test(capLow) && !/(thường|có thể|tùy|phụ thuộc)/i.test(capLow)) {
    if (/(bền|mài|ném xa|tốt hơn)/i.test(capLow) && !/(thường|có thể)/i.test(scriptBlob)) {
      return 'Caption khẳng định tuyệt đối — giữ cùng độ điều kiện như kịch bản.'
    }
  }

  return null
}

export function validateTikTokCaptionAndHashtagsV2(
  caption: string,
  hashtags: string[],
  script: TikTokCaptionScriptContext,
): string | null {
  return validateTikTokCaptionV2(caption, script) ?? validateTikTokHashtagsV2(hashtags, script)
}
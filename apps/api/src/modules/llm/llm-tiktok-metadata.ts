import {
  buildSafeTikTokCaptionFallback,
  normalizeHashtagDisplay,
  normalizeHashtagKey,
  TIKTOK_CAPTION_V2_MAX_CHARS,
  TIKTOK_CAPTION_V2_MIN_CHARS,
  validateTikTokCaptionAndHashtagsV2,
} from '@fcs/shared'
import { clickbaitError } from './llm-content-guards'
import type { LlmDraft } from './llm.types'

export const TIKTOK_CAPTION_MAX_CHARS = TIKTOK_CAPTION_V2_MAX_CHARS
export const TIKTOK_CAPTION_MIN_CHARS = TIKTOK_CAPTION_V2_MIN_CHARS

export { normalizeHashtagDisplay, normalizeHashtagKey }

const CAPTION_GENERIC_PATTERNS: RegExp[] = [
  /^video này sẽ giúp bạn/i,
  /^clip này sẽ giúp bạn/i,
  /^xem ngay để biết cách/i,
  /^đừng bỏ lỡ video/i,
]

const CAPTION_OVERASSERT: RegExp[] = [
  /chắc chắn (100\s*%|thành công)/i,
  /đảm bảo (dính|thành công|hiệu quả)/i,
]

const SERIES_PATTERNS = [/\b(phần|tập|part)\s*[2-9]\b/i, /\bseries\b/i]

const HASHTAG_TOKEN = /^#?[\p{L}\p{N}_]{2,39}$/u

function normText(s: string) {
  return s.trim().toLowerCase().replace(/\s+/g, ' ')
}

function isExactCopy(a: string, b: string): boolean {
  const x = normText(a)
  const y = normText(b)
  return x.length > 0 && x === y
}

function emojiCount(text: string): number {
  const m = text.match(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu)
  return m?.length ?? 0
}

export function validateDraftTikTokMetadata(draft: LlmDraft): void {
  const titleBait = clickbaitError(draft.title.trim())
  if (titleBait) throw new Error(`Title đăng TikTok: ${titleBait}`)

  const caption = draft.caption.trim()
  if (caption.length < TIKTOK_CAPTION_MIN_CHARS) {
    throw new Error(`Caption quá ngắn — cần ít nhất ${TIKTOK_CAPTION_MIN_CHARS} ký tự có nghĩa.`)
  }
  if (caption.length > TIKTOK_CAPTION_MAX_CHARS) {
    throw new Error(`Caption ${caption.length} ký tự — tối đa ${TIKTOK_CAPTION_MAX_CHARS} cho TikTok.`)
  }

  for (const pattern of CAPTION_GENERIC_PATTERNS) {
    if (pattern.test(caption)) {
      throw new Error('Caption quá chung — nêu cụ thể giá trị/ chủ đề, tránh “Video này sẽ giúp bạn…”.')
    }
  }
  for (const pattern of CAPTION_OVERASSERT) {
    if (pattern.test(caption)) throw new Error('Caption hứa chắc chắn — dùng ngôn ngữ gợi ý.')
  }
  if (emojiCount(caption) > 2) {
    throw new Error('Caption có quá nhiều emoji — tối đa 2.')
  }

  if (isExactCopy(caption, draft.title)) {
    throw new Error('Caption không được sao chép nguyên văn title kịch bản.')
  }
  if (isExactCopy(caption, draft.hook)) {
    throw new Error('Caption không được sao chép nguyên văn hook.')
  }

  const seen = new Set<string>()
  const normalized: string[] = []
  for (const raw of draft.hashtags) {
    if (/\s/.test(raw.trim())) {
      throw new Error(`Hashtag "${raw}" chứa khoảng trắng — mỗi tag một token.`)
    }
    const display = normalizeHashtagDisplay(raw)
    if (!display) throw new Error('Hashtag rỗng hoặc sai định dạng.')
    if (!HASHTAG_TOKEN.test(display)) {
      throw new Error(`Hashtag "${raw}" sai định dạng — chỉ chữ/số/gạch dưới, không khoảng trắng.`)
    }
    const key = normalizeHashtagKey(display)
    if (seen.has(key)) throw new Error(`Hashtag trùng: #${key}`)
    seen.add(key)
    normalized.push(display)
  }

  draft.hashtags.splice(0, draft.hashtags.length, ...normalized)

  const scriptCtx = {
    title: draft.title,
    hook: draft.hook,
    narrations: draft.scenes.map((s) => s.narration),
  }
  const v2 = validateTikTokCaptionAndHashtagsV2(caption, draft.hashtags, scriptCtx)
  if (!v2) return

  if (/hook mở đầu|hỏi tương tác|mở đầu quá chung/i.test(v2)) {
    const repaired = buildSafeTikTokCaptionFallback(scriptCtx)
    const repairedErr = validateTikTokCaptionAndHashtagsV2(
      repaired.caption,
      repaired.hashtags,
      scriptCtx,
    )
    if (!repairedErr) {
      draft.caption = repaired.caption
      draft.hashtags.splice(0, draft.hashtags.length, ...repaired.hashtags)
      return
    }
  }

  throw new Error(v2)
}

/** Chặn series khi có ngữ cảnh Idea — không đánh giá semantic drift title. */
export function validateDraftSeriesGuard(draft: LlmDraft): void {
  for (const text of [draft.title, draft.hook]) {
    for (const pattern of SERIES_PATTERNS) {
      if (pattern.test(text)) {
        throw new Error('Kịch bản không được là series/phần 2 trong một video đơn.')
      }
    }
  }
}
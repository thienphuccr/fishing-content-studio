import { parseEpisodeNumberFromTitle, resolveContentBrand } from './content-brand'
import {
  normalizeHashtagDisplay,
  type TikTokCaptionScriptContext,
  TIKTOK_CAPTION_V2_MAX_CHARS,
} from './tiktok-caption-quality-guard'

function pickEngagementQuestion(script: TikTokCaptionScriptContext): string {
  const lastNarr = [...script.narrations].reverse().find((n) => n.includes('?') && n.trim().length > 10)
  if (lastNarr) return lastNarr.trim().endsWith('?') ? lastNarr.trim() : `${lastNarr.trim()}?`
  return 'Anh em đang chọn loại nào trong thực tế — chia kinh nghiệm nhé?'
}

function pickInsight(narrations: string[]): string {
  const body = narrations
    .map((n) => n.trim())
    .filter((n) => n.length > 12 && !/^\?/.test(n))
    .slice(1, 3)
  if (body.length === 0) {
    return 'Vài ý trong clip gợi ý góc nhìn thực tế, không phải kết luận chung cho mọi setup.'
  }
  return body.join(' ')
}

function buildHook(script: TikTokCaptionScriptContext): string {
  const hook = script.hook.trim()
  if (hook && !/^trong video/i.test(hook)) {
    if (hook.includes('?')) return hook
    return `${hook} — bạn nghĩ sao?`
  }
  const first = script.narrations[0]?.trim()
  if (first?.includes('?')) return first
  const title = script.title.trim()
  if (title.length > 8) return `🎣 ${title} — điều gì bạn hay bỏ qua?`
  return '🎣 Góc đồ câu thực tế — bạn chọn kiểu nào?'
}

function hashtagFromScript(script: TikTokCaptionScriptContext): string[] {
  const blob = `${script.title} ${script.hook} ${script.narrations.join(' ')}`.toLowerCase()
  const tags: string[] = []
  const add = (t: string) => {
    const d = normalizeHashtagDisplay(t)
    if (d && !tags.includes(d)) tags.push(d)
  }
  const brandTag = resolveContentBrand(
    script.episodeNumber ?? parseEpisodeNumberFromTitle(script.title),
  ).brandHashtag
  add(brandTag)
  if (/pe|dây pe|braid|bện|8 sợi|4 sợi/.test(blob)) add('#daype')
  if (/máy câu|reel/.test(blob)) add('#maycau')
  if (/phao|float/.test(blob)) add('#phao')
  if (/mồi|lure/.test(blob)) add('#moicau')
  if (/cần|rod/.test(blob)) add('#cancau')
  if (tags.length < 4 && /câu|fishing|đồ câu/.test(blob)) add('#docau')
  if (tags.length < 3) add('#cauca')
  return tags.slice(0, 5)
}

/** Bản caption/hashtag an toàn khi Gemini không đạt guard — không ghi đè kịch bản. */
export function buildSafeTikTokCaptionFallback(script: TikTokCaptionScriptContext): {
  caption: string
  hashtags: string[]
} {
  const hook = buildHook(script)
  const insight = pickInsight(script.narrations)
  const ask = pickEngagementQuestion(script)
  let caption = `${hook}\n\n${insight} ${ask}`.replace(/\s+/g, ' ').trim()
  if (caption.length > TIKTOK_CAPTION_V2_MAX_CHARS) {
    caption = `${hook}\n\n${ask}`.replace(/\s+/g, ' ').trim().slice(0, TIKTOK_CAPTION_V2_MAX_CHARS).trim()
  }
  let hashtags = hashtagFromScript(script)
  while (hashtags.length < 4 && hashtags.length < 5) {
    if (!hashtags.some((h) => h.toLowerCase() === '#docau')) addMaybe(hashtags, '#docau')
    else if (!hashtags.some((h) => h.toLowerCase() === '#cauca')) addMaybe(hashtags, '#cauca')
    else break
  }
  return { caption, hashtags }
}

function addMaybe(tags: string[], tag: string) {
  const d = normalizeHashtagDisplay(tag)
  if (d && !tags.includes(d)) tags.push(d)
}
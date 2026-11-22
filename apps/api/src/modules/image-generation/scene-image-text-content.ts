export type SceneTextOverlayCopy = {
  headline: string
  headlineHighlight: string | null
  footer: string | null
  footerHighlight: string | null
}

const MAX_HEADLINE = 110
const MAX_FOOTER = 72

export function buildSceneTextOverlayCopy(input: {
  screenText: string
  narration: string
  visualDescription?: string
}): SceneTextOverlayCopy {
  const screen = input.screenText.trim()
  const narration = input.narration.trim()

  let headline = screen || firstSentence(narration, MAX_HEADLINE)
  headline = headline.replace(/\s+/g, ' ').trim()
  if (!headline) {
    headline = subjectSnippet(input.visualDescription || '') || 'Mẹo câu cá'
  }

  const footerSource = screen ? narration : restAfterFirstSentence(narration)
  let footer = footerSource ? firstSentence(footerSource, MAX_FOOTER) : ''
  if (footer && normalizeForCompare(footer) === normalizeForCompare(headline)) footer = ''
  if (footer.length < 12) footer = ''
  if (footer.length > MAX_FOOTER) footer = truncateAtWord(footer, MAX_FOOTER)

  const headlineHighlight = pickHighlightPhrase(headline)
  const footerHighlight = footer ? pickHighlightPhrase(footer, headlineHighlight) : null

  return {
    headline,
    headlineHighlight,
    footer: footer || null,
    footerHighlight,
  }
}

function normalizeForCompare(value: string) {
  return value.replace(/\s+/g, ' ').trim().toLowerCase()
}

function firstSentence(text: string, maxLen: number) {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const match = trimmed.match(/^[^.!?…]+[.!?…]?/)
  const chunk = (match?.[0] ?? trimmed).trim()
  return truncateAtWord(chunk, maxLen)
}

function restAfterFirstSentence(text: string) {
  const trimmed = text.trim()
  if (!trimmed) return ''
  const idx = trimmed.search(/[.!?…]/)
  if (idx === -1) return ''
  return trimmed.slice(idx + 1).trim()
}

function truncateAtWord(text: string, maxLen: number) {
  if (text.length <= maxLen) return text
  const slice = text.slice(0, maxLen)
  const lastSpace = slice.lastIndexOf(' ')
  if (lastSpace > maxLen * 0.55) return `${slice.slice(0, lastSpace).trim()}…`
  return `${slice.trim()}…`
}

const VI_WORD =
  /[A-Za-zÀ-ỹĂăÂâĐđÊêÔôƠơƯư0-9][A-Za-zÀ-ỹĂăÂâĐđÊêÔôƠơƯư0-9\-']*/gu

function pickHighlightPhrase(text: string, avoid?: string | null) {
  const words = [...text.matchAll(VI_WORD)].map((m) => m[0]!).filter((w) => w.length >= 2)
  if (!words.length) return null

  let best: string | null = null
  for (let i = 0; i < words.length; i += 1) {
    for (let len = 3; len >= 2; len -= 1) {
      const slice = words.slice(i, i + len)
      if (slice.length < len) continue
      const phrase = slice.join(' ')
      if (phrase.length < 5) continue
      if (avoid && normalizeForCompare(phrase) === normalizeForCompare(avoid)) continue
      if (!best || phrase.length > best.length) best = phrase
    }
  }
  if (best && text.includes(best)) return best
  const singles = words.filter((w) => w.length >= 5).sort((a, b) => b.length - a.length)
  for (const word of singles) {
    if (avoid && normalizeForCompare(word) === normalizeForCompare(avoid)) continue
    if (text.includes(word)) return word
  }
  return null
}

function subjectSnippet(visual: string) {
  const m = visual.match(/Subject:\s*([^\n·]+)/i)
  if (!m?.[1]) return ''
  return truncateAtWord(m[1].trim(), 80)
}
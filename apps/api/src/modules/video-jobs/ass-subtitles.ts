import type { TtsWord } from '../tts/tts.types'

export type SubtitleCue = {
  text: string
  startMs: number
  endMs: number
}

const MAX_LINE_CHARS = 22
const MAX_LINES = 2

export const ASS_PLAY_RES_X = 1080
export const ASS_PLAY_RES_Y = 1920
export const ASS_FONT_SIZE = 48
export const ASS_MARGIN_V = 420
/** Đẩy phụ đề lên cao hơn khi ảnh đã có text overlay dưới (TikTok safe zone). */
export const ASS_MARGIN_V_WITH_SCENE_OVERLAY = 700

export function buildCues(words: TtsWord[], audioDurationMs: number): SubtitleCue[] {
  const cap = Math.max(0, audioDurationMs)
  const cleaned = words
    .map((word) => ({
      text: word.text.trim(),
      offsetMs: Math.max(0, word.offsetMs),
      durationMs: Math.max(1, word.durationMs),
    }))
    .filter((word) => word.text.length > 0)
    .map((word) => {
      const start = Math.min(word.offsetMs, cap)
      const end = Math.min(word.offsetMs + word.durationMs, cap)
      return { ...word, offsetMs: start, durationMs: Math.max(0, end - start) }
    })
    .filter((word) => word.durationMs > 0)

  const groups: TtsWord[][] = []
  let current: TtsWord[] = []
  for (const word of cleaned) {
    const trial = [...current, word]
    if (current.length > 0 && lineCount(joinWords(trial)) > MAX_LINES) {
      groups.push(current)
      current = [word]
    } else {
      current = trial
    }
  }
  if (current.length) groups.push(current)

  return groups.map((group, index) => {
    const startMs = group[0].offsetMs
    const rawEnd = group[group.length - 1].offsetMs + group[group.length - 1].durationMs
    const nextStart = groups[index + 1]?.[0]?.offsetMs
    const endMs = Math.min(cap, nextStart != null ? Math.min(rawEnd, nextStart) : rawEnd)
    return {
      text: wrapLines(joinWords(group)),
      startMs,
      endMs: Math.max(startMs + 1, endMs),
    }
  })
}

export function buildAssDocument(cues: SubtitleCue[], options?: { marginV?: number }) {
  const marginV = options?.marginV ?? ASS_MARGIN_V
  const dialogues = cues.map((cue) => {
    const start = formatAssTime(cue.startMs)
    const end = formatAssTime(cue.endMs)
    return `Dialogue: 0,${start},${end},Default,,0,0,0,,${escapeAss(cue.text)}`
  })
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${ASS_PLAY_RES_X}
PlayResY: ${ASS_PLAY_RES_Y}
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,${ASS_FONT_SIZE},&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,3,0,2,72,72,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${dialogues.join('\n')}
`
}

export function formatAssTime(ms: number) {
  const safe = Math.max(0, Math.round(ms))
  const hours = Math.floor(safe / 3_600_000)
  const minutes = Math.floor((safe % 3_600_000) / 60_000)
  const seconds = Math.floor((safe % 60_000) / 1000)
  const centis = Math.floor((safe % 1000) / 10)
  const pad = (value: number, size = 2) => String(value).padStart(size, '0')
  return `${hours}:${pad(minutes)}:${pad(seconds)}.${pad(centis)}`
}

function joinWords(words: TtsWord[]) {
  return words.map((word) => word.text).join(' ')
}

function wrapLines(text: string) {
  const chars = Array.from(text)
  if (chars.length <= MAX_LINE_CHARS) return text
  const breakAt = findBreak(chars, MAX_LINE_CHARS)
  const first = chars.slice(0, breakAt).join('').trim()
  const rest = chars.slice(breakAt).join('').trim()
  const restChars = Array.from(rest)
  const second =
    restChars.length <= MAX_LINE_CHARS
      ? rest
      : restChars.slice(0, findBreak(restChars, MAX_LINE_CHARS)).join('').trim()
  return `${first}\\N${second}`
}

function lineCount(text: string) {
  return wrapLines(text).split('\\N').length
}

function findBreak(chars: string[], maxChars: number) {
  if (chars.length <= maxChars) return chars.length
  const slice = chars.slice(0, maxChars).join('')
  const space = slice.lastIndexOf(' ')
  if (space > 8) return Array.from(slice.slice(0, space)).length
  return maxChars
}

function escapeAss(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\{/g, '\\{').replace(/\}/g, '\\}')
}

import type { IdeaSuggestionDto } from './llm.types'

const VI_STOP = new Set([
  'và',
  'cho',
  'các',
  'cách',
  'có',
  'của',
  'cùng',
  'cần',
  'cá',
  'con',
  'để',
  'được',
  'hay',
  'hoặc',
  'khi',
  'là',
  'làm',
  'mà',
  'một',
  'nào',
  'này',
  'như',
  'nên',
  'người',
  'quá',
  'sao',
  'thì',
  'thử',
  'thường',
  'trong',
  'trên',
  'tại',
  'vì',
  'với',
  'xem',
])

/** Nhóm từ cùng chủ đề — so khớp không dấu. */
const SYNONYM_GROUPS: string[][] = [
  ['nong', 'nang', 'nhiet', 'trua', 'giua trua', 'he'],
  ['can', 'cat', 'an moi', 'mom moi', 'khong an', 'it can'],
  ['dem', 'toi', 'dem khuya'],
  ['chì', 'chi', 'sinker', 'trong luong'],
  ['trôi', 'troi', 'trôi chì', 'troi chi'],
  ['dong', 'nuoc', 'chay', 'xiết', 'xiet'],
  ['cung', 'action', 'do cung'],
  ['oxy', 'oxygen', 'thieu oxy', 'noi mêm', 'noi mem'],
  ['loc', 'may loc', 'lọc'],
  ['moi', 'mồi', 'thit', 'trung'],
]

const CANONICAL: Map<string, string> = new Map()
for (const group of SYNONYM_GROUPS) {
  const lead = group[0]!
  for (const w of group) {
    CANONICAL.set(w, lead)
    CANONICAL.set(w.replace(/\s+/g, ' '), lead)
  }
}

function stripDiacritics(text: string) {
  return text.normalize('NFD').replace(/\p{M}/gu, '')
}

export function normalizeTopicToken(raw: string): string {
  const t = stripDiacritics(raw.toLowerCase().trim())
  return t.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim()
}

function tokenize(text: string): string[] {
  const norm = normalizeTopicToken(text)
  const out: string[] = []
  const words = norm.split(/\s+/).filter(Boolean)
  for (let i = 0; i < words.length; i++) {
    const bigram =
      i + 1 < words.length ? `${words[i]} ${words[i + 1]}` : ''
    if (bigram && CANONICAL.has(bigram)) {
      out.push(CANONICAL.get(bigram)!)
      i += 1
      continue
    }
    const w = words[i]!
    if (w.length < 3 || VI_STOP.has(w)) continue
    out.push(CANONICAL.get(w) ?? w)
  }
  return out
}

export type IdeaTopicFields = {
  title: string
  hook?: string
  contentAngle: string
  appealReason?: string
  targetAudience?: string
}

function problemTokens(row: IdeaTopicFields): string[] {
  const blob = [row.title, row.hook ?? '', row.appealReason ?? ''].filter(Boolean).join(' ')
  return tokenize(blob)
}

function angleTokens(row: IdeaTopicFields): string[] {
  const first = row.contentAngle.trim().split(/\r?\n/)[0] ?? ''
  return tokenize(first)
}

function overlapRatio(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0
  const setA = new Set(a)
  let shared = 0
  for (const t of b) {
    if (setA.has(t)) shared += 1
  }
  return shared / Math.min(setA.size, new Set(b).size)
}

/**
 * Hai ý trùng cốt lõi khi vấn đề (title/hook) gần nhau VÀ góc khai thác cũng gần nhau.
 * Cho phép cùng loài trong title nhưng contentAngle khác rõ.
 */
export function isSameCoreIdeaTopic(a: IdeaTopicFields, b: IdeaTopicFields): boolean {
  const problemA = problemTokens(a)
  const problemB = problemTokens(b)
  const angleA = angleTokens(a)
  const angleB = angleTokens(b)
  const problemSim = overlapRatio(problemA, problemB)
  const angleSim = overlapRatio(angleA, angleB)

  if (problemSim >= 0.62) return true
  if (problemSim >= 0.42 && angleSim >= 0.5) return true
  if (angleSim >= 0.72 && problemSim >= 0.28) return true
  return false
}

export function semanticDuplicateReason(
  candidate: IdeaSuggestionDto,
  others: IdeaTopicFields[],
): string | null {
  for (const other of others) {
    if (isSameCoreIdeaTopic(candidate, other)) {
      return 'Trùng vấn đề cốt lõi hoặc góc giải quyết với ý đã có.'
    }
  }
  return null
}
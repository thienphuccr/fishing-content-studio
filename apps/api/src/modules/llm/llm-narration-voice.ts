import { narrationsOverlapTooMuch } from './llm-draft-scene-quality'

const VOICE_STOP = new Set([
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
  'bước',
  'tiếp',
  'theo',
  'mình',
  'tôi',
  'các',
  'bạn',
])

/** Mẫu lời thoại rỗng / kiểu thuyết minh AI — chỉ pattern rõ. */
export const HOLLOW_NARRATION_PATTERNS: RegExp[] = [
  /^trong (clip|video) này/i,
  /^chào (các bạn|mọi người|anh em)/i,
  /^hãy cùng (tìm hiểu|khám phá)/i,
  /^bây giờ (chúng ta|mình) (sẽ )?(cùng )?(tìm hiểu|xem)/i,
  /^như (các bạn|mọi người) (đã biết|biết)/i,
  /^điều quan trọng (các bạn )?cần nhớ là/i,
  /^không thể phủ nhận (rằng )?/i,
  /^hôm nay (mình|tôi) (sẽ |xin )?(chia sẻ|nói về|giới thiệu)/i,
  /^trước hết,? (các bạn|mình) (cần |hãy )?/i,
]

const WEAK_FINAL_ONLY_PATTERNS: RegExp[] = [
  /^(tóm lại|vậy nên|như vậy|kết luận)[,.!\s]/i,
  /^hy vọng (video|clip|các bạn)/i,
  /^đó là (những )?(điều|ý) (cơ bản|chính)/i,
  /^chúc (các bạn|anh em) (câu|đi câu) (vui|thành công)/i,
]

export function hollowNarrationError(narration: string, sceneIndex: number): string | null {
  const t = narration.trim()
  for (const pattern of HOLLOW_NARRATION_PATTERNS) {
    if (pattern.test(t)) {
      return `Cảnh ${sceneIndex + 1}: tránh mở đầu sáo rỗng — vào thẳng tình huống hoặc thông tin cụ thể.`
    }
  }
  return null
}

export function openingContentWord(narration: string): string | null {
  const cleaned = narration
    .replace(/^bước\s*\d+\s*:\s*/iu, '')
    .replace(/^〔c\d+〕\s*/u, '')
    .trim()
  const words = cleaned.toLowerCase().split(/\s+/)
  for (const w of words) {
    const bare = w.replace(/[^\p{L}\p{N}]/gu, '')
    if (bare.length >= 4 && !VOICE_STOP.has(bare)) return bare
  }
  return null
}

/** Báo khi ≥4 cảnh cùng mở đầu một từ nội dung — dấu hiệu cấu trúc lặp. */
export function repeatedOpenerAcrossScenesError(scenes: { narration: string }[]): string | null {
  if (scenes.length < 5) return null
  const counts = new Map<string, number>()
  for (const s of scenes) {
    const w = openingContentWord(s.narration)
    if (!w) continue
    counts.set(w, (counts.get(w) ?? 0) + 1)
  }
  const threshold = scenes.length >= 10 ? 5 : 4
  for (const [word, n] of counts) {
    if (n >= threshold) {
      return `Quá nhiều cảnh mở đầu giống nhau (“${word}…”) — đa dạng cách mở câu giữa các cảnh.`
    }
  }
  return null
}

export function weakFinalSceneError(scenes: { narration: string }[]): string | null {
  if (scenes.length < 2) return null
  const lastN = scenes[scenes.length - 1]!.narration.trim()
  const prevN = scenes[scenes.length - 2]!.narration
  for (const pattern of WEAK_FINAL_ONLY_PATTERNS) {
    if (pattern.test(lastN)) {
      return 'Cảnh cuối tránh chỉ tóm lại hoặc chúc mừng chung — thêm ý mới (theo dõi, an toàn, bước thử).'
    }
  }
  if (narrationsOverlapTooMuch(prevN, lastN)) {
    return 'Cảnh cuối trùng ý cảnh trước — kết bằng thông tin mới, không lặp.'
  }
  return null
}

export function validateDraftNarrationVoice(draft: { scenes: { narration: string }[] }): void {
  const openerErr = repeatedOpenerAcrossScenesError(draft.scenes)
  if (openerErr) throw new Error(openerErr)
  const weakErr = weakFinalSceneError(draft.scenes)
  if (weakErr) throw new Error(weakErr)
}
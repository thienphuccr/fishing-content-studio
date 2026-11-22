/** Kiểm tra chất lượng nội dung AI — không gọi API bổ sung. */

export const LISTICLE_FRAMING_PATTERNS: RegExp[] = [
  /\b\d+\s+(mẹo|sai lầm|bước|lý do|điều|bí quyết)\b/i,
  /\b(ba|bốn|năm|sáu|bảy|tám|chín|mười)\s+(mẹo|sai lầm|bước|lý do|điều|lỗi)\b/i,
  /#\d+\s*(mẹo|sai lầm)/i,
  /\btop\s*\d+/i,
]

export const CLICKBAIT_PATTERNS: RegExp[] = [
  /không ai (biết|ngờ)/i,
  /\bsốc\b/i,
  /bí mật (100\s*%|tuyệt đối)/i,
  /(cá )?dính (100\s*%|chắc chắn)/i,
  /xem ngay kẻo lỡ/i,
  /đừng bỏ lỡ clip/i,
]

export const FABRICATION_CLAIM_PATTERNS: RegExp[] = [
  /tôi (đã )?câu được \d+/i,
  /bản thân (tôi|mình) đã (câu|nuôi).{0,30}(kỷ lục|ton|tấn)/i,
  /vừa (câu|bắt) được con.{0,20}(kg|ký)/i,
  /hôm qua (tôi|mình).{0,40}(câu|bắt).{0,20}\d+\s*kg/i,
]

export const NARRATION_TECH_LEAK_PATTERNS: RegExp[] = [
  /\bsubject\s*:/i,
  /\baction\s*:/i,
  /\blocation\s*:/i,
  /\btime\s*\/\s*lighting\s*:/i,
  /\bcamera\s*:/i,
  /\bscene\s*visual\b/i,
  /\bimage\s*prompt\b/i,
  /\bVISUAL_BIBLE\b/i,
  /\bsharedVisualContext\b/i,
  /\bavoid\s*:\s*/i,
]

export const MACHINE_CLOSING_PATTERNS: RegExp[] = [
  /cảm ơn (các bạn|mọi người) đã xem/i,
  /hẹn gặp lại (các bạn|ở video)/i,
  /đừng quên (like|tim|subscribe)/i,
]

const DRAFT_GENERIC_TITLE_PATTERNS: RegExp[] = [
  /^câu cá$/i,
  /^mẹo câu cá$/i,
  /^tips câu cá$/i,
  /^video câu cá$/i,
]

export function listicleFramingError(text: string): string | null {
  for (const pattern of LISTICLE_FRAMING_PATTERNS) {
    if (pattern.test(text)) {
      return 'Tránh format danh sách "N mẹo/sai lầm" — nêu một vấn đề cụ thể.'
    }
  }
  return null
}

export function clickbaitError(text: string): string | null {
  for (const pattern of CLICKBAIT_PATTERNS) {
    if (pattern.test(text)) return 'Tránh giật tít/hứa hẹn quá mức — tiêu đề phải chính xác.'
  }
  return null
}

export function fabricationClaimError(text: string): string | null {
  for (const pattern of FABRICATION_CLAIM_PATTERNS) {
    if (pattern.test(text)) {
      return 'Tránh bịa thành tích/sự kiện cụ thể — dùng kinh nghiệm gợi ý chung.'
    }
  }
  return null
}

export function narrationTechnicalLeakError(narration: string, sceneIndex: number): string | null {
  const t = narration.trim()
  for (const pattern of NARRATION_TECH_LEAK_PATTERNS) {
    if (pattern.test(t)) {
      return `Cảnh ${sceneIndex + 1}: lời thoại chứa chỉ dẫn kỹ thuật ảnh — chỉ đưa vào sceneVisual/imagePromptEn.`
    }
  }
  return null
}

export function validateDraftTitleQuality(title: string, hook: string): void {
  const t = title.trim()
  if (t.length < 8) throw new Error('Title quá ngắn — cần tiêu đề video cụ thể, hấp dẫn.')
  for (const pattern of DRAFT_GENERIC_TITLE_PATTERNS) {
    if (pattern.test(t)) throw new Error('Title quá chung — nêu vấn đề/bối cảnh rõ trong tiêu đề video.')
  }
  const listicle = listicleFramingError(t)
  if (listicle) throw new Error(`Title: ${listicle}`)
  const bait = clickbaitError(t)
  if (bait) throw new Error(`Title: ${bait}`)
  const fab = fabricationClaimError(t)
  if (fab) throw new Error(`Title: ${fab}`)
  if (t.toLowerCase() === hook.trim().toLowerCase() && t.length > 0) {
    throw new Error('Title không được trùng nguyên văn hook — title là tiêu đề đăng TikTok, hook là metadata mở đầu.')
  }
}

export function validateDraftNarrationContent(draft: {
  title: string
  hook: string
  cta: string
  scenes: { narration: string }[]
}): void {
  validateDraftTitleQuality(draft.title, draft.hook)

  for (let i = 0; i < draft.scenes.length; i++) {
    const n = draft.scenes[i]!.narration
    const leak = narrationTechnicalLeakError(n, i)
    if (leak) throw new Error(leak)
    const fab = fabricationClaimError(n)
    if (fab) throw new Error(`Cảnh ${i + 1}: ${fab}`)
    if (i === draft.scenes.length - 1) {
      for (const pattern of MACHINE_CLOSING_PATTERNS) {
        if (pattern.test(n)) {
          throw new Error('Cảnh kết tránh kết máy móc kiểu YouTube — kết tự nhiên, gắn chủ đề.')
        }
      }
    }
  }

  for (const pattern of MACHINE_CLOSING_PATTERNS) {
    if (pattern.test(draft.cta)) {
      throw new Error('CTA tránh kết văn mẫu follow/like — hành động gợi ý gắn chủ đề hoặc bình luận tự nhiên.')
    }
  }
}

/** Caption không được là ghép gần như toàn bộ lời thoại. */
export function validateCaptionNotNarrationDump(caption: string, scenes: { narration: string }[]): void {
  const cap = caption.trim().toLowerCase().replace(/\s+/g, ' ')
  if (cap.length < 20) return
  const full = scenes
    .map((s) => s.narration.trim())
    .join(' ')
    .toLowerCase()
    .replace(/\s+/g, ' ')
  if (full.length < 30) return
  if (cap.length >= 40 && full.includes(cap)) {
    throw new Error('Caption không được sao chép gần như toàn bộ lời thoại — tóm tắt giá trị riêng.')
  }
  const head = full.slice(0, cap.length)
  if (cap.length >= 50 && cap === head) {
    throw new Error('Caption không được là đoạn mở đầu lời thoại — viết câu bổ sung cho người đăng.')
  }
}
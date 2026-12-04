/**
 * Script Quality Guard — so sánh dây PE (4 vs 8 sợi), không chặn mọi câu "hơn".
 */

const HEDGE = /có thể|thường|một phần|tùy|phụ thuộc|trong nhiều trường hợp|khi cùng cỡ|cùng lb|điều kiện|chất lượng|lớp phủ|đôi khi/i

const ABSOLUTE = /(luôn luôn|luôn|chắc chắn|nhất định|100%|tuyệt đối|hơn hẳn)/i

const PE_CONTEXT = /PE|(\d)\s*sợi|braid|bện|dây câu/i

function hasHedge(text: string): boolean {
  return HEDGE.test(text)
}

/** Khẳng định tuyệt đối hiệu năng PE khi thiếu điều kiện so sánh. */
export function peLineAbsolutePerformanceError(text: string, context: string): string | null {
  const t = text.trim()
  if (t.length < 8 || !PE_CONTEXT.test(t)) return null
  if (!ABSOLUTE.test(t)) return null
  if (/(bền|mài mòn|mạnh|ném xa|xa hơn|tròn|mịn|thô)/i.test(t) && !hasHedge(t)) {
    return `${context}: so sánh PE — tránh khẳng định tuyệt đối (luôn/chắc chắn); nêu điều kiện (cỡ dây, chất lượng, lớp phủ, địa hình).`
  }
  if (/(tốt hơn|hơn)\s*(PE|dây|8|4)/i.test(t) && !hasHedge(t) && /(bền|mài|ném|mịn|thô)/i.test(t)) {
    return `${context}: so sánh PE — dùng "thường/có thể/phụ thuộc" thay vì kết luận cứng khi chưa nêu điều kiện.`
  }
  return null
}

/** PE 4 luôn chịu mài mòn tốt hơn PE 8. */
export function peFourAbrasionSuperiorityError(text: string, context: string): string | null {
  if (!/(4\s*sợi|PE\s*4|four[- ]strand|bản\s*4)/i.test(text)) return null
  if (!/(mài mòn|ma sát|abrasion|chịu mài)/i.test(text)) return null
  if (!/(tốt hơn|bền hơn|chịu.{0,12}hơn)/i.test(text) || hasHedge(text)) return null
  return `${context}: không khẳng định PE 4 sợi chịu mài mòn tốt hơn một cách tuyệt đối — phụ thuộc chất lượng, lớp phủ và điều kiện (so với 8 sợi cùng cỡ).`
}

/** PE 8 luôn bền hơn / ném xa hơn. */
export function peEightCastSuperiorityError(text: string, context: string): string | null {
  if (!/(8\s*sợi|PE\s*8|eight[- ]strand)/i.test(text)) return null
  if (!/(ném xa|cast|bền hơn|tròn|mượt|êm)/i.test(text)) return null
  if (
    /(tốt hơn|xa hơn|bền hơn|luôn|ném xa hơn|dễ ném|mượt.{0,30}hơn)/i.test(text) &&
    !hasHedge(text)
  ) {
    return `${context}: không khẳng định PE 8 sợi luôn ném xa/mượt hơn — dùng "thường/có thể" và nhắc cỡ dây, setup.`
  }
  return null
}

/** Nhầm số bó bện với đường kính / tiết diện lớn hơn. */
export function peStrandCountDiameterConfusionError(text: string, context: string): string | null {
  if (!PE_CONTEXT.test(text)) return null
  if (/(tiết diện|đường kính|diameter|cross[- ]section).{0,40}(lớn hơn|to hơn|dày hơn)/i.test(text)) {
    if (/(4\s*sợi|four[- ]strand)/i.test(text) && !/(cùng cỡ|cùng lb|same diameter)/i.test(text)) {
      return `${context}: không mô tả PE 4 sợi có tiết diện/đường kính lớn hơn PE 8 khi chưa nói cùng cỡ dây (lb/mm).`
    }
  }
  if (/số bó sợi.{0,25}(đường kính|tiết diện|lớn hơn)/i.test(text)) {
    return `${context}: số bó sợi bện khác với đường kính dây — tránh gộp hai khái niệm.`
  }
  return null
}

/** imagePromptEn mâu thuẫn narration đã sửa (đường kính, abrasion). */
export function peLineEnglishVisualMismatchError(
  narration: string,
  imagePromptEn: string,
  sceneIndex: number,
): string | null {
  const blob = imagePromptEn.toLowerCase()
  const narr = narration.toLowerCase()
  if (/(larger diameter|thicker profile|bigger cross[- ]section)/i.test(blob)) {
    if (/4[- ]strand|4 strand/.test(blob)) {
      const narrClaims4Thicker =
        /(đường kính|tiết diện|dày hơn|to hơn|lớn hơn).{0,35}(4|four)/i.test(narration) ||
        /(4\s*sợi|four[- ]strand).{0,35}(đường kính|tiết diện|dày hơn|lớn hơn)/i.test(narration)
      if (!narrClaims4Thicker) {
        return `Cảnh ${sceneIndex + 1}: imagePromptEn gợi ý PE 4 đường kính lớn hơn — chỉ minh họa khi narration nêu cùng cỡ và so bề mặt, không khẳng định tiết diện.`
      }
    }
  }
  if (/(always more abrasion|superior abrasion|4 strand.{0,30}better abrasion)/i.test(blob) && !hasHedge(narr)) {
    return `Cảnh ${sceneIndex + 1}: imagePromptEn khẳng định mài mòn tuyệt đối — khớp narration có điều kiện.`
  }
  return null
}

export function validatePeLineDraftText(text: string, context: string): string | null {
  return (
    peLineAbsolutePerformanceError(text, context) ??
    peFourAbrasionSuperiorityError(text, context) ??
    peEightCastSuperiorityError(text, context) ??
    peStrandCountDiameterConfusionError(text, context)
  )
}
import type { LlmDraft } from './llm.types'

/** Ngôn ngữ thận trọng — bỏ qua rule nếu có hedge gần ý kết luận. */
const HEDGE_PHRASE = /có thể|nhiều khi|một khả năng|đôi khi|chưa chắc|thường (là )?cần|dễ có thể|không phải lúc nào/i

type PlausibilityRule = {
  pattern: RegExp
  message: string
  unless?: RegExp
}

/**
 * Chỉ rule độ tin cậy cao — không thay thế fact-check khoa học.
 * Ưu tiên bắt mệnh đề nhân quả/ mẹo sai phổ biến trong niche câu cá VN.
 */
const PLAUSIBILITY_RULES: PlausibilityRule[] = [
  {
    pattern: /mồi nặng.{0,90}(gây|khiến|là nguyên nhân|nguyên nhân chính|chính là).{0,60}(xoắn|quấn)/i,
    unless: HEDGE_PHRASE,
    message:
      'Không kết luận mồi nặng bay tự gây xoắn dây — nêu dấu hiệu, điều kiện (swivel, thu dây, setup) nếu bàn xoắn.',
  },
  {
    pattern: /(mồi|lure).{0,50}(bay|ném).{0,70}(nguyên nhân|gây ra|khiến).{0,50}(xoắn|line twist)/i,
    unless: HEDGE_PHRASE,
    message:
      'Hai hiện tượng cùng lúc không đủ suy ra nhân quả — tách dấu hiệu và khả năng cần kiểm tra.',
  },
  {
    pattern: /rotor.{0,80}(gây|khiến|là nguyên nhân|nguyên nhân|chính là).{0,60}(xoắn|quấn|rối)/i,
    unless: HEDGE_PHRASE,
    message:
      'Rotor quay khi thu là cơ chế bình thường — không đủ kết luận rotor “gây xoắn”; nêu swivel, chiều vặn, leader.',
  },
  {
    pattern: /(máy đứng|spinning).{0,60}rotor.{0,60}(gây|khiến|là).{0,50}(xoắn|quấn)/i,
    unless: HEDGE_PHRASE,
    message:
      'Máy đứng có rotor không đồng nghĩa dây chắc bị xoắn — giải thích điều kiện cụ thể nếu liên quan.',
  },
  {
    pattern: /khóa linh hoạt/i,
    unless: /\b(swivel|snap|khóa xoay|khóa móc|chống xoắn)\b/i,
    message:
      'Tránh “khóa linh hoạt” mơ hồ — dùng swivel (khóa xoay), snap (khóa móc) hoặc snap swivel.',
  },
  {
    pattern: /snap.{0,30}(và|hay|,).{0,20}swivel.{0,40}(giống|như nhau|tương đương|cùng)/i,
    message: 'Snap (khóa móc) khác swivel (khóa xoay) — không gộp hoặc đổi nghĩa.',
  },
  {
    pattern:
      /(thả|buông).{0,40}(vài |một vài )?mét.{0,50}(dây|line).{0,50}(cỏ|đất|sân|cây).{0,80}(xả|hết|tự).{0,40}(xoắn|quấn)/i,
    unless: /không (đảm bảo|chắc|phải)|chưa chắc xả hết|đôi khi chỉ giúp/i,
    message:
      'Thả dây chùng trên cỏ không đảm bảo xả hết xoắn — nói giới hạn hoặc cách xử lý có căn cứ (xoay chiều, tháo leader…).',
  },
  {
    pattern: /xả hết xoắn.{0,50}(cỏ|đất|chùng)/i,
    unless: HEDGE_PHRASE,
    message: 'Không hứa “xả hết xoắn” bằng thả dây chùng — mô tả đúng khả năng của mẹo.',
  },
  {
    pattern: /(tiếng lạo|lạo xạo|kêu lạo).{0,60}(là do|nguyên nhân là|chắc chắn|đó chính là).{0,50}(khô mỡ|thiếu mỡ)/i,
    unless: HEDGE_PHRASE,
    message:
      'Tiếng máy câu có thể do nhiều nguồn — kiểm tra cụ thể, không khẳng định chắc chỉ do khô mỡ.',
  },
  {
    pattern: /(cá nổi|nổi đầu).{0,60}(là|do|chắc chắn|chính là).{0,50}(bệnh|đốm|nấm|kí sinh|phình)/i,
    unless: HEDGE_PHRASE,
    message:
      'Nổi đầu là dấu hiệu quan sát — không chẩn đoán bệnh cụ thể khi chưa đủ căn cứ.',
  },
  {
    pattern: /(chẩn đoán|xác định) (rằng |là )?(cá )?bị/i,
    unless: HEDGE_PHRASE,
    message: 'Tránh chẩn đoán chắc chắn — mô tả dấu hiệu và bước quan sát tiếp theo.',
  },
]

export function technicalPlausibilityError(text: string, contextLabel: string): string | null {
  const t = text.trim()
  if (t.length < 8) return null
  for (const rule of PLAUSIBILITY_RULES) {
    if (!rule.pattern.test(t)) continue
    if (rule.unless?.test(t)) continue
    return `${contextLabel}: ${rule.message}`
  }
  return null
}

export function validateDraftTechnicalPlausibility(draft: LlmDraft): void {
  const metaErr = technicalPlausibilityError(`${draft.hook} ${draft.title}`, 'Hook/title')
  if (metaErr) throw new Error(metaErr)

  for (let i = 0; i < draft.scenes.length; i++) {
    const scene = draft.scenes[i]!
    const blob = [scene.narration, scene.screenText].filter(Boolean).join(' ')
    const err = technicalPlausibilityError(blob, `Cảnh ${i + 1}`)
    if (err) throw new Error(err)
  }
}

/** Ý tưởng (suggest ideas) — cùng rule, ngữ cảnh ngắn. */
export function ideaTechnicalPlausibilityError(fields: {
  title: string
  hook: string
  contentAngle: string
}): string | null {
  const blob = [fields.title, fields.hook, fields.contentAngle].join(' ')
  return technicalPlausibilityError(blob, 'Ý tưởng')
}
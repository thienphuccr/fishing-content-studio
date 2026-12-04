import {
  CONTENT_GOALS,
  CONTENT_PILLAR_LABELS,
  CONTENT_PILLARS,
  CONTENT_PILLAR_PROMPT_GUIDE,
  PILLAR_DEFAULT_IDEA_CATEGORY,
  coerceContentPillar,
  defaultIdeaCategoryForPillar,
  isContentGoal,
  type ContentGoal,
  type ContentPillar,
} from '@fcs/shared'
import { IdeaCategory } from '@prisma/client'
import { z } from 'zod'

export type QuickIdeaClassify = {
  pillar: ContentPillar
  category: IdeaCategory
  contentGoal?: ContentGoal
  targetAudience: string
  contentAngle: string
  description: string
}

export type QuickIdeaClassifyReason =
  | 'ok'
  | 'empty_title'
  | 'invalid_json'
  | 'schema'
  | 'missing_pillar'
  | 'llm_upstream'

export type ClassifyQuickIdeaAttempt = {
  classified: QuickIdeaClassify | null
  reason: QuickIdeaClassifyReason
  /** Mã chẩn đoán ngắn — an toàn đưa lên client/log, không chứa raw LLM. */
  detail?: string
}

const classifySchema = z.object({
  pillar: z.string().trim(),
  suggestedCategory: z.string().trim(),
  contentGoal: z.string().trim().optional(),
  targetAudience: z.string().trim().max(200).optional(),
  contentAngle: z.string().trim().max(500).optional(),
  description: z.string().trim().max(2000).optional(),
})

export function buildClassifyQuickIdeaPrompt(title: string) {
  const pillarGuide = CONTENT_PILLARS.map(
    (p) => `${p} (${CONTENT_PILLAR_LABELS[p]}): ${CONTENT_PILLAR_PROMPT_GUIDE[p]}`,
  ).join('\n')
  const categoryHint = CONTENT_PILLARS.map(
    (p) => `${p} → suggestedCategory ${PILLAR_DEFAULT_IDEA_CATEGORY[p]}`,
  ).join('\n')
  return `Người dùng đã nhập tiêu đề ý tưởng Fishing Lab. Phân loại và đề xuất metadata — không đổi tiêu đề, không tạo kịch bản.

Tiêu đề: ${title.trim()}

Nhóm nội dung (pillar):
${pillarGuide}

Gợi ý suggestedCategory:
${categoryHint}

contentGoal (tuỳ chọn): một trong ${CONTENT_GOALS.join('|')}.

Quy tắc:
- Chọn pillar sát tiêu đề (biển/sông/hồ ≠ mặc định chỉ ao hồ ngọt; đồ câu → FISHING_GEAR; loài/tập tính → FISH_DISCOVERY).
- description: 1–3 câu mô tả ngắn/hook — không bịa số liệu; BẮT BUỘC không để trống.
- contentAngle: góc video cụ thể; BẮT BUỘC không để trống.
- targetAudience: đối tượng ngắn gọn; BẮT BUỘC không để trống.
- Câu câu ngâm / biển sâu → pillar FISHING, suggestedCategory FISHING_TIPS trừ khi là đồ câu.

Trả JSON object (không markdown):
{
  "pillar": "FISHING",
  "suggestedCategory": "FISHING_TIPS",
  "contentGoal": "knowledge",
  "targetAudience": "Người câu biển có kinh nghiệm vừa",
  "contentAngle": "Giải thích độ sâu, nhịp và lưu ý an toàn khi câu ngâm biển",
  "description": "Video ngắn về kỹ thuật câu ngâm biển ở độ sâu 100–150 m: điều kiện, quan sát và sai lầm thường gặp — không hứa chắc chắn 100%."
}`
}

function resolveCategory(pillar: ContentPillar, suggested: string): IdeaCategory {
  const fallback = defaultIdeaCategoryForPillar(pillar) as IdeaCategory
  const cat = suggested as IdeaCategory
  if (Object.values(IdeaCategory).includes(cat)) return cat
  return fallback
}

/** Chỉ dùng khi Gemini đã trả pillar hợp lệ — điền tối thiểu phần text còn thiếu (partial JSON). */
function fillQuickTextFields(
  title: string,
  pillar: ContentPillar,
  fields: { targetAudience?: string; contentAngle?: string; description?: string },
): Pick<QuickIdeaClassify, 'targetAudience' | 'contentAngle' | 'description'> {
  const trimmedTitle = title.trim()
  const pillarLabel = CONTENT_PILLAR_LABELS[pillar]
  const audience =
    fields.targetAudience?.trim() ||
    (pillar === 'FISHING' ? 'Người câu biển và người muốn học kỹ thuật thực tế' : `Người xem quan tâm ${pillarLabel.toLowerCase()}`)
  const contentAngle =
    fields.contentAngle?.trim() || `Góc video thực hành và giải thích quanh: ${trimmedTitle}`
  const description =
    fields.description?.trim() ||
    `Video ngắn làm rõ chủ đề «${trimmedTitle}» — trung lập, không hứa chắc chắn 100%.`
  return {
    targetAudience: audience.slice(0, 200),
    contentAngle: contentAngle.slice(0, 500),
    description: description.slice(0, 5000),
  }
}

export function parseQuickIdeaClassify(raw: unknown, title: string): ClassifyQuickIdeaAttempt {
  const trimmed = title.trim()
  if (!trimmed) return { classified: null, reason: 'empty_title' }

  const obj = Array.isArray(raw) ? raw[0] : raw
  if (!obj || typeof obj !== 'object') {
    return { classified: null, reason: 'invalid_json', detail: 'not_object' }
  }
  const parsed = classifySchema.safeParse(obj)
  if (!parsed.success) {
    return { classified: null, reason: 'schema', detail: parsed.error.issues[0]?.code ?? 'invalid' }
  }
  const pillar = coerceContentPillar(parsed.data.pillar, trimmed)
  if (!pillar) {
    return { classified: null, reason: 'missing_pillar', detail: parsed.data.pillar.slice(0, 40) }
  }
  const category = resolveCategory(pillar, parsed.data.suggestedCategory)
  const goalRaw = parsed.data.contentGoal?.trim()
  const contentGoal = goalRaw && isContentGoal(goalRaw) ? goalRaw : ('knowledge' as ContentGoal)
  const text = fillQuickTextFields(trimmed, pillar, parsed.data)
  return {
    classified: { pillar, category, contentGoal, ...text },
    reason: 'ok',
  }
}

export function buildFakeQuickIdeaClassify(title: string): ClassifyQuickIdeaAttempt {
  const pillar = coerceContentPillar(undefined, title)
  if (!pillar) {
    return { classified: null, reason: 'missing_pillar', detail: 'title_ambiguous' }
  }
  const text = fillQuickTextFields(title, pillar, {})
  return {
    classified: {
      pillar,
      category: resolveCategory(pillar, PILLAR_DEFAULT_IDEA_CATEGORY[pillar]),
      contentGoal: 'knowledge',
      ...text,
    },
    reason: 'ok',
  }
}

export function quickIdeaClassifyUserMessage(reason: QuickIdeaClassifyReason, detail?: string): string {
  switch (reason) {
    case 'ok':
      return ''
    case 'empty_title':
      return 'Thiếu tiêu đề.'
    case 'invalid_json':
      return 'AI trả dữ liệu không đọc được (JSON).'
    case 'schema':
      return `AI trả thiếu trường bắt buộc${detail ? ` (${detail})` : ''}.`
    case 'missing_pillar':
      return 'AI chưa xác định được nhóm nội dung phù hợp.'
    case 'llm_upstream':
      if (detail === 'http_503') return 'Dịch vụ AI tạm thời không khả dụng. Vui lòng thử lại sau.'
      if (detail === 'http_429') return 'Đã vượt giới hạn gọi AI. Vui lòng thử lại sau.'
      if (detail === 'http_401' || detail === 'http_403')
        return 'Không xác thực được với dịch vụ AI. Kiểm tra cấu hình API key.'
      return 'Không kết nối được tới dịch vụ AI. Vui lòng thử lại sau.'
    default:
      return 'AI chưa bổ sung được thông tin.'
  }
}
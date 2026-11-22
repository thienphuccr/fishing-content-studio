import { CONTENT_PILLAR_LABELS, CONTENT_PILLARS } from '@fcs/shared'
import type { LlmDraftInput, SuggestIdeasInput } from './llm.types'
import { MAX_DRAFT_SCENES, MIN_DRAFT_SCENES, TARGET_DRAFT_DURATION_MAX, TARGET_DRAFT_DURATION_MIN } from './llm.types'

export function buildScriptDraftPrompt(input: LlmDraftInput) {
  const category = input.category?.trim() ? `Danh mục: ${input.category.trim()}` : 'Danh mục: không chỉ định'
  const pillar = input.pillar?.trim() ? `Nhóm nội dung: ${input.pillar.trim()}` : ''
  const extra = input.extra?.trim() ? `Ghi chú thêm: ${input.extra.trim()}` : ''
  return `Bạn là biên kịch nội dung TikTok dọc 9:16 về cá và thủy sản tại Việt Nam. Tiếng Việt tự nhiên, không giật tít sai.

Chủ đề: ${input.topic.trim()}
${category}
${pillar}
${extra}

Yêu cầu:
- Bản NHÁP để người dùng duyệt. Không khẳng định sự thật chưa kiểm chứng.
- ${MIN_DRAFT_SCENES}–${MAX_DRAFT_SCENES} cảnh. Tổng video mục tiêu ${TARGET_DRAFT_DURATION_MIN}–${TARGET_DRAFT_DURATION_MAX} giây.
- Hook rõ trong 2–3 giây đầu (cảnh 1).
- Mỗi cảnh: narration (lời TTS), screenText, durationSeconds (tuỳ chọn), và mô tả hình đủ trường sceneVisual HOẶC visualDescription dạng:
  Subject / Action / Location / Time/lighting / Camera / Equipment / Avoid (tiếng Việt, cụ thể).
- sharedVisualContext: bối cảnh chung cho toàn kịch bản (không hardcode một địa danh).
- Không bịa giá, thông số kỹ thuật, bệnh, điều trị, cam kết bắt cá chắc chắn.
- Không lặp câu narration giữa các cảnh.

Trả DUY NHẤT JSON (không markdown):
{
  "title": "",
  "hook": "",
  "cta": "",
  "caption": "",
  "hashtags": ["#tag"],
  "sharedVisualContext": {
    "setting": "",
    "timeLighting": "",
    "mainSubject": "",
    "equipment": "",
    "imageStyle": "",
    "consistencyNotes": ""
  },
  "scenes": [
    {
      "narration": "",
      "screenText": "",
      "durationSeconds": 0,
      "sceneVisual": {
        "subject": "",
        "action": "",
        "location": "",
        "timeLighting": "",
        "camera": "",
        "equipment": "",
        "avoid": ""
      }
    }
  ]
}`
}

export function buildSuggestIdeasPrompt(input: SuggestIdeasInput) {
  const pillars =
    input.pillars?.length ? input.pillars.join(', ') : CONTENT_PILLARS.map((p) => `${p} (${CONTENT_PILLAR_LABELS[p]})`).join('; ')
  const existing =
    input.existingTitles.length > 0
      ? `Tiêu đề đã có (tránh trùng ý): ${input.existingTitles.slice(0, 40).join(' | ')}`
      : 'Chưa có tiêu đề trùng.'
  return `Đề xuất ${input.count} ý tưởng video TikTok về cá. Ngôn ngữ tiếng Việt.

Nhóm được chọn: ${pillars}
${existing}

Mỗi ý tưởng gồm: title, hook ngắn, contentAngle, targetAudience, appealReason (vì sao hấp dẫn), pillar (một trong ${CONTENT_PILLARS.join('|')}), suggestedCategory.

Không bịa số liệu, không hứa hiệu quả 100%. Không trùng tiêu đề đã liệt kê.

Trả JSON array:
[
  {
    "title": "",
    "hook": "",
    "contentAngle": "",
    "targetAudience": "",
    "appealReason": "",
    "pillar": "FISHING",
    "suggestedCategory": "FISHING_TIPS"
  }
]`
}
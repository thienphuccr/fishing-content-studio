import {
  CONTENT_PILLAR_LABELS,
  CONTENT_PILLAR_PROMPT_GUIDE,
  CONTENT_PILLARS,
  VISUAL_STYLE_PROMPT,
  isContentPillar,
  maxNarrationCharsForDuration,
  resolveDraftPlan,
} from '@fcs/shared'
import type { LlmDraftInput, SuggestIdeasInput } from './llm.types'

export function buildScriptDraftPrompt(input: LlmDraftInput) {
  const category = input.category?.trim() ? `Danh mục: ${input.category.trim()}` : 'Danh mục: không chỉ định'
  const pillarRaw = input.pillar?.trim()
  const pillarLine = pillarRaw
    ? `Nhóm nội dung (pillar): ${pillarRaw}${isContentPillar(pillarRaw) ? ` — ${CONTENT_PILLAR_LABELS[pillarRaw]}: ${CONTENT_PILLAR_PROMPT_GUIDE[pillarRaw]}` : ''}`
    : ''
  const extra = input.extra?.trim() ? `Ghi chú thêm: ${input.extra.trim()}` : ''
  const plan = resolveDraftPlan({
    targetDurationSec: input.targetDurationSec,
    maxScenes: input.maxScenes,
    visualStyle: input.visualStyle,
    pillar: input.pillar,
    category: input.category,
  })
  const sceneTarget = input.targetSceneCount ?? plan.targetSceneCount
  const narrationMax = maxNarrationCharsForDuration(plan.targetDurationSec)
  const styleHint = VISUAL_STYLE_PROMPT[plan.visualStyle]
  return `Bạn là biên kịch nội dung TikTok dọc 9:16 về cá và thủy sản tại Việt Nam. Tiếng Việt tự nhiên, không giật tít sai.

Chủ đề: ${input.topic.trim()}
${category}
${pillarLine}
${extra}

Yêu cầu:
- Bản NHÁP để người dùng duyệt. Không khẳng định sự thật chưa kiểm chứng.
- Thời lượng mục tiêu: ${plan.targetDurationSec} giây. Khoảng ${plan.sceneMin}–${Math.min(plan.maxScenes, plan.sceneMax)} cảnh (ưu tiên ~${sceneTarget} nếu nội dung phù hợp).
- Tổng lời thoại các cảnh không vượt ${narrationMax} ký tự. durationSeconds các cảnh cộng lại gần ${plan.targetDurationSec}s.
- Phong cách hình ảnh: ${plan.visualStyle} — ${styleHint}
- Hook rõ trong 2–3 giây đầu (cảnh 1).
- Mỗi cảnh: narration (lời TTS), screenText, durationSeconds (tuỳ chọn), và mô tả hình đủ trường sceneVisual HOẶC visualDescription dạng:
  Subject / Action / Location / Time/lighting / Camera / Equipment / Avoid (tiếng Việt, cụ thể).
- sharedVisualContext: bối cảnh chung cho toàn kịch bản (không hardcode một địa danh).
- Không bịa giá, thông số kỹ thuật, bệnh, điều trị, cam kết bắt cá chắc chắn.
- Không lặp câu narration giữa các cảnh.
- CTA và caption phù hợp pillar; lời thoại đọc TTS tự nhiên, câu ngắn.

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
  const pillarGuide = (p: (typeof CONTENT_PILLARS)[number]) =>
    `${p} (${CONTENT_PILLAR_LABELS[p]}): ${CONTENT_PILLAR_PROMPT_GUIDE[p]}`
  const pillars = input.pillars?.length
    ? input.pillars.filter(isContentPillar).map(pillarGuide).join('\n')
    : CONTENT_PILLARS.map(pillarGuide).join('\n')
  const existing =
    input.existingTitles.length > 0
      ? `Tiêu đề đã có (tránh trùng ý): ${input.existingTitles.slice(0, 40).join(' | ')}`
      : 'Chưa có tiêu đề trùng.'
  const existingHooks =
    (input.existingHooks?.length ?? 0) > 0
      ? `Hook mở đầu đã dùng (tránh quá giống): ${input.existingHooks!.slice(0, 25).join(' | ')}`
      : ''
  return `Đề xuất ${input.count} ý tưởng video TikTok về cá. Ngôn ngữ tiếng Việt.

Nhóm nội dung (pillar) và định hướng:
${pillars}

${existing}
${existingHooks}

Mỗi ý tưởng gồm: title (hấp dẫn, không trùng), hook 2–3 giây đầu, contentAngle, targetAudience, appealReason, pillar (một trong ${CONTENT_PILLARS.join('|')}), suggestedCategory.

Không bịa số liệu, không hứa hiệu quả 100%. Không trùng tiêu đề/hook đã liệt kê.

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
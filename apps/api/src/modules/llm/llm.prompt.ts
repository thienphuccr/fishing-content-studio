import {
  CONTENT_PILLAR_LABELS,
  CONTENT_PILLAR_PROMPT_GUIDE,
  CONTENT_PILLARS,
  PILLAR_DEFAULT_IDEA_CATEGORY,
  VISUAL_STYLE_PROMPT,
  isContentPillar,
  HOOK_MAX_CHARS,
  resolveDraftPlan,
  VIETNAMESE_NARRATION_CHARS_PER_SEC,
} from '@fcs/shared'
import { formatIdeaContextForPrompt } from './llm-idea-script-context'
import type { LlmDraftInput, SuggestIdeasInput } from './llm.types'

export function buildScriptDraftPrompt(input: LlmDraftInput) {
  const category = input.category?.trim() ? `Danh mục: ${input.category.trim()}` : 'Danh mục: không chỉ định'
  const pillarRaw = input.pillar?.trim()
  const pillarLine = pillarRaw
    ? `Nhóm nội dung (pillar): ${pillarRaw}${isContentPillar(pillarRaw) ? ` — ${CONTENT_PILLAR_LABELS[pillarRaw]}: ${CONTENT_PILLAR_PROMPT_GUIDE[pillarRaw]}` : ''}`
    : ''
  const ideaBlock = input.ideaContext ? formatIdeaContextForPrompt(input.ideaContext) : ''
  const extra = input.extra?.trim() ? `Ghi chú thêm: ${input.extra.trim()}` : ''
  const plan = resolveDraftPlan({
    targetDurationSec: input.targetDurationSec,
    maxScenes: input.maxScenes,
    visualStyle: input.visualStyle,
    pillar: input.pillar,
    category: input.category,
  })
  const sceneTarget = input.targetSceneCount ?? plan.targetSceneCount
  const durationMode = input.durationMode ?? 'manual'
  const hookChars = HOOK_MAX_CHARS
  const durationBlock =
    durationMode === 'auto'
      ? `- Thời lượng TỰ ĐỘNG (15–60s): bạn chọn tổng thời lượng TikTok phù hợp độ phức tạp chủ đề — ưu tiên ngắn gọn, đủ ý, không kéo dài.
- Tự chia ${plan.sceneMin}–${Math.min(plan.maxScenes, plan.sceneMax)} cảnh theo nội dung; mỗi cảnh một ý, narration tự nhiên (không đếm ký tự).
- durationSeconds chỉ gợi ý; hệ thống đồng bộ theo độ dài lời thoại và TTS.`
      : `- Thời lượng MỤC TIÊU ~${plan.targetDurationSec}s (linh hoạt ± vài giây — ưu tiên nội dung, không cắt chữ để khớp số).
- Gợi ý ${plan.sceneMin}–${Math.min(plan.maxScenes, plan.sceneMax)} cảnh (~${sceneTarget}); mỗi cảnh narration đủ ý, độ dài cảnh có thể khác nhau.`
  const styleHint = VISUAL_STYLE_PROMPT[plan.visualStyle]
  return `Bạn là người Việt có kinh nghiệm thực tế về cá, nuôi cá, chăm sóc cá và câu cá — viết kịch bản TikTok dọc 9:16 để người xem học được điều hữu ích. Tiếng Việt tự nhiên, như đang chia sẻ trực tiếp.

Chủ đề / một vấn đề cụ thể cho toàn video: ${input.topic.trim()}
${category}
${pillarLine}
${ideaBlock}
${extra}

Yêu cầu nội dung:
- Một video = một vấn đề rõ ràng; các cảnh nối tiếp: hook → giải thích → kiểm tra/xử lý thực tế → kết luận nhẹ.
- Mỗi cảnh chỉ MỘT ý chính; không lặp cảnh trước, không câu chung chung/sáo rỗng.
- Hook JSON (metadata, 2–3 giây đầu): ≤ ${hookChars} ký tự — câu ngắn, tự nhiên; không copy nguyên cả đoạn dài.
- narration cảnh 1 cùng thông điệp hook, ngắn, đủ nghe trong 2–4 giây.
- Kiến thức thực tế; dùng “thường”, “có thể”, “nhiều khi” thay vì khẳng định tuyệt đối khi chưa đủ điều kiện.
- Không bịa số liệu, bệnh, điều trị; không khuyên sai về câu/nuôi/chăm cá.
- Không filler (“giữ nhịp thở”, “góc N”, “bổ sung nhịp”).
- CTA gắn chủ đề (hành động cụ thể), có thể không phải câu hỏi; tránh “anh em thấy thế nào”, follow/like đơ.
- visualDescription cụ thể, khớp narration và pillar; tránh mô tả sai kỹ thuật/hoạt hình trẻ con.

Thời lượng & TTS:
${durationBlock}
- Nhịp đọc vi-VN tự nhiên ~${VIETNAMESE_NARRATION_CHARS_PER_SEC} ký tự/giây — đừng nhồi chữ; đừng thêm filler.
- Phong cách hình: ${plan.visualStyle} — ${styleHint}
- Mỗi cảnh: narration, screenText, durationSeconds (tuỳ chọn), sceneVisual HOẶC visualDescription:
  Subject / Action / Location / Time/lighting / Camera / Equipment / Avoid (tiếng Việt, khớp narration cảnh đó).
  sceneVisual.location bắt buộc; nếu trùng bối cảnh chung thì copy sharedVisualContext.setting.
- Mỗi cảnh BẮT BUỘC có imagePromptEn: prompt tiếng Anh ngắn (80–1200 ký tự) chỉ để Flux Schnell tạo ảnh.
  Thứ tự ưu tiên: subject → action → location → time/lighting → camera → equipment.
  Photorealistic, documentary photography, realistic Vietnamese fishing environment, vertical 9:16.
  Mỗi cảnh khác góc máy và hành động; không lặp cùng một shot cho mọi cảnh.
  KHÔNG đưa narration, screenText, caption, hashtag hoặc chữ overlay vào imagePromptEn.
  KHÔNG yêu cầu model vẽ chữ, logo, số hoặc watermark.
- sharedVisualContext: bối cảnh chung (không hardcode một địa danh cố định).

TikTok đăng tay (cùng JSON này):
- caption: 1–2 câu, ≤220 ký tự, bám nội dung video; không sao chép nguyên title/hook; không “Video này sẽ giúp bạn…”; không emoji spam; không hứa 100%.
- hashtags: đúng 3–5; chữ/số tiếng Việt (có/không dấu), không khoảng trắng trong tag; không trùng sau chuẩn hóa; không #fyp/#viral/#xuhuong/generic; kết hợp ngách + rộng phù hợp chủ đề.

Trả DUY NHẤT JSON (không markdown):
{
  "title": "",
  "hook": "",
  "cta": "",
  "caption": "",
  "hashtags": ["#tag1", "#tag2", "#tag3"],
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
      },
      "imagePromptEn": ""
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
  const existingAngles =
    (input.existingContentAngles?.length ?? 0) > 0
      ? `Góc khai thác (contentAngle) đã có — không lặp cùng góc: ${input.existingContentAngles!.slice(0, 25).join(' | ')}`
      : ''
  const categoryHint = CONTENT_PILLARS.map(
    (p) => `${p}: suggestedCategory nên là ${PILLAR_DEFAULT_IDEA_CATEGORY[p]}`,
  ).join('\n')
  return `Đề xuất ${input.count} ý tưởng video TikTok dọc (một video ~15–60 giây mỗi ý). Tiếng Việt tự nhiên, hữu ích, phù hợp thực tế Việt Nam về câu/nuôi/chăm cá.

Nhóm nội dung (pillar) và định hướng:
${pillars}

${existing}
${existingHooks}
${existingAngles}

Yêu cầu từng ý tưởng:
- Một ý = một vấn đề, mẹo, khám phá hoặc câu hỏi rõ — đủ làm video ngắn độc lập (không series/phần 2).
- title: cụ thể, hấp dẫn, không chung chung (“mẹo câu cá”), không giật tít sai, không trùng title+góc đã có.
- hook: tự nhiên, gợi tò mò 2–4 giây đầu (không bắt buộc giống title).
- contentAngle: một góc khai thác cụ thể (cách quay/giải thích), khác góc đã liệt kê dù cùng chủ đề.
- targetAudience: đối tượng rõ (ví dụ người mới câu ao).
- appealReason: vì sao xem — thực tế, không hứa 100%.
- pillar: một trong ${CONTENT_PILLARS.join('|')}.
- suggestedCategory — gợi ý theo pillar:
${categoryHint}

Không bịa số liệu; dùng “có thể”, “thường”, “nhiều khi” khi chưa chắc. Không trùng hook hoặc contentAngle đã liệt kê.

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
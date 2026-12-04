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
  resolveContentBrand,
  parseEpisodeNumberFromTitle,
  FT_EPISODE_START,
} from '@fcs/shared'
import {
  draftDurationBackendNote,
  draftHookNarrationGuidance,
  draftPillarImageEnvironmentPhrase,
  draftPillarTechnicalGuidance,
  draftPillarVoiceLine,
  draftSceneCountConstraintBlock,
  DRAFT_EPISTEMIC_GUIDANCE,
  DRAFT_FINAL_JSON_SELF_CHECK,
  resolveDraftPromptPillar,
} from './llm-draft-prompt-blocks'
import { draftStructuralVisualGuidance } from './llm-draft-structural-contract'
import { draftScriptQualityGuardV1Guidance, draftVisualConsistencyV2Guidance, planVisualEnvironment } from '@fcs/shared'
import { draftTikTokCaptionGuidance } from './llm-tiktok-caption.prompt'
import { resolveDraftSceneConstraints } from './llm-draft-plan'
import {
  draftContentFirstPlanningBlock,
  draftDurationAwareSceneGuidance,
  draftNarrationDurationPriorityBlock,
} from './llm-draft-content-planning'
import { draftNarrationBudgetBlock } from './llm-draft-narration-guidance'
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
  const durationMode = input.durationMode ?? 'manual'
  const sceneConstraints = resolveDraftSceneConstraints(plan, durationMode)
  const sceneCountBlock = draftSceneCountConstraintBlock(sceneConstraints)
  const hookChars = HOOK_MAX_CHARS
  const resolvedPillar = resolveDraftPromptPillar(input)
  const pillarTechnical = draftPillarTechnicalGuidance(resolvedPillar)
  const imageEnvPhrase = draftPillarImageEnvironmentPhrase(resolvedPillar)
  const voiceLine = draftPillarVoiceLine(resolvedPillar)
  const durationBackend = draftDurationBackendNote()
  const sceneCountForBudget = sceneConstraints.targetSceneCount
  const durationPriorityBlock = draftNarrationDurationPriorityBlock(plan, sceneCountForBudget)
  const contentPlanningBlock = draftContentFirstPlanningBlock(plan, sceneCountForBudget, sceneConstraints)
  const durationAwareScenes = draftDurationAwareSceneGuidance(plan, sceneConstraints)
  const narrationBudgetBlock = draftNarrationBudgetBlock(plan, sceneCountForBudget)
  const durationBlock =
    durationMode === 'auto'
      ? `- Thời lượng TỰ ĐỘNG (15–60s): chọn độ phức tạp phù hợp chủ đề — ưu tiên ngắn gọn, đủ ý.`
      : `- Mục tiêu độ dài video ~${plan.targetDurationSec}s (linh hoạt — backend không ép khớp từng giây theo durationSeconds).`
  const styleHint = VISUAL_STYLE_PROMPT[plan.visualStyle]
  const envPlan = planVisualEnvironment({
    title: input.topic,
    topicHint: pillarRaw,
    narrations: [input.extra ?? '', input.ideaContext?.title ?? ''].filter(Boolean),
  })
  const episodeNumber =
    input.labEpisode ?? parseEpisodeNumberFromTitle(input.topic) ?? undefined
  const brand = resolveContentBrand(episodeNumber)
  const titleRule =
    episodeNumber != null && episodeNumber >= FT_EPISODE_START
      ? `- title (BẮT BUỘC): tiêu đề TikTok hấp dẫn, chính xác — KHÔNG ghi tiền tố "FT #${episodeNumber}" hay "Fishing Lab #" (episode nội bộ; chữ ảnh bìa = title không tiền tố số); khác hook; không giật tít.`
      : `- title (BẮT BUỘC): tiêu đề video TikTok hấp dẫn, chính xác — user không tự đặt; khác hook; không giật tít; không format “3 mẹo/5 sai lầm” trừ khi đúng một chủ đề đã là danh sách cụ thể.`
  const envGuidance = `Environment Planner (AUTO — không mặc định mọi video là hồ):
- primaryEnvironment: ${envPlan.primaryEnvironment}
- ${envPlan.environmentDescription}
- sharedVisualContext.setting bám primaryEnvironment trừ khi chủ đề nêu rõ địa hình khác.
- Không chuyển hồ ↔ biển trong cùng video. Cảnh macro/bàn được phép nếu cùng ánh sáng và thiết bị.`
  return `Viết kịch bản TikTok dọc 9:16 cho kênh ${brand.channelName} — người xem chỉ cần duyệt và dựng video. ${voiceLine}

Chủ đề / một vấn đề cụ thể cho toàn video: ${input.topic.trim()}
${category}
${pillarLine}
${ideaBlock}
${extra}

${durationPriorityBlock}
${durationAwareScenes}
${contentPlanningBlock}

Yêu cầu nội dung:
${titleRule}
- Một video = một vấn đề; xây diễn biến theo chủ đề (không ép công thức cố định). Ví dụ: dấu hiệu/tình huống → gợi ý thận trọng → kiểm tra → hướng xử lý — bỏ bước không phù hợp.
${draftHookNarrationGuidance(hookChars)}
- Đa dạng cách mở câu giữa các cảnh — không lặp cùng mẫu “Có thể…”, “Nên…”, “Hãy…” mọi cảnh.
- “Anh em” tối đa 1–2 lần cả video khi tự nhiên; không gọi “các bạn” kiểu YouTube.
- Cảnh cuối: ý mới (theo dõi, an toàn, thử tuần sau) — không tóm lại toàn clip, không chúc mừng chung chung.
- narration không chứa nhãn kỹ thuật ảnh (Subject, sceneVisual, imagePromptEn…).
${DRAFT_EPISTEMIC_GUIDANCE}
${pillarTechnical}
- screenText: chữ ngắn trên ảnh — bám ý cảnh đó (khác narration dài).
- Không filler (“giữ nhịp thở”, “góc N”, “bổ sung nhịp”); không kết kiểu “cảm ơn đã xem/hẹn gặp lại”.
- CTA: hành động gợi ý gắn chủ đề; có thể là câu hỏi mở khi tự nhiên; không ép follow/like; không mẫu “anh em thấy thế nào”.
- Bối cảnh nhất quán theo Environment Planner; thuật ngữ đúng (ví dụ không gọi biển là ao, không mặc định hồ nếu chủ đề là bàn thiết bị hoặc biển).
${envGuidance}
- sceneVisual/imagePromptEn: mô tả hình cụ thể, khớp narration; tránh hoạt hình trẻ em.
- sceneVisual Equipment = đồ trong cảnh (cần, máy, phao, sục khí…); Camera = góc máy/shooting style — không ghi máy quay, ống kính, flycam, drone vào Equipment.
${draftStructuralVisualGuidance()}
${draftVisualConsistencyV2Guidance(episodeNumber)}
${draftScriptQualityGuardV1Guidance()}
${DRAFT_FINAL_JSON_SELF_CHECK}

Thời lượng & TTS:
${durationBlock}
${sceneCountBlock}
${narrationBudgetBlock}
${durationBackend}
- Nhịp đọc vi-VN tự nhiên ~${VIETNAMESE_NARRATION_CHARS_PER_SEC} ký tự/giây — đừng nhồi chữ; đừng thêm filler.
- Phong cách hình: ${plan.visualStyle} — ${styleHint}
- Mỗi cảnh: narration, screenText, durationSeconds (tuỳ chọn), sceneVisual (ưu tiên — đủ 7 trường như JSON mẫu).
- durationSeconds must be a positive integer, never a decimal (e.g. 5 not 5.5).
- Mỗi cảnh BẮT BUỘC có imagePromptEn: prompt tiếng Anh (80–1200 ký tự) cho Flux Schnell.
  Thứ tự: subject → action → location → time/lighting → camera → equipment.
  Photorealistic, documentary photography, ${imageEnvPhrase}, vertical 9:16.
  Mỗi cảnh = MỘT ảnh độc lập — KHÔNG collage, contact sheet, multi-panel.
  Mỗi cảnh: hành động, góc máy và bố cục khác rõ so với cảnh trước — minh họa đúng narration; sharedVisualContext giữ nhất quán nhân vật/thiết bị/bối cảnh khi video cùng một chủ đề.
  KHÔNG đưa narration, screenText, caption, hashtag hoặc chữ overlay vào imagePromptEn; không yêu cầu vẽ chữ, logo, watermark.
- sharedVisualContext: bắt buộc — bối cảnh chung cho toàn video (không hardcode một địa danh cố định).

${draftTikTokCaptionGuidance(episodeNumber)}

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
  const targetCount = input.count
  const generateCount = input.generateCount ?? targetCount
  const pillarGuide = (p: (typeof CONTENT_PILLARS)[number]) =>
    `${p} (${CONTENT_PILLAR_LABELS[p]}): ${CONTENT_PILLAR_PROMPT_GUIDE[p]}`
  const selectedPillars = input.pillars?.length ? input.pillars.filter(isContentPillar) : []
  const pillars = selectedPillars.length
    ? selectedPillars.map(pillarGuide).join('\n')
    : CONTENT_PILLARS.map(pillarGuide).join('\n')
  const allPillarsMode = selectedPillars.length === 0
  const pillarOnlyList = selectedPillars.length ? selectedPillars : CONTENT_PILLARS
  const pillarConstraintBlock =
    selectedPillars.length === 1
      ? `\nNGƯỜI DÙNG CHỌN DUY NHẤT nhóm ${selectedPillars[0]} (${CONTENT_PILLAR_LABELS[selectedPillars[0]!]}): mọi ý phải nằm trong phạm vi đó; trường "pillar" BẮT BUỘC là ${selectedPillars[0]}. Không gợi ý chủ đề thuộc nhóm khác (vd. trục/dây/máy câu không thuộc Chăm sóc cá).`
      : selectedPillars.length > 1
        ? `\nChỉ tạo ý thuộc các nhóm: ${selectedPillars.join('|')} — trường "pillar" chỉ được một trong các giá trị này.`
        : ''
  const existing =
    input.existingTitles.length > 0
      ? `Tiêu đề đã có (tránh trùng ý): ${input.existingTitles.slice(0, 40).join(' | ')}`
      : 'Chưa có tiêu đề trùng.'
  const existingTopics =
    (input.existingTopicSummaries?.length ?? 0) > 0
      ? `Vấn đề/góc đã có (không lặp cùng cốt lõi — có thể khác tiêu đề nhưng cùng ý vẫn bị loại):\n${input.existingTopicSummaries!.slice(0, 35).join('\n')}`
      : ''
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
  return `Đề xuất đúng ${generateCount} ý tưởng trong JSON (người dùng cần ${targetCount} ý chất lượng sau lọc — mỗi phần tử phải KHÁC vấn đề cốt lõi). Video TikTok dọc ~15–60s. Tiếng Việt tự nhiên; phạm vi Fishing Lab: câu cá, cá cảnh/chăm sóc, loài cá thú vị, giải trí/khám phá, đồ dùng sản phẩm — không chỉ “đi câu”.

${allPillarsMode ? `Trong batch, phân bổ nhiều loại nội dung (không lệch hết về một kiểu):
- Kiến thức và kỹ thuật (vì sao, cơ chế, quan sát hiện trường).
- Mẹo thực tế và sai lầm thường gặp (một lỗi/vấn đề cụ thể — KHÔNG mặc định “3 mẹo/5 sai lầm”).
- Giải trí, tình huống bất ngờ, khám phá (không bịa sự kiện).
- Câu hỏi người câu hay hỏi (FAQ ngắn).` : `Đa dạng góc trong phạm vi nhóm đã chọn (không thoát sang chủ đề nhóm khác).`}

Nhóm nội dung (pillar) và định hướng:
${pillars}
${pillarConstraintBlock}
${allPillarsMode ? `\nChọn "tất cả nhóm": xoay pillar (FISHING, FISH_CARE, FISH_DISCOVERY, FISHING_GEAR, FISH_FARMING) — không quá 2 ý cùng pillar trong ${generateCount} ý (linh hoạt khi generateCount nhỏ).` : ''}

${existing}
${existingHooks}
${existingAngles}
${existingTopics}

Yêu cầu từng ý tưởng:
- Một ý = một vấn đề/tình huống/câu hỏi cụ thể — video độc lập (không series/phần 2).
- title: hấp dẫn TikTok, tò mò tự nhiên — câu hỏi, so sánh hoặc tình huống (vd. "Cần cứng hơn có thực sự dễ kéo cá lớn?" tốt hơn "Cách chọn độ cứng cần"); không bắt buộc cấu trúc giống nhau; không giật tít; tránh danh sách "N mẹo" mặc định.
- hook: đa dạng cấu trúc mở đầu; gợi tò mò 2–4s; không copy title nguyên văn; không bịa thành tích.
- contentAngle: góc quay/giải thích cụ thể — khác contentAngle đã liệt kê.
- targetAudience: rõ (mới câu ao, câu đáy biển, chủ ao…).
- appealReason: lý do xem thực tế; không hứa 100%.
- pillar: một trong ${pillarOnlyList.join('|')}.
- Phù hợp hồ, ao, sông, kênh, biển — đúng thuật ngữ theo bối cảnh title/angle.
- suggestedCategory — gợi ý theo pillar:
${categoryHint}

Không bịa số liệu/kỷ lục; dùng “có thể”, “thường”, “nhiều khi”. Không trùng hook/contentAngle đã liệt kê.
Không kết luận nhân quả kỹ thuật chắc chắn khi chưa nêu điều kiện kiểm tra — ưu tiên độ chính xác hơn câu hấp dẫn. 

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
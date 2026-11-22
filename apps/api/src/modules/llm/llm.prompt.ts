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
  return `Viết kịch bản TikTok dọc 9:16 — người xem chỉ cần duyệt và dựng video. Giọng người có kinh nghiệm đang nói bên bờ ao/sông/bể — ngắn gọn, có nhịp, KHÔNG văn thuyết minh AI.

Chủ đề / một vấn đề cụ thể cho toàn video: ${input.topic.trim()}
${category}
${pillarLine}
${ideaBlock}
${extra}

Yêu cầu nội dung:
- title (BẮT BUỘC): tiêu đề video TikTok hấp dẫn, chính xác — user không tự đặt; khác hook; không giật tít; không format “3 mẹo/5 sai lầm” trừ khi đúng một chủ đề đã là danh sách cụ thể.
- Một video = một vấn đề; xây diễn biến theo chủ đề (không ép công thức cố định cho mọi video). Ví dụ có thể: dấu hiệu/tình huống → gợi ý nguyên nhân thận trọng → kiểm tra/quan sát thực tế → hướng xử lý/giải thích → kết khuyến nghị — bỏ bước không phù hợp.
- Hook (metadata) 2–3 giây đầu: ≤ ${hookChars} ký tự — tò mò, vào thẳng tình huống; không spoil hết câu trả lời; không “Chào…”, “Trong video này…”.
- narration cảnh 1 bám hook, 2–4 giây nghe; có thể câu hỏi ngắn hoặc hình ảnh hiện trường.
- Mỗi cảnh MỘT mục đích và thông tin MỚI; không lặp ý narration; mỗi câu phải có giá trị (quan sát, hành động, so sánh, lưu ý) — tránh câu dẫn rỗng.
- Đa dạng cách mở câu giữa các cảnh (hỏi / kể việc vừa làm / so sánh / đưa lưu ý) — không lặp cùng mẫu “Có thể…”, “Nên…”, “Hãy…” mọi cảnh.
- “Anh em” tối đa 1–2 lần cả video khi tự nhiên; không gọi “các bạn” kiểu YouTube.
- Cảnh cuối: ý mới (theo dõi, an toàn, thử tuần sau) — không tóm lại toàn clip, không chúc mừng chung chung.
- narration không chứa nhãn kỹ thuật ảnh (Subject, sceneVisual, imagePromptEn…).
- Kiến thức kỹ thuật (ưu tiên đúng hơn hay): mỗi cảnh tách rõ quan sát / khả năng / cơ chế / điều kiện áp dụng / cách kiểm tra / hướng xử lý. Không suy nhân quả chỉ vì hai việc xảy ra cùng lúc (vd. rotor quay khi thu ≠ tự động “gây xoắn”).
- Dây & máy: mono / fluoro / PE; line twist, memory, wind knot, rối do dây chùng; máy đứng vs máy ngang; swivel (khóa xoay) ≠ snap (khóa móc); không dùng “khóa linh hoạt”; mẹo xả xoắn phải nói giới hạn (thả dây cỏ không đảm bảo hết twist).
- Câu/nuôi/chăm: dấu hiệu ≠ chẩn đoán bệnh; không bịa thông số/kết quả thử; bảo dưỡng đúng bộ phận, an toàn.
- Không bịa kỷ lục, sự kiện; không chẩn đoán bệnh chắc chắn.
- screenText: chữ ngắn trên ảnh — bám ý cảnh đó (khác narration dài).
- Không filler (“giữ nhịp thở”, “góc N”, “bổ sung nhịp”); không kết kiểu “cảm ơn đã xem/hẹn gặp lại”.
- CTA: hành động gợi ý gắn chủ đề; có thể là câu hỏi mở khi tự nhiên; không ép follow/like; không mẫu “anh em thấy thế nào”.
- Bối cảnh hồ/ao/sông/biển nhất quán; thuật ngữ đúng (ví dụ không gọi biển là ao).
- sceneVisual/imagePromptEn: mô tả hình cụ thể, khớp narration; tránh hoạt hình trẻ con.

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
  Mỗi cảnh = MỘT khung ảnh độc lập (single photograph) — KHÔNG collage, contact sheet, multi-panel, storyboard ghép.
  Mỗi cảnh: Action/Subject khác rõ so với cảnh trước — minh họa đúng narration cảnh đó; không lặp cùng hành động chỉ đổi góc máy.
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
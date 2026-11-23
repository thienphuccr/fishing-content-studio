import type { DraftPlan } from '@fcs/shared'
import type { DraftSceneConstraints } from './llm-draft-plan'
import {
  allocateSceneNarrationBudgets,
  resolveDraftNarrationBudget,
} from './llm-draft-narration-guidance'

const GENERIC_CLOSE_PATTERNS_VI =
  '“mỗi loài sinh vật đều…”, “thật đáng kinh ngạc”, “chúng ta cần bảo vệ”, “hãy cùng khám phá”'

/** Gợi ý số cảnh bám ngân sách narration — chỉ prompt, không đổi validator. */
export function draftDurationAwareSceneGuidance(
  plan: DraftPlan,
  constraints: DraftSceneConstraints,
): string {
  const n = constraints.targetSceneCount
  const { totalMaxChars } = resolveDraftNarrationBudget(plan, n)
  const perSceneAvg = Math.floor(totalMaxChars / Math.max(1, n))

  if (constraints.durationMode !== 'manual') {
    return `- Chọn số cảnh trong dải cho phép; mỗi cảnh một ý; tổng narration trong ngân sách.`
  }

  const preferMin =
    constraints.targetDurationSec <= 35 &&
    constraints.minScenes < constraints.maxScenes

  const sceneChoice = preferMin
    ? `- Video ~${constraints.targetDurationSec}s + ngân sách ~${totalMaxChars} ký tự: ưu tiên **${constraints.minScenes} cảnh** nếu đủ beat — chỉ dùng **${constraints.maxScenes} cảnh** khi mỗi beat thật sự không gộp được (mỗi beat vẫn ≤ ~${perSceneAvg} ký tự narration).`
    : `- Dải ${constraints.minScenes}–${constraints.maxScenes} cảnh; mục tiêu ~${n} beat — số cảnh và ngân sách narration **cùng mức ưu tiên**, không kéo dài lời thoại để “đủ cảnh”.`

  return `${sceneChoice}
- ~${totalMaxChars} ký tự ÷ ${n} cảnh ≈ ${perSceneAvg} ký tự/cảnh narration — câu ngắn 1 ý, không đoạn văn.`
}

export function draftContentFirstPlanningBlock(
  plan: DraftPlan,
  sceneCount: number,
  constraints: DraftSceneConstraints,
): string {
  const budgets = allocateSceneNarrationBudgets(plan, sceneCount)
  const total = plan.maxNarrationChars

  const beatLines = budgets
    .map((b) => {
      const role =
        b.role === 'hook_beat'
          ? 'hook — tình huống gây tò mò, 1 câu'
          : b.role === 'explain'
            ? 'giải thích — 1 cơ chế / bằng chứng / bước quan sát'
            : 'kết — ý cụ thể gắn chủ đề, không slogan chung'
      return `  · Beat ${b.sceneNumber} (${role}): narration ≤${b.targetMaxChars} ký tự`
    })
    .join('\n')

  return `Kế hoạch nội dung (bước NỘI BỘ trước JSON — KHÔNG thêm trường outline/plan/reasoning vào JSON):
1. Liệt kê trong đầu đúng ${sceneCount} beat (có thể ${constraints.minScenes} nếu chủ đề gọn) — mỗi cảnh = một beat, không lặp kiến thức.
2. Viết narration: mỗi cảnh 1–2 câu chủ vị, tổng TẤT CẢ narration ≤${total} ký tự (chỉ field scenes[].narration; không tính caption, imagePromptEn, sceneVisual).
3. Hook (metadata) + narration cảnh 1 vào thẳng điều tò mò — không “trong video này”.
4. Cảnh giữa: một cơ chế/bằng chứng mỗi cảnh — không nhắc lại beat trước bằng từ khác.
5. Cảnh cuối: kết luận có giá trị (so sánh, điều kiện, bước tự kiểm) — tránh ${GENERIC_CLOSE_PATTERNS_VI}.
Gợi ý beat / ngân sách:
${beatLines}`
}

export function draftNarrationDurationPriorityBlock(plan: DraftPlan, sceneCount: number): string {
  const { totalMaxChars, speakingSeconds, charsPerSec } = resolveDraftNarrationBudget(plan, sceneCount)
  return `ƯU TIÊN THỜI LƯỢNG (cùng mức với số cảnh hợp lệ):
- Tổng narration scenes[]: mục tiêu ≤${totalMaxChars} ký tự (~${speakingSeconds.toFixed(1)}s đọc + nghỉ → ~${plan.targetDurationSec}s video). Vượt rõ ngân sách = không đạt yêu cầu độ dài.
- Chỉ đếm ký tự narration tiếng Việt trong scenes[].narration — KHÔNG áp dụng cho caption, CTA, hook metadata, imagePromptEn (80–1200 ký tự tiếng Anh OK).
- Câu ngắn, đủ chủ vị; không filler; không cần câu dài để “đủ nội dung” — một ý một cânh.
- Nhịp ~${charsPerSec} ký tự/giây TTS; backend tính duration từ narration thực tế — không chỉnh durationSeconds cho khớp.`
}
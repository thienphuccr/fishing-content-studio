import {
  DRAFT_SCENE_DURATION_MAX_SEC,
  HOOK_MAX_CHARS,
  absoluteMaxDraftTimelineSec,
  estimateDraftTimelineSeconds,
  estimatedSpeechSecondsForNarration,
  type DraftPlan,
} from '@fcs/shared'
const AWKWARD_CTA_PATTERNS: RegExp[] = [
  /anh em thấy.{0,40}thế nào/i,
  /bạn thấy (sao|thế nào)/i,
  /cho (mình|tôi) biết.{0,20}(bên dưới|comment)/i,
  /đừng quên (follow|tim|like)/i,
  /\bfollow (mình|kênh)\b/i,
]

/**
 * Kiểm tra chất lượng + giới hạn kỹ thuật thật (thời lượng TTS/render), không bắt theo ngân sách ký tự ước lượng.
 */
export function validateDraftNarrationDuration(
  draft: { hook: string; cta: string; scenes: { narration: string; durationSeconds?: number }[] },
  _plan: DraftPlan,
): void {
  const hookLen = draft.hook.trim().length
  if (hookLen > HOOK_MAX_CHARS) {
    throw new Error(`Hook metadata ${hookLen} ký tự — tối đa ${HOOK_MAX_CHARS} cho mở đầu TikTok.`)
  }

  const timeline = estimateDraftTimelineSeconds(draft.scenes)
  if (timeline > absoluteMaxDraftTimelineSec()) {
    throw new Error(
      `Tổng thời lượng ước tính ~${timeline.toFixed(1)}s vượt ${absoluteMaxDraftTimelineSec()}s (giới hạn render).`,
    )
  }

  for (let i = 0; i < draft.scenes.length; i++) {
    const scene = draft.scenes[i]!
    const speechSec = estimatedSpeechSecondsForNarration(scene.narration)
    if (speechSec > DRAFT_SCENE_DURATION_MAX_SEC) {
      throw new Error(
        `Cảnh ${i + 1}: lời thoại cần ~${speechSec.toFixed(1)}s đọc — vượt tối đa ${DRAFT_SCENE_DURATION_MAX_SEC}s/cảnh. Rút gọn nội dung hoặc tách cảnh.`,
      )
    }

  }

  const cta = draft.cta.trim()
  for (const pattern of AWKWARD_CTA_PATTERNS) {
    if (pattern.test(cta)) {
      throw new Error('CTA gượng — nêu hành động liên quan chủ đề, tránh hỏi “thế nào”/kéo tương tác.')
    }
  }
}
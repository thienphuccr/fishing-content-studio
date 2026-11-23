import { fitNarrationToCharBudget, HOOK_MAX_CHARS } from '@fcs/shared'
import type { LlmDraft } from './llm.types'
import {
  deriveHookFallbackFromSceneNarration,
  normalizeHookMetadataText,
  reconcileDraftHookWithScene1,
} from './llm-narration-quality'
import { normalizeHashtagDisplay, TIKTOK_CAPTION_MAX_CHARS, TIKTOK_CAPTION_MIN_CHARS } from './llm-tiktok-metadata'

export type DraftAutoFixRecord = {
  field: string
  action: string
  beforeLen: number
  afterLen: number
}

function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, ' ')
}

export function safeNormalizeDraftMetadata(draft: LlmDraft): DraftAutoFixRecord[] {
  const fixes: DraftAutoFixRecord[] = []

  const hookBefore = draft.hook
  reconcileDraftHookWithScene1(draft)
  if (draft.hook !== hookBefore) {
    fixes.push({
      field: 'hook',
      action: hookBefore.trim() ? 'trim_hook_metadata' : 'derive_hook_from_scene1',
      beforeLen: hookBefore.trim().length,
      afterLen: draft.hook.trim().length,
    })
  }

  const captionBefore = draft.caption
  const collapsed = collapseWhitespace(draft.caption)
  if (collapsed !== captionBefore) {
    draft.caption = collapsed
    fixes.push({
      field: 'caption',
      action: 'collapse_whitespace',
      beforeLen: captionBefore.length,
      afterLen: collapsed.length,
    })
  }
  if (draft.caption.length > TIKTOK_CAPTION_MAX_CHARS) {
    const fitted = fitNarrationToCharBudget(draft.caption, TIKTOK_CAPTION_MAX_CHARS)
    if (fitted.length >= TIKTOK_CAPTION_MIN_CHARS) {
      const prev = draft.caption
      draft.caption = fitted
      fixes.push({
        field: 'caption',
        action: 'fit_caption_tiktok_max',
        beforeLen: prev.length,
        afterLen: fitted.length,
      })
    }
  }

  const tagsBefore = draft.hashtags.join('|')
  const normalized = draft.hashtags
    .map((tag) => normalizeHashtagDisplay(tag))
    .filter((tag) => tag.length > 1)
  const unique: string[] = []
  const seen = new Set<string>()
  for (const tag of normalized) {
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(tag)
  }
  draft.hashtags = unique
  const tagsAfter = draft.hashtags.join('|')
  if (tagsAfter !== tagsBefore) {
    fixes.push({
      field: 'hashtags',
      action: 'normalize_hashtag_format',
      beforeLen: tagsBefore.length,
      afterLen: tagsAfter.length,
    })
  }

  return fixes
}

export function postNormalizeAssertDraft(draft: LlmDraft): DraftAutoFixRecord[] {
  const fixes: DraftAutoFixRecord[] = []

  const hookLen = draft.hook.trim().length
  if (!hookLen) {
    const derived = deriveHookFallbackFromSceneNarration(draft.scenes[0]?.narration ?? '')
    if (derived && derived.length <= HOOK_MAX_CHARS) {
      draft.hook = derived
      fixes.push({
        field: 'hook',
        action: 'derive_hook_from_scene1',
        beforeLen: 0,
        afterLen: derived.length,
      })
    } else {
      throw new Error('Thiếu hook metadata — không tạo được hook dự phòng từ cảnh 1.')
    }
  } else if (hookLen > HOOK_MAX_CHARS) {
    const fitted = normalizeHookMetadataText(draft.hook)
    if (fitted.length >= 3 && fitted.length <= HOOK_MAX_CHARS) {
      fixes.push({
        field: 'hook',
        action: 'trim_hook_metadata',
        beforeLen: hookLen,
        afterLen: fitted.length,
      })
      draft.hook = fitted
    } else {
      throw new Error(
        `Hook metadata ${hookLen} ký tự — tối đa ${HOOK_MAX_CHARS} cho mở đầu TikTok (không rút gọn an toàn).`,
      )
    }
  }

  const capLen = draft.caption.trim().length
  if (capLen > TIKTOK_CAPTION_MAX_CHARS) {
    throw new Error(
      `Caption ${capLen} ký tự — tối đa ${TIKTOK_CAPTION_MAX_CHARS} cho TikTok (không rút gọn an toàn).`,
    )
  }
  if (capLen < TIKTOK_CAPTION_MIN_CHARS) {
    throw new Error(`Caption quá ngắn sau chuẩn hóa — cần ít nhất ${TIKTOK_CAPTION_MIN_CHARS} ký tự.`)
  }

  return fixes
}
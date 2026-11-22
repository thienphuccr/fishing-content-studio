import { describe, expect, it } from 'vitest'
import { resolveDraftPlan } from '@fcs/shared'
import { parseIdeaSuggestions, parseScriptDraft } from '../src/modules/llm/llm-schema'
import { z } from 'zod'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import {
  describeDraftValidationError,
  formatDraftSchemaZodError,
  SCRIPT_HOOK_METADATA_MAX_CHARS,
} from '../src/modules/llm/llm-draft-validation'

/** Hook tiếng Việt có từ ≥4 ký tự — khớp quality cảnh 1. */
function alignedHook(n: number) {
  const seed = 'Trôi chì khi dòng xiết '
  const pad = 'quan sát thêm '
  let s = seed
  while (s.length < n) s += pad
  return s.slice(0, n)
}

function alignScene1(raw: ReturnType<typeof buildFakeDraft>, hook: string, narrationLen = 36) {
  raw.hook = hook
  const narr =
    hook.length >= 20
      ? hook.slice(0, Math.max(18, Math.min(narrationLen, hook.length)))
      : hook
  raw.scenes[0] = {
    ...raw.scenes[0],
    narration: narr,
    durationSeconds: 5,
  }
}

describe('script hook validation (5.8.13)', () => {
  it('Zod allows hook 49 chars (no hard 48); Idea hook up to 160 still valid', () => {
    const hook49 = alignedHook(49)
    const field = z.string().trim().min(1).max(SCRIPT_HOOK_METADATA_MAX_CHARS).safeParse(hook49)
    expect(field.success).toBe(true)

    const ideas = parseIdeaSuggestions({
      suggestions: [
        {
          title: 'Chì trôi khi dòng xiết',
          hook: alignedHook(120),
          contentAngle: 'Giải thích lực cản.',
          targetAudience: 'Cần thủ',
          appealReason: 'Lỗi phổ biến.',
          pillar: 'FISHING',
          suggestedCategory: 'FISHING_TIPS',
        },
      ],
    })
    expect(ideas[0]!.hook.length).toBe(120)
  })

  it('accepts hook 40 chars through parseScriptDraft @ 30s', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm ven hồ', targetDurationSec: 30 })
    alignScene1(raw, alignedHook(40))
    const draft = parseScriptDraft(raw, plan)
    expect(draft.hook.length).toBe(40)
    expect(draft.caption).toBeTruthy()
    expect(draft.hashtags.length).toBeGreaterThanOrEqual(3)
  })

  it('accepts hook 48 chars when scene 1 budget allows', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm ven hồ', targetDurationSec: 30 })
    alignScene1(raw, alignedHook(48))
    const draft = parseScriptDraft(raw, plan)
    expect(draft.hook.length).toBe(48)
  })

  it('rejects hook 55 chars at narration-duration with field hook (not Zod 48)', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm ven hồ', targetDurationSec: 30 })
    alignScene1(raw, alignedHook(55))
    expect(() => parseScriptDraft(raw, plan)).toThrow(/Hook 55 ký tự/)
    const err = describeDraftValidationError(new Error(`Hook 55 ký tự — tối đa 48 (hook ≤ cảnh 1`))
    expect(err.stage).toBe('narration-duration')
    expect(err.field).toBe('hook')
  })

  it('schema error names field when metadata hook exceeds 160', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const raw = buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 })
    alignScene1(raw, alignedHook(SCRIPT_HOOK_METADATA_MAX_CHARS + 1), 36)
    expect(() => parseScriptDraft(raw, plan)).toThrow(/Trường "hook"/)
    expect(() => parseScriptDraft(raw, plan)).toThrow(/tối đa 160/)
  })

  it('Fake draft regression still passes', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    parseScriptDraft(buildFakeDraft({ topic: 'câu đêm', targetDurationSec: 30 }), plan)
  })
})
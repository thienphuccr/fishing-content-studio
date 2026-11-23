import { describe, expect, it } from 'vitest'
import { HOOK_MAX_CHARS, resolveDraftPlan } from '@fcs/shared'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import {
  deriveHookFallbackFromSceneNarration,
  hookLexicallyRelates,
  isNarrationFillerPattern,
  narrationSceneQualityError,
  normalizeHookMetadataText,
  reconcileDraftHookWithScene1,
  validateDraftNarrationQuality,
} from '../src/modules/llm/llm-narration-quality'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'

describe('narration quality (5.8.6)', () => {
  it('flags known filler patterns', () => {
    expect(isNarrationFillerPattern('Giữ nhịp thở đều khi cầm cần.')).toBe(true)
    expect(isNarrationFillerPattern('Góc 3: thử lại một lần nữa.')).toBe(true)
    expect(isNarrationFillerPattern('Đêm nay thử nhịp chậm ven bờ ao.')).toBe(false)
  })

  it('does not reject scene1 when hook and narration differ lexically', () => {
    expect(
      narrationSceneQualityError(
        'Nước lên ngọn, cá lặn sâu — kiên nhẫn quan sát trước khi tháo cần.',
        0,
      ),
    ).toBeNull()
  })

  it('accepts valid short narration', () => {
    expect(narrationSceneQualityError('Mồi tối cần tươi hơn.', 1)).toBeNull()
  })

  it('validateDraftNarrationQuality passes clean fake-style draft', () => {
    expect(() =>
      validateDraftNarrationQuality({
        hook: 'Đêm nay thử nhịp chậm ven bờ.',
        scenes: [
          { narration: 'Đêm nay thử nhịp chậm ven bờ, xem nước trước khi thả.' },
          { narration: 'Cho từng ít, quan sát bọt — đừng ném một lúc quá nhiều.' },
        ],
      }),
    ).not.toThrow()
  })
})

describe('hook reconcile (generate-draft)', () => {
  it('hookLexicallyRelates detects prefix and shared words only', () => {
    expect(hookLexicallyRelates('Đêm nay thử nhịp chậm ven bờ.', 'Đêm nay thử nhịp chậm ven bờ, xem nước.')).toBe(
      true,
    )
    expect(hookLexicallyRelates('Trưa nắng — đừng vội đổi mồi.', 'Nước lên ngọn, cá lặn sâu.')).toBe(false)
  })

  it('keeps valid Gemini hook even when scene1 narration is long and unrelated', () => {
    const hook = 'Trưa nắng — đừng vội đổi mồi.'
    const longScene1 =
      'Nước lên ngọn, cá lặn sâu — kiên nhẫn quan sát trước khi tháo cần, đừng giật tay đổi mồi khi chưa đọc được dòng và nhiệt mặt nước.'
    expect(longScene1.length).toBeGreaterThan(90)
    const draft = {
      hook,
      title: 'Chủ đề không liên quan tới hook',
      scenes: [{ narration: longScene1 }],
    }
    reconcileDraftHookWithScene1(draft)
    expect(draft.hook).toBe(hook)
  })

  it('normalizes Gemini hook longer than HOOK_MAX_CHARS', () => {
    const long =
      'Trôi chì khi dòng mạnh? ' + 'Chi tiết quan sát thêm từng mét dây khi thử điểm mới trên bờ.'
    expect(long.length).toBeGreaterThan(HOOK_MAX_CHARS)
    const draft = { hook: long, title: 'T', scenes: [{ narration: 'Cảnh một đủ dài để đọc.' }] }
    reconcileDraftHookWithScene1(draft)
    expect(draft.hook.length).toBeLessThanOrEqual(HOOK_MAX_CHARS)
    expect(draft.hook).toBe(normalizeHookMetadataText(long))
  })

  it('empty hook gets fallback from scene1 within HOOK_MAX_CHARS', () => {
    const draft = {
      hook: '',
      title: 'T',
      scenes: [
        {
          narration:
            'Một câu mở đầu khá dài nhưng vẫn cần rút gọn cho metadata TikTok. Câu hai không dùng làm hook.',
        },
      ],
    }
    reconcileDraftHookWithScene1(draft)
    expect(draft.hook.length).toBeLessThanOrEqual(HOOK_MAX_CHARS)
    expect(draft.hook.length).toBeGreaterThan(10)
  })

  it('does not derive hook from scene1 without a meaningful short phrase', () => {
    expect(deriveHookFallbackFromSceneNarration('Một.')).toBe('')
    expect(deriveHookFallbackFromSceneNarration('')).toBe('')
  })

  it('keeps orphan but valid hook (no lexical replace)', () => {
    const draft = {
      hook: 'Mở đầu về mồi đêm ven ao.',
      title: 'Kiểm tra máy câu trước mùa',
      scenes: [{ narration: 'Hoàn toàn khác chủ đề.' }],
    }
    reconcileDraftHookWithScene1(draft)
    expect(draft.hook).toBe('Mở đầu về mồi đêm ven ao.')
  })

  it('parseScriptDraft passes paraphrase hook without extra Gemini call', () => {
    const plan = resolveDraftPlan({ targetDurationSec: 30 })
    const base = buildFakeDraft({ topic: 'câu trưa hồ', targetDurationSec: 30 })
    const raw = {
      ...base,
      hook: 'Trưa nắng — đừng vội đổi mồi.',
      title: 'Trưa nắng đừng vội đổi mồi khi cá chìm',
      scenes: base.scenes.map((s, i) =>
        i === 0
          ? {
              ...s,
              narration:
                'Nước lên ngọn, cá lặn — kiên nhẫn quan sát trước khi tháo cần đổi mồi.',
            }
          : s,
      ),
    }
    const parsed = parseScriptDraft(raw, plan)
    expect(parsed.hook).toBe('Trưa nắng — đừng vội đổi mồi.')
    expect(parsed.hook.length).toBeLessThanOrEqual(HOOK_MAX_CHARS)
  })
})
import { describe, expect, it } from 'vitest'
import { CONTENT_PILLARS, HOOK_MAX_CHARS, resolveDraftPlan } from '@fcs/shared'
import { TIKTOK_CAPTION_MAX_CHARS } from '../src/modules/llm/llm-tiktok-metadata'
import { buildFakeDraft } from '../src/modules/llm/fake-llm.adapter'
import { DraftPipelineError } from '../src/modules/llm/llm-draft-pipeline'
import { runDraftPipelineFromOptions } from '../src/modules/llm/llm-schema'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'
import { buildDraftPipelineFailureLog } from '../src/modules/llm/llm-draft-validation'

function longWords(chars: number) {
  return Array.from({ length: Math.ceil(chars / 6) }, (_, i) => `w${i}`).join(' ').slice(0, chars)
}

describe('draft pipeline wave 1', () => {
  const plan30 = resolveDraftPlan({ targetDurationSec: 30 })

  it.each([0, 10, 48].map((len) => [len]))('hook length %i passes when valid in fake draft', (len) => {
    const base = buildFakeDraft({ topic: 'câu trưa hồ', targetDurationSec: 30 })
    const hook = len === 0 ? '' : `H${longWords(Math.max(3, len - 1)).slice(0, Math.max(3, len))}`
    const raw = { ...base, hook: hook || ' ' }
    if (len === 0) raw.hook = ''
    const result = runDraftPipelineFromOptions(raw, plan30)
    expect(result.draft.hook.trim().length).toBeGreaterThan(0)
    expect(result.draft.hook.length).toBeLessThanOrEqual(HOOK_MAX_CHARS)
  })

  it('normalizes hook 49–160 chars to <=48', () => {
    const base = buildFakeDraft({ topic: 'kiểm tra hook', targetDurationSec: 30 })
    for (const len of [49, 105, 160]) {
      const raw = {
        ...base,
        hook: `H${'o'.repeat(Math.max(0, len - 1))}`,
        scenes: base.scenes.map((s, i) =>
          i === 0 ? { ...s, narration: `${longWords(20)}. ${s.narration}` } : s,
        ),
      }
      const result = runDraftPipelineFromOptions(raw, plan30)
      expect(result.draft.hook.length).toBeLessThanOrEqual(HOOK_MAX_CHARS)
      expect(result.autoFixes.some((f) => f.field === 'hook')).toBe(true)
    }
  })

  it('keeps valid hook when scene1 narration is long paraphrase', () => {
    const base = buildFakeDraft({ topic: 'câu trưa', targetDurationSec: 30 })
    const hook = 'Trưa nắng — đừng vội đổi mồi.'
    const raw = {
      ...base,
      hook,
      title: 'Vì sao trưa nắng không nên đổi mồi ngay',
      scenes: base.scenes.map((s, i) =>
        i === 0
          ? { ...s, narration: `${longWords(105)} — quan sát trước khi tháo cần.` }
          : s,
      ),
    }
    const result = runDraftPipelineFromOptions(raw, plan30)
    expect(result.draft.hook).toBe(hook)
  })

  it.each([220, 221, 400])('caption %i chars ends <=%i max', (len, max = TIKTOK_CAPTION_MAX_CHARS) => {
    const base = buildFakeDraft({ topic: 'caption test', targetDurationSec: 30 })
    const pad = longWords(Math.max(0, len - 80))
    const raw = {
      ...base,
      caption: `🎣 Caption test — bạn chọn hướng nào?\n\n${pad} Anh em thử cách nào ở hồ?`.slice(0, len),
    }
    const result = runDraftPipelineFromOptions(raw, plan30)
    expect(result.draft.caption.length).toBeLessThanOrEqual(max)
  })

  it('schema missing field throws structural_parse', () => {
    expect(() => runDraftPipelineFromOptions({ title: 'Thiếu hook', scenes: [] }, plan30)).toThrow(
      DraftPipelineError,
    )
    try {
      runDraftPipelineFromOptions({ title: 'Thiếu hook', scenes: [] }, plan30)
    } catch (e) {
      const log = buildDraftPipelineFailureLog(e)
      expect(log.stage).toBe('structural_parse')
      expect(log.errorCode).toBe('schema_invalid')
    }
  })

  it('filler narration still invalid after normalize', () => {
    const base = buildFakeDraft({ topic: 'filler', targetDurationSec: 30 })
    const raw = {
      ...base,
      scenes: base.scenes.map((s, i) =>
        i === 1 ? { ...s, narration: 'Giữ nhịp thở đều khi quan sát mặt nước ven bờ.' } : s,
      ),
    }
    expect(() => runDraftPipelineFromOptions(raw, plan30)).toThrow(/filler/)
  })

  it.each([15, 30, 45, 60])('duration target %is with fake draft passes', (targetDurationSec) => {
    const plan = resolveDraftPlan({ targetDurationSec })
    const raw = buildFakeDraft({ topic: `topic ${targetDurationSec}s`, targetDurationSec })
    expect(() => runDraftPipelineFromOptions(raw, plan)).not.toThrow()
  })

  it.each(CONTENT_PILLARS)('pillar %s fake draft passes pipeline', (pillar) => {
    const raw = buildFakeDraft({ topic: 'câu thử pillar', targetDurationSec: 30, pillar })
    expect(() => runDraftPipelineFromOptions(raw, plan30)).not.toThrow()
  })

  it('vietnamese unicode in hook and caption', () => {
    const base = buildFakeDraft({ topic: 'Unicode', targetDurationSec: 30 })
    const raw = {
      ...base,
      hook: 'Cá rô phi — môi trường ấm, nước đụng nhẹ.',
      caption:
        '🎣 Nuôi cá rô phi — bạn hay theo dõi độ mặn thế nào?\n\nGiữ môi trường ổn định giúp cá ít sốc. Bạn đang đo ppm mấy lần mỗi tuần?',
    }
    const result = runDraftPipelineFromOptions(raw, plan30)
    expect(result.draft.hook).toContain('rô')
  })

  it('parseScriptDraft wrapper matches runDraftPipeline', () => {
    const raw = buildFakeDraft({ topic: 'wrapper', targetDurationSec: 30 })
    const a = parseScriptDraft(raw, plan30).hook
    const b = runDraftPipelineFromOptions(raw, plan30).draft.hook
    expect(a).toBe(b)
  })
})
import { describe, expect, it } from 'vitest'
import { FakeLlmAdapter } from '../src/modules/llm/fake-llm.adapter'
import { GeminiLlmAdapter } from '../src/modules/llm/gemini.adapter'
import { createLlmAdapter } from '../src/modules/llm/llm.factory'
import { parseScriptDraft } from '../src/modules/llm/llm-schema'

describe('LLM adapters', () => {
  it('uses Fake or Gemini and rejects unknown providers', () => {
    expect(createLlmAdapter('fake')).toBeInstanceOf(FakeLlmAdapter)
    expect(createLlmAdapter('gemini')).toBeInstanceOf(GeminiLlmAdapter)
    expect(() => createLlmAdapter('groq')).toThrow(/không hỗ trợ/i)
    expect(() => createLlmAdapter('openai')).toThrow(/không hỗ trợ/i)
  })

  it('Fake returns a valid Vietnamese draft without network', async () => {
    const raw = await new FakeLlmAdapter().generateDraft({ topic: 'câu mực đêm ven bờ', category: 'FISHING_TIPS' })
    expect(await new FakeLlmAdapter().suggestIdeas({ count: 2, existingTitles: [] })).toBeTruthy()
    const draft = parseScriptDraft(raw)
    expect(draft.title.toLowerCase()).toMatch(/câu/)
    expect(draft.scenes.every((scene) => scene.visualDescription.length > 0)).toBe(true)
  })

  it('fails Gemini without a key and does not call the network', async () => {
    const previous = process.env.GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY
    try {
      await expect(new GeminiLlmAdapter().generateDraft({ topic: 'câu mực đêm' })).rejects.toThrow(/GEMINI_API_KEY/)
    } finally {
      if (previous === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = previous
    }
  })

  it('blocks Gemini inside Vitest even if a key is present', async () => {
    const previous = process.env.GEMINI_API_KEY
    const allow = process.env.LLM_ALLOW_GEMINI
    process.env.GEMINI_API_KEY = 'test-not-a-real-key'
    delete process.env.LLM_ALLOW_GEMINI
    try {
      await expect(new GeminiLlmAdapter().generateDraft({ topic: 'câu mực đêm' })).rejects.toThrow(/automated tests/)
    } finally {
      if (previous === undefined) delete process.env.GEMINI_API_KEY
      else process.env.GEMINI_API_KEY = previous
      if (allow === undefined) delete process.env.LLM_ALLOW_GEMINI
      else process.env.LLM_ALLOW_GEMINI = allow
    }
  })
})

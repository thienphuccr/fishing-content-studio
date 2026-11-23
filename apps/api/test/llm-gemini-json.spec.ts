import { describe, expect, it } from 'vitest'
import {
  GeminiJsonParseError,
  parseGeminiDraftJsonText,
  stripGeminiJsonFence,
} from '../src/modules/llm/llm-gemini-json'
import { readLlmFailurePhase } from '../src/modules/llm/llm-error'

describe('parseGeminiDraftJsonText', () => {
  it('parses plain JSON', () => {
    const raw = parseGeminiDraftJsonText('{"title":"a","scenes":[]}')
    expect(raw).toEqual({ title: 'a', scenes: [] })
  })

  it('strips markdown fence', () => {
    const raw = parseGeminiDraftJsonText('```json\n{"hook":"x"}\n```')
    expect(raw).toEqual({ hook: 'x' })
  })

  it('throws GeminiJsonParseError with detail', () => {
    expect(() => parseGeminiDraftJsonText('{bad json')).toThrow(GeminiJsonParseError)
    try {
      parseGeminiDraftJsonText('not json at all')
    } catch (e) {
      expect(readLlmFailurePhase(e)).toBe('gemini_json_parse')
      expect(e).toBeInstanceOf(GeminiJsonParseError)
    }
  })
})

describe('stripGeminiJsonFence', () => {
  it('returns trimmed text when no fence', () => {
    expect(stripGeminiJsonFence('  {"a":1}  ')).toBe('{"a":1}')
  })
})
import { describe, expect, it } from 'vitest'
import { ideaScriptStatusLabel, ideaScriptViewPath } from './idea-script-link'

describe('idea-script-link', () => {
  it('labels script counts', () => {
    expect(ideaScriptStatusLabel(0)).toBeNull()
    expect(ideaScriptStatusLabel(1)).toBe('Đã có 1 kịch bản')
    expect(ideaScriptStatusLabel(3)).toBe('Đã có 3 kịch bản')
  })

  it('routes view actions', () => {
    expect(ideaScriptViewPath({ id: 'idea-1', scriptCount: 0 })).toBeNull()
    expect(ideaScriptViewPath({ id: 'idea-1', scriptCount: 1, linkedScriptId: 'script-a' })).toBe('/scripts/script-a')
    expect(ideaScriptViewPath({ id: 'idea-1', scriptCount: 2, linkedScriptId: null })).toBe('/scripts?ideaId=idea-1')
    expect(ideaScriptViewPath({ id: 'idea x', scriptCount: 2 })).toBe('/scripts?ideaId=idea%20x')
  })
})
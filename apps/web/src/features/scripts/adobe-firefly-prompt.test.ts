import { embedProductionLock } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { buildAdobeFireflyCoverPrompt, buildAdobeFireflyScenePrompt } from './adobe-firefly-prompt'

const lock = {
  version: 2,
  lockedAt: '2026-01-01T00:00:00Z',
  scriptTitle: 'FT #12 — Test',
  scenes: [
    {
      sceneOrder: 1,
      narration: 'n1',
      screenText: 'Chữ 1',
      visualDescription: 'Subject: cá\nAction: bơi',
      imagePromptEn: 'fish swimming',
      duration: 5,
    },
  ],
}

const intro = embedProductionLock('Intro', lock)

describe('buildAdobeFireflyScenePrompt', () => {
  it('requires production lock', () => {
    const r = buildAdobeFireflyScenePrompt({
      introduction: 'no lock',
      title: 'T',
      sceneOrder: 1,
      model: 'flare',
    })
    expect(r.ok).toBe(false)
  })

  it('includes model, 9:16 and no logo on scene', () => {
    const r = buildAdobeFireflyScenePrompt({
      introduction: intro,
      title: 'FT #12 — Test',
      sceneOrder: 1,
      model: 'sunburst',
    })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.text).toContain('Sunburst')
      expect(r.text).toContain('9:16')
      expect(r.text).toContain('không logo')
      expect(r.text).toContain('Chữ 1')
      expect(r.text).toContain('Production Lock v2')
    }
  })
})

describe('buildAdobeFireflyCoverPrompt', () => {
  it('includes cover logo note', () => {
    const r = buildAdobeFireflyCoverPrompt({
      introduction: intro,
      title: 'FT #12 — Test',
      model: 'flare',
    })
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.text).toContain('Flare')
      expect(r.text).toContain('logo-fish-and-tree')
    }
  })
})
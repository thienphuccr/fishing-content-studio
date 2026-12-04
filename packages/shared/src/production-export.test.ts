import { describe, expect, it } from 'vitest'
import { embedProductionLock, readProductionLock } from './production-lock'
import {
  assessOfficialProductionExport,
  buildOfficialProductionPack,
  computeProductionSnapshotHash,
} from './production-export'
import { runProductionPreflight } from './production-qa-preflight'

const intro = `VISUAL_BIBLE (giữ):
Bối cảnh: tàu câu biển
Thiết bị: Cần biển, máy ngang`

const goodScene = {
  sceneOrder: 1,
  narration: 'Quay tay đều có thể giữ căng dây.',
  screenText: 'Thu dây',
  visualDescription: 'Equipment: máy câu ngang',
  imagePromptEn: 'saltwater conventional overhead reel on boat rod, photorealistic',
  duration: 6,
}

function inputWithLock(scenes = [goodScene], patch?: Partial<typeof goodScene>) {
  const merged = scenes.map((s) => ({ ...s, ...patch }))
  const lock = {
    version: 1,
    lockedAt: '2026-01-01T00:00:00.000Z',
    scriptTitle: 'Test title',
    scenes: merged.map((s) => ({
      sceneOrder: s.sceneOrder,
      narration: s.narration,
      screenText: s.screenText,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      duration: s.duration,
    })),
  }
  const introduction = embedProductionLock(intro, lock)
  return { id: 'script-1', title: 'Test title', introduction, scenes: merged }
}

describe('production export v1.1', () => {
  it('rejects pack without lock', () => {
    const assessment = assessOfficialProductionExport({
      id: 'x',
      title: 'T',
      introduction: intro,
      scenes: [goodScene],
    })
    expect(assessment.allowed).toBe(false)
    expect(assessment.code).toBe('NO_LOCK')
  })

  it('rejects lock when BLOCKER present', () => {
    const report = runProductionPreflight({
      id: 'x',
      title: 'T',
      introduction: intro,
      scenes: [
        {
          ...goodScene,
          imagePromptEn: 'spinning reel on boat rod',
        },
      ],
    })
    expect(report.readyForProduction).toBe(false)
  })

  it('exports pack when lock valid', () => {
    const row = inputWithLock()
    const { response } = buildOfficialProductionPack(row, { episodeNumber: 11 })
    expect(response?.packText).toContain('PRODUCTION PACK')
    expect(response?.lockVersion).toBe(1)
    expect(response?.snapshotHash).toMatch(/^[0-9a-f]+$/)
    expect(response?.packText).toContain('Episode: Fishing Lab #11')
  })

  it('pack text stable for same snapshot', () => {
    const row = inputWithLock()
    const a = buildOfficialProductionPack(row)?.response?.packText
    const b = buildOfficialProductionPack(row)?.response?.packText
    expect(a).toBe(b)
  })

  it('detects drift on narration change', () => {
    const row = inputWithLock()
    const drifted = {
      ...row,
      scenes: [{ ...goodScene, narration: 'Khác hoàn toàn.' }],
    }
    const assessment = assessOfficialProductionExport(drifted)
    expect(assessment.allowed).toBe(false)
    expect(assessment.code).toBe('DRIFT')
  })

  it('detects drift on image prompt change', () => {
    const row = inputWithLock()
    const drifted = {
      ...row,
      scenes: [{ ...goodScene, imagePromptEn: 'totally different prompt en' }],
    }
    expect(assessOfficialProductionExport(drifted).code).toBe('DRIFT')
  })

  it('caption change does not drift lock', () => {
    const row = inputWithLock()
    const withCaption = { ...row, caption: 'New caption not in lock' }
    const assessment = assessOfficialProductionExport(withCaption)
    expect(assessment.allowed).toBe(true)
  })

  it('snapshot hash stable when lock version changes but scenes unchanged', () => {
    const scenes = inputWithLock().scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      narration: s.narration,
      screenText: s.screenText,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      duration: s.duration,
    }))
    const lock1 = readProductionLock(
      embedProductionLock(intro, {
        version: 1,
        lockedAt: '2026-01-01T00:00:00.000Z',
        scriptTitle: 'Test title',
        scenes,
      }),
    )!
    const lock2 = readProductionLock(
      embedProductionLock(intro, {
        version: 2,
        lockedAt: '2026-01-02T00:00:00.000Z',
        scriptTitle: 'Test title',
        scenes,
      }),
    )!
    expect(computeProductionSnapshotHash(lock1)).toBe(computeProductionSnapshotHash(lock2))
  })

  it('introduction lock block not part of snapshot scene hash', () => {
    const row = inputWithLock()
    const lock = readProductionLock(row.introduction)!
    expect(lock.version).toBe(1)
    expect(row.introduction).toContain('PRODUCTION_LOCK_V1')
    expect(assessOfficialProductionExport(row).snapshotHash).toBeTruthy()
  })
})
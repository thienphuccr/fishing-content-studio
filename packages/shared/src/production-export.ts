import { detectSceneContentConflicts, type ProductionQaSceneInput } from './scene-image-contract'
import {
  detectProductionLockDrift,
  readProductionLock,
  sceneSnapshotFingerprint,
  type ProductionLockSceneSnapshot,
  type ProductionLockV1,
} from './production-lock'
import { runProductionPreflight, type ProductionPreflightReport, type ProductionQaScriptInput } from './production-qa-preflight'
import { formatProductionPack, type ProductionPackFormatMeta } from './production-pack'

export type ProductionExportBlockCode = 'NO_LOCK' | 'DRIFT' | 'BLOCKER' | 'INVALID_LOCK'

export type ProductionExportAssessment = {
  allowed: boolean
  code?: ProductionExportBlockCode
  message?: string
  lock: ProductionLockV1 | null
  drift: Array<{ sceneOrder: number; field: string }>
  snapshotHash: string | null
  report: ProductionPreflightReport | null
  warnings: string[]
}

export type ProductionPackResponse = {
  scriptId: string
  lockVersion: number
  snapshotHash: string
  lockedAt: string
  readyForProduction: boolean
  packText: string
  warnings: string[]
  episodeNumber?: number
}

function djb2Hex(input: string): string {
  let hash = 5381
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function computeProductionSnapshotHash(lock: ProductionLockV1): string {
  const payload = JSON.stringify({
    title: lock.scriptTitle,
    primaryEnvironment: lock.primaryEnvironment ?? null,
    characterLockSummary: lock.characterLockSummary ?? null,
    scenes: [...lock.scenes]
      .sort((a, b) => a.sceneOrder - b.sceneOrder)
      .map((s) => sceneSnapshotFingerprint(s)),
  })
  return djb2Hex(payload)
}

export function mergeScriptScenesWithProductionLock<T extends ProductionQaSceneInput>(
  lock: ProductionLockV1,
  dbScenes: T[],
): T[] {
  return [...lock.scenes]
    .sort((a, b) => a.sceneOrder - b.sceneOrder)
    .map((snap) => {
      const base = dbScenes.find((s) => s.sceneOrder === snap.sceneOrder)
      if (!base) {
        throw new Error(`Thiếu cảnh ${snap.sceneOrder} so với Production Lock.`)
      }
      return {
        ...base,
        narration: snap.narration,
        screenText: snap.screenText,
        visualDescription: snap.visualDescription,
        imagePromptEn: snap.imagePromptEn,
        duration: snap.duration,
      }
    })
}

export function sceneRowsFromProductionLock(
  lock: ProductionLockV1,
  dbScenes?: ProductionQaSceneInput[],
): ProductionQaSceneInput[] {
  return [...lock.scenes]
    .sort((a, b) => a.sceneOrder - b.sceneOrder)
    .map((snap) => {
      const db = dbScenes?.find((s) => s.sceneOrder === snap.sceneOrder)
      return {
        sceneOrder: snap.sceneOrder,
        narration: snap.narration,
        screenText: snap.screenText,
        visualDescription: snap.visualDescription,
        imagePromptEn: snap.imagePromptEn,
        duration: snap.duration,
        generatedImageAssetId: db?.generatedImageAssetId ?? null,
      }
    })
}

export function buildLockedScriptInput(
  row: ProductionQaScriptInput & { hook?: string; caption?: string; hashtags?: string[] },
  lock: ProductionLockV1,
): ProductionQaScriptInput & { hook?: string; caption?: string; hashtags?: string[] } {
  return {
    ...row,
    title: lock.scriptTitle,
    scenes: sceneRowsFromProductionLock(lock, row.scenes),
  }
}

function currentSceneSnapshots(scenes: ProductionQaSceneInput[]): ProductionLockSceneSnapshot[] {
  return scenes.map((s) => ({
    sceneOrder: s.sceneOrder,
    narration: s.narration,
    screenText: s.screenText,
    visualDescription: s.visualDescription,
    imagePromptEn: s.imagePromptEn,
    duration: s.duration,
  }))
}

function preflightWithoutDriftNoise(input: ProductionQaScriptInput): ProductionPreflightReport {
  const report = runProductionPreflight(input)
  const findings = report.findings.filter((f) => f.code !== 'production_lock_drift')
  const blockerCount = findings.filter((f) => f.severity === 'BLOCKER').length
  const warningCount = findings.filter((f) => f.severity === 'WARNING').length
  return {
    ...report,
    findings,
    blockerCount,
    warningCount,
    readyForProduction: blockerCount === 0,
    productionLock: readProductionLock(input.introduction),
  }
}

export function assessOfficialProductionExport(
  input: ProductionQaScriptInput & { hook?: string; caption?: string; hashtags?: string[] },
): ProductionExportAssessment {
  const lock = readProductionLock(input.introduction)
  const warnings: string[] = []
  if (!lock) {
    return {
      allowed: false,
      code: 'NO_LOCK',
      message: 'Chưa khóa bản sản xuất — bấm Khóa bản sản xuất sau khi hết BLOCKER.',
      lock: null,
      drift: [],
      snapshotHash: null,
      report: runProductionPreflight(input),
      warnings,
    }
  }

  const drift = detectProductionLockDrift(lock, currentSceneSnapshots(input.scenes))
  if (drift.length > 0) {
    return {
      allowed: false,
      code: 'DRIFT',
      message: 'Kịch bản đã thay đổi sau khi khóa — khóa lại (phiên bản mới) trước khi xuất Production Pack.',
      lock,
      drift,
      snapshotHash: computeProductionSnapshotHash(lock),
      report: runProductionPreflight(input),
      warnings,
    }
  }

  const lockedInput = buildLockedScriptInput(input, lock)
  const report = preflightWithoutDriftNoise(lockedInput)
  for (const f of report.findings) {
    if (f.severity === 'WARNING' || f.severity === 'SUGGESTION') {
      warnings.push(f.message)
    }
  }

  if (!report.readyForProduction) {
    const blockerMsg = report.findings.find((f) => f.severity === 'BLOCKER')?.message
    return {
      allowed: false,
      code: 'BLOCKER',
      message: blockerMsg ?? 'Preflight còn BLOCKER — sửa trước khi xuất bản chính thức.',
      lock,
      drift: [],
      snapshotHash: computeProductionSnapshotHash(lock),
      report,
      warnings,
    }
  }

  const contentConflicts = detectSceneContentConflicts(lockedInput.scenes)
  const contentBlockers = contentConflicts.filter((c) => c.severity === 'BLOCKER')
  if (contentBlockers.length > 0) {
    const message = contentBlockers
      .map((c) => `Cảnh ${c.sceneOrder}: ${c.message}`)
      .join(' ')
    return {
      allowed: false,
      code: 'BLOCKER',
      message,
      lock,
      drift: [],
      snapshotHash: computeProductionSnapshotHash(lock),
      report,
      warnings,
    }
  }
  for (const c of contentConflicts.filter((x) => x.severity === 'WARNING')) {
    warnings.push(`Cảnh ${c.sceneOrder}: ${c.message}`)
  }

  return {
    allowed: true,
    lock,
    drift: [],
    snapshotHash: computeProductionSnapshotHash(lock),
    report,
    warnings,
  }
}

export function buildOfficialProductionPack(
  input: ProductionQaScriptInput & { hook?: string; caption?: string; hashtags?: string[] },
  meta?: Pick<ProductionPackFormatMeta, 'episodeNumber' | 'hasTiktokCover'>,
): { assessment: ProductionExportAssessment; response?: ProductionPackResponse } {
  const assessment = assessOfficialProductionExport(input)
  if (!assessment.allowed || !assessment.lock || !assessment.snapshotHash || !assessment.report) {
    return { assessment }
  }
  const lockedInput = buildLockedScriptInput(input, assessment.lock)
  const packMeta: ProductionPackFormatMeta = {
    episodeNumber: meta?.episodeNumber,
    lockVersion: assessment.lock.version,
    snapshotHash: assessment.snapshotHash,
    lockedAt: assessment.lock.lockedAt,
    hasTiktokCover: meta?.hasTiktokCover,
  }
  const packText = formatProductionPack(lockedInput, assessment.report, packMeta)
  return {
    assessment,
    response: {
      scriptId: input.id,
      lockVersion: assessment.lock.version,
      snapshotHash: assessment.snapshotHash,
      lockedAt: assessment.lock.lockedAt,
      readyForProduction: assessment.report.readyForProduction,
      packText,
      warnings: assessment.warnings,
      episodeNumber: meta?.episodeNumber,
    },
  }
}

export type ProductionQaUiState =
  | 'unchecked'
  | 'needs_fix'
  | 'ready_to_lock'
  | 'locked'
  | 'drift'

export function deriveProductionQaUiState(
  report: ProductionPreflightReport | undefined,
  isLoading: boolean,
): ProductionQaUiState {
  if (isLoading || !report) return 'unchecked'
  const drift = report.findings.some((f) => f.code === 'production_lock_drift')
  if (report.productionLock && drift) return 'drift'
  if (report.productionLock && report.readyForProduction) return 'locked'
  if (report.blockerCount > 0) return 'needs_fix'
  return 'ready_to_lock'
}
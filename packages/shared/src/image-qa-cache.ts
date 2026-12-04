import type { SceneImageContract } from './scene-image-contract'
import { IMAGE_QA_POLICY_VERSION } from './image-qa'

/** Fingerprint contract đã khóa — cache không dùng khi contract đổi. */
export function sceneContractFingerprint(contract: SceneImageContract): string {
  const payload = JSON.stringify({
    scene: contract.sceneNumber,
    narration: contract.narration.trim(),
    screenText: contract.screenText.trim(),
    imagePromptEn: contract.imagePromptEn.trim(),
    mustShow: contract.mustShow,
    mustNotShow: contract.mustNotShow,
    equipment: contract.equipmentLock,
    environment: contract.environmentLock,
    character: contract.characterLock,
  })
  return stableHash(payload)
}

export function coverContractFingerprint(title: string): string {
  return stableHash(JSON.stringify({ title: title.trim(), kind: 'COVER' }))
}

export type ReferencePackHashes = {
  logoContentHash: string | null
  hasLogoBinary: boolean
}

export function referencePackFingerprint(refs: ReferencePackHashes): string {
  return stableHash(JSON.stringify(refs))
}

export type ImageQaCacheLookup = {
  assetContentHash: string
  snapshotHash: string
  qaPolicyVersion: string
  modelId: string
  contractFingerprint: string
  referencePackHash: string
}

export function imageQaCacheKeyMatches(
  stored: {
    assetContentHash: string
    snapshotHash: string
    qaPolicyVersion: string
    modelId: string
    contractFingerprint?: string | null
    referencePackHash?: string | null
  },
  expected: ImageQaCacheLookup,
): boolean {
  return (
    stored.assetContentHash === expected.assetContentHash &&
    stored.snapshotHash === expected.snapshotHash &&
    stored.qaPolicyVersion === expected.qaPolicyVersion &&
    stored.modelId === expected.modelId &&
    (stored.contractFingerprint ?? '') === expected.contractFingerprint &&
    (stored.referencePackHash ?? '') === expected.referencePackHash
  )
}

function stableHash(input: string): string {
  let hash = 5381
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export { IMAGE_QA_POLICY_VERSION }
import type { SceneImageContract } from './scene-image-contract'
import { productionLogoNote, productionSceneBrandingNote } from './content-brand'
import type { ImageQaFinding } from './image-qa'
import { visualConsistencyV2CoverCopy } from './visual-consistency-v2'

/** Thứ tự ưu tiên Production QA V1.3 — dùng cho prompt tạo/sửa ảnh. */
export type CompiledProductionPrompt = {
  sections: string[]
  text: string
}

export type CompileScenePromptInput = {
  lockVersion: number
  snapshotHash: string
  contract: SceneImageContract
  episodeNumber?: number
  learnedRules?: string[]
  referenceAttachNote?: string
}

export function compileLockedSceneImagePrompt(input: CompileScenePromptInput): CompiledProductionPrompt {
  const sections = [
    `Production Lock v${input.lockVersion} · snapshot ${input.snapshotHash}`,
    `1. Scene ${input.contract.sceneNumber} — narration (TTS only, not on image): ${input.contract.narration}`,
    `2. Must show: ${input.contract.mustShow.join(' | ') || '(sceneVisual)'}`,
    `3. Equipment lock: ${input.contract.equipmentLock.join(' | ') || '(none)'}`,
    `4. Exact screen text: ${input.contract.screenText}`,
    `5. Environment: ${input.contract.environmentLock}`,
    `6. Character: ${input.contract.characterLock}`,
    `7. Branding: ${productionSceneBrandingNote(input.episodeNumber)}`,
    `8. Style: photorealistic 9:16, single frame, no collage`,
    `9. Avoid: ${input.contract.mustNotShow.join(' | ') || '(contract Avoid)'}`,
    `Image prompt EN (reference only): ${input.contract.imagePromptEn}`,
  ]
  if (input.learnedRules?.length) {
    sections.push(`Confirmed rules (script/video scope): ${input.learnedRules.join(' · ')}`)
  }
  if (input.referenceAttachNote) {
    sections.push(input.referenceAttachNote)
  }
  return { sections, text: sections.join('\n') }
}

export function compileLockedCoverPrompt(input: {
  lockVersion: number
  title: string
  episodeNumber?: number
  referenceAttachNote?: string
}): CompiledProductionPrompt {
  const sections = [
    `Production Lock v${input.lockVersion}`,
    `1. Cover — exact title center: ${input.title}`,
    `2. ${visualConsistencyV2CoverCopy(input.episodeNumber).split('\n')[0]}`,
    `3. No scene numbers`,
    `4. Branding: ${productionLogoNote(input.episodeNumber)}`,
    `5. Avoid inventing specs not in script`,
  ]
  if (input.referenceAttachNote) sections.push(input.referenceAttachNote)
  return { sections, text: sections.join('\n') }
}

export function selectFindingsForCorrection(
  findings: ImageQaFinding[],
  selectedIndices?: number[],
): ImageQaFinding[] {
  if (selectedIndices != null && selectedIndices.length > 0) {
    return findings.filter((_, i) => selectedIndices.includes(i))
  }
  return findings.filter((f) => f.severity === 'BLOCKER' || (f.severity === 'WARNING' && f.evidence.trim().length > 0))
}

export function compileCorrectionPromptBlock(
  contract: SceneImageContract | undefined,
  coverTitle: string | undefined,
  fixes: ImageQaFinding[],
  lockVersion: number,
): string {
  const keep: string[] = [
    '=== GIỮ NGUYÊN PHẦN ĐANG ĐÚNG ===',
    '- Không thay đổi toàn bộ bố cục nếu không nằm trong lỗi cần sửa.',
    '- Không sửa scene/cover khác.',
    '- Không thêm thông số ngoài contract.',
  ]
  if (contract) {
    keep.push(
      `Narration: ${contract.narration}`,
      `Exact screen text: ${contract.screenText}`,
      `Equipment: ${contract.equipmentLock.join(' | ') || 'theo contract'}`,
      `Environment: ${contract.environmentLock}`,
    )
  } else if (coverTitle) {
    keep.push(`Cover title: ${coverTitle}`)
  }
  keep.push(`Production Lock v${lockVersion}`)
  const fixLines = fixes.map((f) => `- [${f.category}] ${f.reason}${f.suggestedCorrection ? ` → ${f.suggestedCorrection}` : ''}`)
  return [...keep, '', '=== CHỈ SỬA ===', ...fixLines].join('\n')
}
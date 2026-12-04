import { formatEpisodeLabel, productionCoverDisplayTitle, resolveContentBrand } from './content-brand'
import type { SceneImageContract } from './scene-image-contract'
import { compileCorrectionPromptBlock, selectFindingsForCorrection } from './production-prompt-compiler'
import { visualConsistencyV2CoverCopy } from './visual-consistency-v2'

export const IMAGE_QA_POLICY_VERSION = 'image-qa-v1'

export const IMAGE_QA_CATEGORIES = [
  'CONTENT',
  'EQUIPMENT',
  'TEXT',
  'ENVIRONMENT',
  'CHARACTER',
  'BRANDING',
  'TECHNICAL',
] as const

export type ImageQaCategory = (typeof IMAGE_QA_CATEGORIES)[number]

export const IMAGE_QA_FINDING_SEVERITIES = ['BLOCKER', 'WARNING', 'SUGGESTION'] as const
export type ImageQaFindingSeverity = (typeof IMAGE_QA_FINDING_SEVERITIES)[number]

export type ImageQaFinding = {
  category: ImageQaCategory
  severity: ImageQaFindingSeverity
  expected: string
  observed: string
  reason: string
  evidence: string
  suggestedCorrection: string
}

export type ImageQaModelResponse = {
  status?: string
  summary: string
  findings: ImageQaFinding[]
  unverifiableChecks: string[]
}

export type ImageQaResolvedStatus = 'PASS' | 'REVIEW' | 'FAIL'

export type ImageQaAssetKind = 'COVER' | 'SCENE'

export type ImageQaUserApproval = 'PENDING' | 'APPROVED' | 'NEEDS_FIX' | 'OVERRIDE_FAIL'

export const IMAGE_QA_RUN_STATUSES = ['PASS', 'REVIEW', 'FAIL', 'STALE', 'ERROR', 'UNCHECKED'] as const
export type ImageQaRunStatus = (typeof IMAGE_QA_RUN_STATUSES)[number]

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function asString(v: unknown, max = 2000): string {
  if (typeof v !== 'string') return ''
  return v.trim().slice(0, max)
}

function parseFinding(raw: unknown): ImageQaFinding | null {
  if (!isRecord(raw)) return null
  const category = asString(raw.category, 40).toUpperCase()
  if (!IMAGE_QA_CATEGORIES.includes(category as ImageQaCategory)) return null
  const severity = asString(raw.severity, 24).toUpperCase()
  if (!IMAGE_QA_FINDING_SEVERITIES.includes(severity as ImageQaFindingSeverity)) return null
  return {
    category: category as ImageQaCategory,
    severity: severity as ImageQaFindingSeverity,
    expected: asString(raw.expected, 800),
    observed: asString(raw.observed, 800),
    reason: asString(raw.reason, 800),
    evidence: asString(raw.evidence, 800),
    suggestedCorrection: asString(raw.suggestedCorrection, 800),
  }
}

/** Parse Gemini JSON — không tin status từ model. */
export function parseImageQaModelJson(text: string): ImageQaModelResponse | null {
  const trimmed = text.trim().replace(/^```json\s*/i, '').replace(/\s*```$/, '')
  try {
    const parsed = JSON.parse(trimmed) as unknown
    if (!isRecord(parsed)) return null
    const findingsRaw = Array.isArray(parsed.findings) ? parsed.findings : []
    const findings = findingsRaw.map(parseFinding).filter(Boolean) as ImageQaFinding[]
    const unverifiable = Array.isArray(parsed.unverifiableChecks)
      ? parsed.unverifiableChecks.map((u) => asString(u, 500)).filter(Boolean)
      : []
    return {
      status: asString(parsed.status, 16),
      summary: asString(parsed.summary, 1200) || 'Không có tóm tắt.',
      findings,
      unverifiableChecks: unverifiable,
    }
  } catch {
    return null
  }
}

export function resolveImageQaStatus(
  findings: ImageQaFinding[],
  unverifiableChecks: string[],
): ImageQaResolvedStatus {
  const blockers = findings.filter((f) => f.severity === 'BLOCKER' && f.evidence.trim().length > 0)
  if (blockers.length > 0) return 'FAIL'
  const warnings = findings.filter((f) => f.severity === 'WARNING')
  if (warnings.length > 0 || unverifiableChecks.length > 0) return 'REVIEW'
  return 'PASS'
}

export type ImageQaPromptContext = {
  assetKind: ImageQaAssetKind
  episodeNumber?: number
  scriptId: string
  lockVersion: number
  snapshotHash: string
  title: string
  sceneNumber?: number
  contract?: SceneImageContract
  coverTitle?: string
  environmentLock?: string
  characterLockSummary?: string[]
  visualBibleBlock?: string
  hasLogoReference: boolean
  hasCharacterReference: boolean
  /** Rule từ feedback đã xác nhận — chỉ script/video này. */
  learnedRules?: string[]
}

export function buildImageQaVisionSystemInstruction(episodeNumber?: number | null): string {
  const channel = resolveContentBrand(episodeNumber).channelName
  return `Bạn là trợ lý QA ảnh sản xuất ${channel}. Chỉ đánh giá theo contract đã khóa.

Nguyên tắc giảm false positive:
- Không FAIL vì góc máy, ánh sáng, bố cục đẹp khác, chi tiết phụ không trong contract.
- Không suy đoán thông số không nhìn thấy (chì, PE, drag…) — ghi vào unverifiableChecks.
- Máy ngang = conventional overhead reel; máy đứng = spinning reel — chỉ FAIL khi nhìn thấy rõ mâu thuẫn.
- Không thêm kiến thức câu cá ngoài contract.
- CONTENT: FAIL BLOCKER khi chủ thể/hành động rõ là cảnh khác hoặc lệch mustShow contract.
- TEXT: exact screenText/cover title — FAIL khi sai hoặc khi đoạn chữ dài khớp/paraphrase narration (narration chỉ TTS, không trên ảnh).
- Chữ: không FAIL vì dấu câu/xuống dòng nếu nội dung đúng.
- Chữ không đọc được → WARNING TEXT, không FAIL tuyệt đối.
- BRANDING cover: logo góc trên trái — chỉ FAIL thiếu/sai logo khi có ảnh logo reference đính kèm.
- BRANDING scene: không yêu cầu logo; không FAIL/WARNING vì thiếu logo, logo AI hay logo góc trên trái trên ảnh cảnh (logo chỉ trên cover.png).
- Nhân vật: chỉ so sánh chi tiết khi có ảnh reference; nếu không có → unverifiableChecks.
- severity BLOCKER chỉ khi vi phạm contract quan trọng và evidence mô tả quan sát cụ thể trong ảnh.
- SUGGESTION không làm ảnh FAIL.

Trả JSON đúng schema: summary, findings[], unverifiableChecks[] (không cần field status).`
}

export function buildImageQaVisionUserPrompt(ctx: ImageQaPromptContext): string {
  const lines: string[] = [
    `Script ID: ${ctx.scriptId}`,
    ctx.episodeNumber != null ? formatEpisodeLabel(ctx.episodeNumber) : null,
    `Production Lock v${ctx.lockVersion} · snapshot ${ctx.snapshotHash}`,
    `Asset: ${ctx.assetKind === 'COVER' ? 'COVER (cover.png)' : `SCENE ${ctx.sceneNumber ?? '?'}`}`,
    '',
    ctx.visualBibleBlock ? `=== VISUAL BIBLE ===\n${ctx.visualBibleBlock}\n` : '',
    ctx.environmentLock ? `Environment lock: ${ctx.environmentLock}` : '',
    ctx.characterLockSummary?.length ? `Character lock: ${ctx.characterLockSummary.join(' · ')}` : '',
    '',
  ].filter(Boolean) as string[]

  if (ctx.assetKind === 'COVER') {
    lines.push('=== COVER CONTRACT ===', visualConsistencyV2CoverCopy(ctx.episodeNumber))
    lines.push(`Exact cover title (center): ${productionCoverDisplayTitle(ctx.coverTitle ?? ctx.title)}`)
    lines.push('Must not: scene numbers, arbitrary extra specs.')
  } else if (ctx.contract) {
    lines.push(`=== SCENE ${ctx.contract.sceneNumber} CONTRACT ===`)
    lines.push(`Narration (TTS only — must NOT appear as on-image text): ${ctx.contract.narration}`)
    lines.push(`Exact on-image text (screenText only): ${ctx.contract.screenText}`)
    lines.push(`Must show: ${ctx.contract.mustShow.join(' | ') || '(scene visual)'}`)
    lines.push(`Must not show: ${ctx.contract.mustNotShow.join(' | ') || '(avoid)'}`)
    lines.push(`Equipment lock: ${ctx.contract.equipmentLock.join(' | ') || '(none)'}`)
    lines.push(`Environment lock: ${ctx.contract.environmentLock}`)
    lines.push(`Character lock: ${ctx.contract.characterLock}`)
    lines.push(`Image prompt (reference): ${ctx.contract.imagePromptEn}`)
    lines.push(`Acceptance: ${ctx.contract.qaCriteria.join(' ')}`)
  }

  if (ctx.learnedRules?.length) {
    lines.push('', '=== CONFIRMED QA RULES (video scope) ===', ...ctx.learnedRules.map((r) => `- ${r}`))
  }

  lines.push(
    '',
    'Reference attachments:',
    ctx.assetKind === 'COVER'
      ? ctx.hasLogoReference
        ? `- Logo gốc ${resolveContentBrand(ctx.episodeNumber).channelName} (ảnh đính kèm) — so BRANDING cover.`
        : '- Logo cover: chỉ mô tả text — không khẳng định pixel-perfect.'
      : '- Ảnh cảnh: không kiểm tra logo; thiếu logo không phải lỗi.',
    ctx.hasCharacterReference
      ? '- Character reference nếu có.'
      : '- Không có character reference — không khẳng định nhận diện tuyệt đối.',
    '',
    'Đánh giá ảnh đính kèm theo các nhóm CONTENT, EQUIPMENT, TEXT, ENVIRONMENT, CHARACTER, BRANDING, TECHNICAL.',
  )
  return lines.join('\n')
}

export function buildImageQaFixPrompt(input: {
  episodeNumber?: number
  sceneNumber?: number
  lockVersion: number
  assetKind: ImageQaAssetKind
  findings: ImageQaFinding[]
  contract?: SceneImageContract
  coverTitle?: string
  selectedFindingIndices?: number[]
}): string {
  const picks = selectFindingsForCorrection(input.findings, input.selectedFindingIndices)

  const brand = resolveContentBrand(input.episodeNumber)
  const head = [
    `=== ${brand.channelName.toUpperCase()} — SỬA ẢNH (không đổi kịch bản) ===`,
    input.episodeNumber != null ? formatEpisodeLabel(input.episodeNumber) : '',
    input.sceneNumber != null ? `Scene: ${String(input.sceneNumber).padStart(2, '0')}` : 'Scene: COVER',
    'Đính kèm: ảnh hiện tại cần sửa.',
    compileCorrectionPromptBlock(input.contract, input.coverTitle, picks, input.lockVersion),
    input.assetKind === 'COVER'
      ? `- Giữ logo và branding ${brand.channelName} trên cover.`
      : `- Ảnh cảnh: không thêm logo; giữ số cảnh, screenText và typography ${brand.channelName}.`,
    '- Không tự regenerate toàn bộ video.',
  ]

  return head.filter(Boolean).join('\n').trimEnd() + '\n'
}
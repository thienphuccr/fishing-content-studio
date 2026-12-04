import {
  embedEnvironmentPlan,
  parseVisualBibleFromIntroduction,
  normalizeEnvironmentPlan,
  planVisualEnvironment,
  readEnvironmentPlan,
  stripEnvironmentPlan,
  environmentDescriptionConflictsPrimary,
  sceneHasRenderAsset,
  sceneUsesVideoForRender,
  type EnvironmentPlan,
  type EnvironmentPlanInput,
} from '@fcs/shared'
import type { Prisma } from '@prisma/client'

type SceneRow = {
  id: string
  sceneOrder: number
  narration: string
  visualDescription: string
  imagePromptEn: string
  duration?: number
  renderMediaKind?: 'IMAGE' | 'VIDEO'
  generatedImageAssetId?: string | null
  footageAssetId?: string | null
  footage?: { id: string; durationMs?: number } | null
}

/** Cảnh render bằng MP4 hợp lệ — không yêu cầu đồng bộ image prompt bối cảnh. */
export function sceneSkipsImagePromptEnvironmentSync(scene: SceneRow): boolean {
  if (!sceneUsesVideoForRender(scene)) return false
  return sceneHasRenderAsset({
    sceneOrder: scene.sceneOrder,
    duration: scene.duration ?? 1,
    renderMediaKind: scene.renderMediaKind,
    footageAssetId: scene.footageAssetId,
    footage: scene.footage,
    generatedImageAssetId: scene.generatedImageAssetId ?? null,
    generatedImage: null,
  })
}

type ScriptRow = {
  id: string
  title: string
  hook: string
  introduction: string
  scenes: SceneRow[]
}

export const ENVIRONMENT_PROMPT_MARKER = /Environment(?: lock)?:/i

const APPLY_ERROR_START = '---ENVIRONMENT_APPLY_ERROR---'
const APPLY_ERROR_END = '---END_ENVIRONMENT_APPLY_ERROR---'

export function stripEnvironmentApplyError(introduction: string): string {
  const start = introduction.indexOf(APPLY_ERROR_START)
  if (start < 0) return introduction
  const end = introduction.indexOf(APPLY_ERROR_END)
  if (end < 0) return introduction.slice(0, start).trim()
  return `${introduction.slice(0, start)}${introduction.slice(end + APPLY_ERROR_END.length)}`.trim()
}

export function embedEnvironmentApplyError(introduction: string, message: string): string {
  const cleaned = stripEnvironmentApplyError(stripEnvironmentPlan(introduction)).trim()
  const block = `${APPLY_ERROR_START}\n${message.trim()}\n${APPLY_ERROR_END}`
  return cleaned ? `${cleaned}\n\n${block}` : block
}

/** Giữ ENVIRONMENT_PLAN / lock đã nhúng — chỉ gắn lại khối apply error. */
export function reattachEnvironmentApplyError(introduction: string, message: string): string {
  const cleaned = stripEnvironmentApplyError(introduction).trim()
  const block = `${APPLY_ERROR_START}\n${message.trim()}\n${APPLY_ERROR_END}`
  return cleaned ? `${cleaned}\n\n${block}` : block
}

export function readEnvironmentApplyError(introduction: string): string | null {
  const start = introduction.indexOf(APPLY_ERROR_START)
  const end = introduction.indexOf(APPLY_ERROR_END)
  if (start < 0 || end < 0 || end <= start) return null
  const msg = introduction.slice(start + APPLY_ERROR_START.length, end).trim()
  return msg || null
}

export function formatVisualBibleSettingLine(plan: EnvironmentPlan): string {
  return `${plan.primaryEnvironment} (${plan.environmentDescription})`
}

/** Cập nhật dòng Bối cảnh trong VISUAL_BIBLE theo plan — giữ nguyên chủ thể/trang phục/thiết bị. */
export function reconcileVisualBibleSettingOnly(introduction: string, plan: EnvironmentPlan): string {
  const expected = formatVisualBibleSettingLine(plan)
  const lines = introduction.split('\n')
  let touched = false
  const next = lines.map((line) => {
    const trimmed = line.trim()
    if (!trimmed.startsWith('Bối cảnh:')) return line
    const current = trimmed.slice('Bối cảnh:'.length).trim()
    if (current.toLowerCase() === expected.toLowerCase()) return line
    touched = true
    return `Bối cảnh: ${expected}`
  })
  return touched ? next.join('\n') : introduction
}

export function buildEnvironmentPlanInput(
  row: ScriptRow,
  recentPrimaryEnvironments: string[],
  manual?: EnvironmentPlanInput['manual'],
  options?: { ignoreStoredManual?: boolean },
): EnvironmentPlanInput {
  const stored = readEnvironmentPlan(row.introduction)
  const bible = parseVisualBibleFromIntroduction(row.introduction)
  return {
    title: row.title,
    hook: row.hook,
    visualBibleSetting: bible?.setting ?? null,
    narrations: row.scenes.map((scene) => scene.narration),
    scenes: row.scenes.map((scene) => ({
      sceneOrder: scene.sceneOrder,
      narration: scene.narration,
      visualDescription: scene.visualDescription,
      imagePromptEn: scene.imagePromptEn,
    })),
    recentPrimaryEnvironments,
    manual:
      manual ??
      (!options?.ignoreStoredManual && stored?.environmentMode === 'MANUAL'
        ? {
            primaryEnvironment: stored.primaryEnvironment,
            environmentDescription: stored.environmentDescription,
          }
        : undefined),
  }
}

export function detectVisualBibleEnvironmentConflict(
  introduction: string,
  plan: EnvironmentPlan,
): string | null {
  const bible = parseVisualBibleFromIntroduction(introduction)
  const setting = bible?.setting?.trim()
  if (!setting) return null
  const primary = plan.primaryEnvironment.toLowerCase()
  const settingL = setting.toLowerCase()
  const seaPrimary = /biển|tàu|khơi|boong/.test(primary)
  const lakePrimary = /hồ|ao nước ngọt/.test(primary)
  const riverPrimary = /sông|suối/.test(primary)
  const farmPrimary = /ao nuôi/.test(primary)
  const benchPrimary = /bàn thiết bị|bảo dưỡng|bàn thao tác|thao tác trung tính/.test(primary)
  const seaBible = /biển|tàu|khơi|cảng/.test(settingL)
  const lakeBible = /hồ|ven hồ/.test(settingL)
  const farmBible = /ao nuôi|nuôi cá|bờ ao/.test(settingL)
  const riverBible = /sông|suối|bờ sông/.test(settingL)
  const benchBible = /bàn thao tác|trên bàn|trong nhà.*bàn/.test(settingL)
  const siteBible = seaBible || lakeBible || farmBible || riverBible
  if (seaPrimary && (lakeBible || farmBible) && !seaBible) {
    return `VISUAL_BIBLE ghi «${setting}» nhưng bối cảnh áp dụng là «${plan.primaryEnvironment}».`
  }
  if (lakePrimary && seaBible && !lakeBible && !farmBible) {
    return `VISUAL_BIBLE ghi «${setting}» nhưng bối cảnh áp dụng là «${plan.primaryEnvironment}».`
  }
  if (farmPrimary && seaBible && !farmBible) {
    return `VISUAL_BIBLE ghi «${setting}» nhưng bối cảnh áp dụng là «${plan.primaryEnvironment}».`
  }
  if (riverPrimary && seaBible && !riverBible) {
    return `VISUAL_BIBLE ghi «${setting}» nhưng bối cảnh áp dụng là «${plan.primaryEnvironment}».`
  }
  if (benchPrimary && siteBible && !benchBible) {
    return `VISUAL_BIBLE ghi «${setting}» nhưng bối cảnh áp dụng là «${plan.primaryEnvironment}».`
  }
  if (farmBible && benchPrimary) {
    return `VISUAL_BIBLE ghi «${setting}» nhưng bối cảnh áp dụng là «${plan.primaryEnvironment}».`
  }
  return null
}

const CONSISTENCY_PHRASE =
  /\s*Keep (?:person, clothes, tackle, time of day and light consistent\.?|the same person, clothes, tackle, time of day and light[^.]*\.?)/gi

export function stripEnvironmentClauseFromPrompt(prompt: string): string {
  let base = prompt.trim()
  while (/\sEnvironment(?: lock)?:/i.test(base)) {
    const envIdx = base.search(/\sEnvironment(?: lock)?:/i)
    base = base.slice(0, envIdx).trim()
  }
  for (;;) {
    const stripped = base.replace(CONSISTENCY_PHRASE, ' ').replace(/\s+/g, ' ').trim()
    if (stripped === base) break
    base = stripped
  }
  return base.replace(/(?:\s*\.)+\s*$/g, '').replace(/\s{2,}/g, ' ').trim()
}

export function composeImagePromptWithEnvironment(base: string, note: string): string {
  const cleaned = stripEnvironmentClauseFromPrompt(base)
  if (!cleaned) return note.trim()
  return `${cleaned} ${note}`.replace(/\s+/g, ' ').replace(/\s+\./g, '.').replace(/\.{2,}/g, '.').trim()
}

export function environmentNoteForScene(plan: EnvironmentPlan, sceneOrder: number): string {
  const assignment = plan.sceneEnvironmentAssignments.find((item) => item.sceneOrder === sceneOrder)
  const place = assignment?.environment ?? plan.primaryEnvironment
  return `Environment: ${place}. ${plan.environmentDescription} Keep person, clothes, tackle, time of day and light consistent.`
}

export function scenePromptSyncedWithPlan(prompt: string, plan: EnvironmentPlan, sceneOrder: number): boolean {
  if (!ENVIRONMENT_PROMPT_MARKER.test(prompt)) return false
  const assignment = plan.sceneEnvironmentAssignments.find((item) => item.sceneOrder === sceneOrder)
  const place = assignment?.environment ?? plan.primaryEnvironment
  if (prompt.includes(place)) return true
  if (prompt.includes(plan.primaryEnvironment)) return true
  const marker = prompt.match(/Environment(?: lock)?:\s*([^.]+)/i)
  return Boolean(marker?.[1]?.trim())
}

export function countPromptsSynced(scenes: SceneRow[], plan: EnvironmentPlan): { synced: number; total: number } {
  const imagePromptScenes = scenes.filter(
    (s) => !sceneSkipsImagePromptEnvironmentSync(s) && s.imagePromptEn.trim().length > 0,
  )
  const total = imagePromptScenes.length
  const synced = imagePromptScenes.filter((s) =>
    scenePromptSyncedWithPlan(s.imagePromptEn, plan, s.sceneOrder),
  ).length
  return { synced, total }
}

export type EnvironmentApplyStatus = 'applied' | 'pending' | 'processing' | 'needs_review' | 'error'

export function deriveEnvironmentApplyStatus(input: {
  stored: boolean
  promptsSynced: boolean
  conflict: string | null
  confidence: EnvironmentPlan['confidence']
  lastError?: string | null
}): EnvironmentApplyStatus {
  if (input.lastError) return 'error'
  if (!input.stored) return 'pending'
  if (input.conflict) return 'needs_review'
  if (!input.promptsSynced) return 'needs_review'
  if (input.confidence === 'low') return 'needs_review'
  return 'applied'
}

export async function persistEnvironmentPlanAndSyncPrompts(
  tx: Prisma.TransactionClient,
  row: ScriptRow,
  plan: EnvironmentPlan,
  options?: { skipPromptUpdate?: boolean },
): Promise<{ promptsUpdated: number; introduction: string }> {
  const normalizedPlan = normalizeEnvironmentPlan(plan)
  let body = stripEnvironmentApplyError(stripEnvironmentPlan(row.introduction))
  body = reconcileVisualBibleSettingOnly(body, normalizedPlan)
  const introduction = stripEnvironmentApplyError(embedEnvironmentPlan(body, normalizedPlan))
  await tx.script.update({
    where: { id: row.id },
    data: { introduction },
  })
  let promptsUpdated = 0
  if (options?.skipPromptUpdate) {
    return { promptsUpdated: 0, introduction }
  }
  for (const scene of row.scenes) {
    const rawSource = scene.imagePromptEn.trim() || scene.visualDescription.trim()
    if (!rawSource) continue
    const note = environmentNoteForScene(normalizedPlan, scene.sceneOrder)
    const imagePromptEn = composeImagePromptWithEnvironment(rawSource, note)
    if (!imagePromptEn.trim()) continue
    if (imagePromptEn === scene.imagePromptEn) continue
    await tx.scriptScene.update({
      where: { id: scene.id },
      data: { imagePromptEn },
    })
    promptsUpdated += 1
  }
  return { promptsUpdated, introduction }
}

export async function autoApplyEnvironmentPlan(
  tx: Prisma.TransactionClient,
  row: ScriptRow,
  recentPrimaryEnvironments: string[],
  options?: { forceAuto?: boolean },
): Promise<{ plan: EnvironmentPlan; promptsUpdated: number }> {
  const stored = readEnvironmentPlan(row.introduction)
  if (!options?.forceAuto && stored?.environmentMode === 'MANUAL') {
    return { plan: stored, promptsUpdated: 0 }
  }
  const input = buildEnvironmentPlanInput(row, recentPrimaryEnvironments, undefined, {
    ignoreStoredManual: options?.forceAuto,
  })
  const plan = planVisualEnvironment(input)
  const { promptsUpdated } = await persistEnvironmentPlanAndSyncPrompts(tx, row, plan)
  return { plan, promptsUpdated }
}

export async function safeAutoApplyEnvironmentPlan(
  tx: Prisma.TransactionClient,
  row: ScriptRow,
  recentPrimaryEnvironments: string[],
  options?: { forceAuto?: boolean },
): Promise<{ ok: true; plan: EnvironmentPlan; promptsUpdated: number } | { ok: false; error: string }> {
  try {
    const result = await autoApplyEnvironmentPlan(tx, row, recentPrimaryEnvironments, options)
    return { ok: true, ...result }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Không áp dụng được bối cảnh tự động.'
    await tx.script.update({
      where: { id: row.id },
      data: { introduction: embedEnvironmentApplyError(row.introduction, message) },
    })
    return { ok: false, error: message }
  }
}
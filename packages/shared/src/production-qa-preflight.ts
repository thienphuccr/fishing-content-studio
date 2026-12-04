import { parseEpisodeNumberFromTitle, resolveContentBrand, resolveProductionEpisodeNumber } from './content-brand'
import { parseVisualBibleFromIntroduction, detectCharacterProfileConflicts, resolveCharacterProfileLock } from './character-profile-v2'
import { environmentDescriptionConflictsPrimary, readEnvironmentPlan } from './environment-planner-v2'
import {
  offshoreReelTerminologyMismatchError,
  offshoreReelTypeMismatchError,
  validateOffshoreDeepDraftText,
} from './script-quality-guard-offshore'
import {
  buildSceneImageContracts,
  detectSceneContentConflicts,
  type ProductionQaSceneInput,
  type SceneImageContract,
} from './scene-image-contract'
import { detectProductionLockDrift, readProductionLock, type ProductionLockSceneSnapshot } from './production-lock'
import {
  aquariumFoamDiagnosisError,
  crossSceneCausalDiagnosisWarnings,
  equipmentMaintenanceProtocolError,
  mechanismCausalAccuracyError,
  narrationVisualMaintenanceMismatch,
  screenTextFeedingDomainAligned,
} from './script-quality-guard-v1'

export type { ProductionQaSceneInput } from './scene-image-contract'

export type ProductionQaScriptInput = {
  id: string
  title: string
  introduction: string
  scenes: ProductionQaSceneInput[]
  /** labEpisode từ idea hoặc parse title — branding & contract. */
  episodeNumber?: number | null
}

export type QaSeverity = 'BLOCKER' | 'WARNING' | 'SUGGESTION' | 'UNCERTAIN'

export type QaFinding = {
  sceneOrder?: number
  severity: QaSeverity
  code: string
  message: string
}

export type ProductionPreflightReport = {
  findings: QaFinding[]
  blockerCount: number
  warningCount: number
  readyForProduction: boolean
  productionLock: ReturnType<typeof readProductionLock>
  contracts: SceneImageContract[]
  imageQaMode: 'manual_checklist'
}

const ABSOLUTE = /(luôn luôn|luôn|chắc chắn|nhất định|100%|tuyệt đối|không bao giờ)/i
const HEDGE = /có thể|thường|đôi khi|một phần|tùy|phụ thuộc|nhiều khi/i

function push(findings: QaFinding[], finding: QaFinding | null) {
  if (finding) findings.push(finding)
}

function screenTextDrift(narration: string, screenText: string, sceneOrder: number): QaFinding | null {
  const st = screenText.trim()
  if (!st) return { sceneOrder, severity: 'WARNING', code: 'screen_text_empty', message: 'Thiếu screenText.' }
  if (screenTextFeedingDomainAligned(st, narration)) return null
  const na = narration.toLowerCase()
  const stNorm = st.toLowerCase()
  if (stNorm.length >= 4 && na.includes(stNorm)) return null
  const words = stNorm.split(/\s+/).filter((w) => w.length >= 3)
  if (words.some((w) => na.includes(w))) return null
  return {
    sceneOrder,
    severity: 'SUGGESTION',
    code: 'screen_text_alignment',
    message: 'screenText có thể lệch narration — kiểm tra tay, không chặn tự động.',
  }
}

function absoluteClaimWarning(text: string, sceneOrder: number): QaFinding | null {
  if (!ABSOLUTE.test(text) || HEDGE.test(text)) return null
  return {
    sceneOrder,
    severity: 'WARNING',
    code: 'absolute_claim',
    message: 'Có khẳng định tuyệt đối — nên dùng thường/có thể nếu chưa có căn cứ đo đạc.',
  }
}

function causalClaimWithoutEvidence(text: string, sceneOrder: number): QaFinding | null {
  if (HEDGE.test(text)) return null
  if (
    /(?:vì|do|nên|chính là|dẫn đến).{0,80}(thiếu oxy|thiếu ôxy|chết cá|không ăn|bỏ mồi)/i.test(text) &&
    !/(đo|máy đo|kiểm tra|quan sát|theo dõi|đồng hồ|mẫu nước)/i.test(text)
  ) {
    return {
      sceneOrder,
      severity: 'WARNING',
      code: 'causal_claim_weak',
      message: 'Gợi ý nguyên nhân khi chưa nêu căn cứ quan sát/đo — nên dùng “có thể” hoặc bỏ kết luận nhân quả.',
    }
  }
  return null
}

function dissolvedOxygenVsTurbidity(text: string, sceneOrder: number): QaFinding | null {
  if (!/(thiếu oxy|thiếu ôxy|low oxygen)/i.test(text)) return null
  if (!/(đục|vàng nước|hạt lơ|lơ lửng|turbid|suspended|phân tầng)/i.test(text)) return null
  if (/(oxy hòa tan|dissolved oxygen|đo oxy|máy đo)/i.test(text)) return null
  return {
    sceneOrder,
    severity: 'WARNING',
    code: 'do_vs_turbidity',
    message: 'Phân biệt oxy hòa tan và đục/hạt lơ lửng — không khẳng định thiếu oxy chỉ từ màu đục.',
  }
}

function brandReferenceMismatch(
  episodeNumber: number | undefined,
  introduction: string,
  scenes: ProductionQaSceneInput[],
): QaFinding[] {
  const brand = resolveContentBrand(episodeNumber)
  const blob = [introduction, ...scenes.map((s) => `${s.visualDescription}\n${s.imagePromptEn}`)].join('\n')
  const out: QaFinding[] = []
  if (brand.id === 'fish_and_tree') {
    if (/apps\/web\/public\/logo\.png|logo gốc fishing lab|fishing lab logo/i.test(blob)) {
      out.push({
        severity: 'BLOCKER',
        code: 'brand_logo_legacy',
        message: 'Video Fish & Tree — không dùng logo Fishing Lab (logo.png); dùng logo-fish-and-tree.png.',
      })
    }
  } else if (brand.id === 'fishing_lab') {
    if (/logo-fish-and-tree|fish & tree logo/i.test(blob)) {
      out.push({
        severity: 'WARNING',
        code: 'brand_logo_ft_on_lab',
        message: 'Video Fishing Lab (#1–11) nhưng mô tả logo Fish & Tree — kiểm tra episode.',
      })
    }
  }
  return out
}

function imagePromptOverlayConflict(scene: ProductionQaSceneInput): QaFinding | null {
  const st = scene.screenText.trim()
  if (!st) return null
  const en = scene.imagePromptEn
  if (/(render|display|show|overlay|write).{0,40}(narration|subtitle|full text|vietnamese paragraph)/i.test(en)) {
    return {
      sceneOrder: scene.sceneOrder,
      severity: 'BLOCKER',
      code: 'prompt_overlay_conflict',
      message:
        'imagePromptEn gợi ý in narration/đoạn dài lên ảnh — chỉ screenText overlay; "no text" trong EN chỉ cho lớp nền Flux.',
    }
  }
  return null
}

function aquariumFoamDiagnosisFinding(text: string, sceneOrder: number): QaFinding | null {
  const msg = aquariumFoamDiagnosisError(text, `Cảnh ${sceneOrder}`)
  if (!msg) return null
  return { sceneOrder, severity: 'WARNING', code: 'aquarium_foam_diagnosis', message: msg }
}

function mechanismAccuracyFinding(text: string, sceneOrder: number): QaFinding | null {
  const msg = mechanismCausalAccuracyError(text, `Cảnh ${sceneOrder}`)
  if (!msg) return null
  return { sceneOrder, severity: 'WARNING', code: 'mechanism_causal_accuracy', message: msg }
}

function equipmentMaintenanceFinding(scene: ProductionQaSceneInput): QaFinding | null {
  const msg = equipmentMaintenanceProtocolError(
    scene.narration,
    scene.screenText,
    scene.visualDescription,
    scene.imagePromptEn,
  )
  if (!msg) return null
  return {
    sceneOrder: scene.sceneOrder,
    severity: 'WARNING',
    code: 'equipment_maintenance_protocol',
    message: msg,
  }
}

function narrationVisualMaintenanceDrift(scene: ProductionQaSceneInput): QaFinding | null {
  const msg = narrationVisualMaintenanceMismatch(
    scene.narration,
    scene.screenText,
    scene.visualDescription,
    scene.imagePromptEn,
  )
  if (!msg) return null
  return {
    sceneOrder: scene.sceneOrder,
    severity: 'BLOCKER',
    code: 'narration_visual_maintenance_mismatch',
    message: msg,
  }
}

function narrationVisualFishMismatch(scene: ProductionQaSceneInput): QaFinding | null {
  const narr = scene.narration.toLowerCase()
  const blob = `${scene.visualDescription} ${scene.imagePromptEn}`.toLowerCase()
  const retrieve = /(thu dây|kiểm tra khóa|chuẩn bị|quan sát đầu cần)/i.test(narr)
  const fish = /(cá lớn|ôm cá|landing|holding (a )?fish|mồm cá|giữ cá)/i.test(blob)
  if (retrieve && fish) {
    return {
      sceneOrder: scene.sceneOrder,
      severity: 'BLOCKER',
      code: 'action_fish_mismatch',
      message: 'Narration hướng dẫn thu dây/kiểm tra nhưng mô tả hình gợi ý khoe/cầm cá.',
    }
  }
  return null
}

function depthInconsistent(scene: ProductionQaSceneInput, titleBlob: string): QaFinding | null {
  const narrDepth = scene.narration.match(/(\d+)\s*[-–]\s*(\d+)\s*m/i) ?? titleBlob.match(/(\d+)\s*[-–]\s*(\d+)\s*m/i)
  const visDepth = scene.visualDescription.match(/(\d+)\s*(mét|m)\b/i)
  if (narrDepth && visDepth) {
    const lo = Number(narrDepth[1])
    const hi = Number(narrDepth[2])
    const v = Number(visDepth[1])
    if (v < lo - 20 || v > hi + 20) {
      return {
        sceneOrder: scene.sceneOrder,
        severity: 'WARNING',
        code: 'depth_mismatch',
        message: `Độ sâu trong sceneVisual (${v}m) có thể lệch phạm vi tiêu đề/narration (${lo}–${hi}m).`,
      }
    }
  }
  return null
}

function environmentVsPlan(plan: ReturnType<typeof readEnvironmentPlan>, scene: ProductionQaSceneInput): QaFinding | null {
  if (!plan) return null
  const loc = scene.visualDescription.toLowerCase()
  const primary = plan.primaryEnvironment.toLowerCase()
  if (/biển|tàu|boong|khơi/.test(primary) && /\b(hồ nước ngọt|ven hồ|bàn thao tác trong nhà)\b/.test(loc)) {
    return {
      sceneOrder: scene.sceneOrder,
      severity: 'BLOCKER',
      code: 'environment_plan_conflict',
      message: 'Location cảnh lệch Environment Plan (biển/tàu).',
    }
  }
  if (/bàn thiết bị|bảo dưỡng/.test(primary) && /ao nuôi|bờ ao|sục khí|mặt nước ao|cho ăn/.test(loc)) {
    return {
      sceneOrder: scene.sceneOrder,
      severity: 'BLOCKER',
      code: 'environment_plan_conflict',
      message: 'Location ao nuôi lệch Environment Plan «Bàn thiết bị» — đổi bối cảnh hoặc auto-apply lại.',
    }
  }
  return null
}

function environmentDescriptionMismatch(plan: NonNullable<ReturnType<typeof readEnvironmentPlan>>): QaFinding | null {
  if (!environmentDescriptionConflictsPrimary(plan.primaryEnvironment, plan.environmentDescription)) return null
  return {
    severity: 'BLOCKER',
    code: 'environment_description_mismatch',
    message: `Environment description lệch primary «${plan.primaryEnvironment}» — đồng bộ lại bối cảnh hoặc sửa mô tả.`,
  }
}

function environmentPlanVsScriptBody(
  plan: NonNullable<ReturnType<typeof readEnvironmentPlan>>,
  scenes: ProductionQaSceneInput[],
): QaFinding | null {
  const primary = plan.primaryEnvironment.toLowerCase()
  if (!/bàn thiết bị|bảo dưỡng/.test(primary)) return null
  const hits = scenes.filter((s) =>
    /ao nuôi|bờ ao|sục khí|cho ăn|mặt nước ao|quản lý ao/i.test(`${s.narration} ${s.visualDescription}`),
  ).length
  if (hits >= Math.max(2, Math.ceil(scenes.length * 0.5))) {
    return {
      severity: 'BLOCKER',
      code: 'environment_plan_primary_mismatch',
      message: `Environment Plan «${plan.primaryEnvironment}» không khớp đa số cảnh mô tả ao nuôi — sửa Environment trước khi khóa.`,
    }
  }
  return null
}

export function runProductionPreflight(input: ProductionQaScriptInput): ProductionPreflightReport {
  const findings: QaFinding[] = []
  const plan = readEnvironmentPlan(input.introduction)
  const bible = parseVisualBibleFromIntroduction(input.introduction)

  if (plan && bible?.setting) {
    const settingL = bible.setting.toLowerCase()
    const primary = plan.primaryEnvironment.toLowerCase()
    const benchPlan = /bàn thiết bị|bảo dưỡng/.test(primary)
    const farmBible = /ao nuôi|nuôi cá|bờ ao/.test(settingL)
    const seaPlan = /biển|tàu|khơi/.test(primary)
    const lakeBible = /hồ|ven hồ|ao nước ngọt/.test(settingL)
    const seaBible = /biển|tàu|khơi/.test(settingL)
    if (benchPlan && farmBible) {
      push(findings, {
        severity: 'BLOCKER',
        code: 'visual_bible_env',
        message: `VISUAL_BIBLE «${bible.setting}» lệch Environment Plan «${plan.primaryEnvironment}».`,
      })
    } else if (seaPlan && lakeBible && !seaBible) {
      push(findings, {
        severity: 'WARNING',
        code: 'visual_bible_env',
        message: `VISUAL_BIBLE «${bible.setting}» có thể lệch Environment Plan «${plan.primaryEnvironment}».`,
      })
    }
  }

  if (plan) {
    push(findings, environmentDescriptionMismatch(plan))
    push(findings, environmentPlanVsScriptBody(plan, input.scenes))
  }

  const reelDraft = offshoreReelTypeMismatchError(
    input.scenes.map((s) => ({
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      narration: s.narration,
    })),
  )
  if (reelDraft) {
    push(findings, { severity: 'BLOCKER', code: 'reel_type', message: reelDraft })
  }

  const lock = readProductionLock(input.introduction)
  if (lock) {
    const snaps: ProductionLockSceneSnapshot[] = input.scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      narration: s.narration,
      screenText: s.screenText,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      duration: s.duration,
    }))
    for (const d of detectProductionLockDrift(lock, snaps)) {
      push(findings, {
        sceneOrder: d.sceneOrder,
        severity: 'WARNING',
        code: 'production_lock_drift',
        message: `Đã khóa sản xuất v${lock.version} nhưng ${d.field} thay đổi — nên khóa lại để tạo phiên bản mới.`,
      })
    }
  }

  const episodeNumber = resolveProductionEpisodeNumber(input.episodeNumber, input.title)
  for (const f of brandReferenceMismatch(episodeNumber, input.introduction, input.scenes)) {
    push(findings, f)
  }

  for (const w of crossSceneCausalDiagnosisWarnings(
    input.scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      narration: s.narration,
      screenText: s.screenText,
    })),
  )) {
    push(findings, {
      sceneOrder: w.sceneOrder,
      severity: 'WARNING',
      code: 'cross_scene_causal_weak',
      message: w.message,
    })
  }

  const titleBlob = input.title
  for (const scene of input.scenes) {
    const blob = `${scene.narration} ${scene.screenText}`
    const offshoreText = validateOffshoreDeepDraftText(blob, `Cảnh ${scene.sceneOrder}`)
    if (offshoreText) {
      push(findings, { sceneOrder: scene.sceneOrder, severity: 'BLOCKER', code: 'offshore_technique', message: offshoreText })
    }

    const reelTerm = offshoreReelTerminologyMismatchError(scene, scene.sceneOrder - 1)
    if (reelTerm) {
      push(findings, { sceneOrder: scene.sceneOrder, severity: 'BLOCKER', code: 'reel_terminology', message: reelTerm })
    }

    push(findings, screenTextDrift(scene.narration, scene.screenText, scene.sceneOrder))
    push(findings, absoluteClaimWarning(blob, scene.sceneOrder))
    push(findings, causalClaimWithoutEvidence(blob, scene.sceneOrder))
    push(findings, dissolvedOxygenVsTurbidity(blob, scene.sceneOrder))
    push(findings, aquariumFoamDiagnosisFinding(blob, scene.sceneOrder))
    push(findings, mechanismAccuracyFinding(blob, scene.sceneOrder))
    push(findings, imagePromptOverlayConflict(scene))
    push(findings, narrationVisualFishMismatch(scene))
    push(findings, narrationVisualMaintenanceDrift(scene))
    push(findings, equipmentMaintenanceFinding(scene))
    push(findings, depthInconsistent(scene, titleBlob))
    push(findings, environmentVsPlan(plan, scene))

    if (!scene.imagePromptEn.trim()) {
      push(findings, {
        sceneOrder: scene.sceneOrder,
        severity: 'BLOCKER',
        code: 'missing_image_prompt',
        message: 'Thiếu imagePromptEn.',
      })
    }
  }

  const charLock = resolveCharacterProfileLock(
    input.introduction,
    input.scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      narration: s.narration,
    })),
  )
  for (const w of detectCharacterProfileConflicts(
    charLock,
    input.scenes.map((s) => ({
      sceneOrder: s.sceneOrder,
      visualDescription: s.visualDescription,
      imagePromptEn: s.imagePromptEn,
      narration: s.narration,
    })),
  )) {
    push(findings, {
      severity: 'WARNING',
      code: 'character_lock',
      message: `${w} (cần người xem xét, không khẳng định khoa học).`,
    })
  }

  for (const c of detectSceneContentConflicts(input.scenes)) {
    push(findings, {
      sceneOrder: c.sceneOrder,
      severity: c.severity,
      code: c.code,
      message: c.message,
    })
  }

  const contracts = buildSceneImageContracts(input.introduction, input.scenes, episodeNumber)
  const blockerCount = findings.filter((f) => f.severity === 'BLOCKER').length
  const warningCount = findings.filter((f) => f.severity === 'WARNING').length

  return {
    findings,
    blockerCount,
    warningCount,
    readyForProduction: blockerCount === 0,
    productionLock: lock,
    contracts,
    imageQaMode: 'manual_checklist',
  }
}
import { resolveContentBrand } from './content-brand'
import { readEnvironmentPlan } from './environment-planner-v2'
import { parseVisualBibleFromIntroduction, resolveCharacterProfileLock } from './character-profile-v2'
export type ProductionQaSceneInput = {
  sceneOrder: number
  narration: string
  screenText: string
  visualDescription: string
  imagePromptEn: string
  duration: number
  generatedImageAssetId?: string | null
}

export type SceneContentConflict = {
  sceneOrder: number
  severity: 'BLOCKER' | 'WARNING'
  code: string
  message: string
}

export type SceneImageContract = {
  sceneNumber: number
  title: string
  narration: string
  screenText: string
  mustShow: string[]
  mustNotShow: string[]
  equipmentLock: string[]
  environmentLock: string
  characterLock: string
  imagePromptEn: string
  qaCriteria: string[]
}

const VISUAL_FIELD = /^(Subject|Action|Location|Time\/lighting|Camera|Equipment|Avoid):\s*(.+)$/i

const SPINNING = /\bspinning reel\b|\bfixed spool\b/i
const OVERHEAD = /\boverhead reel\b|\bconventional reel\b|máy (câu )?ngang/i

/** Rà soát narration / screenText / sceneVisual / imagePromptEn trước khi xuất pack. */
export function detectSceneContentConflicts(scenes: ProductionQaSceneInput[]): SceneContentConflict[] {
  const out: SceneContentConflict[] = []
  for (const s of scenes) {
    const visNarr = `${s.visualDescription} ${s.narration}`.toLowerCase()
    const en = s.imagePromptEn.trim()
    const enL = en.toLowerCase()

    if (!s.screenText.trim()) {
      out.push({
        sceneOrder: s.sceneOrder,
        severity: 'WARNING',
        code: 'screen_text_empty',
        message: 'Thiếu screenText — chữ trên ảnh không khóa được.',
      })
    }

    if (OVERHEAD.test(visNarr) && SPINNING.test(enL)) {
      out.push({
        sceneOrder: s.sceneOrder,
        severity: 'BLOCKER',
        code: 'reel_visual_prompt',
        message: 'sceneVisual/narration khóa máy ngang nhưng imagePromptEn gợi ý spinning reel.',
      })
    }
    if (SPINNING.test(visNarr) && OVERHEAD.test(enL)) {
      out.push({
        sceneOrder: s.sceneOrder,
        severity: 'BLOCKER',
        code: 'reel_visual_prompt',
        message: 'sceneVisual khóa spinning nhưng imagePromptEn gợi ý overhead/conventional reel.',
      })
    }

    if (!en && /equipment:/i.test(s.visualDescription)) {
      out.push({
        sceneOrder: s.sceneOrder,
        severity: 'WARNING',
        code: 'missing_image_prompt',
        message: 'Có Equipment trong sceneVisual nhưng thiếu imagePromptEn.',
      })
    }

    const fields = parseVisualFields(s.visualDescription)
    const action = fields.action?.toLowerCase() ?? ''
    if (
      action &&
      enL &&
      action.length > 8 &&
      !enL.includes(action.slice(0, Math.min(12, action.length))) &&
      !feedingActionAlignedWithImagePrompt(action, s.narration, enL)
    ) {
      const actionToken = action.split(/\s+/).find((w) => w.length > 4)
      if (actionToken && !enL.includes(actionToken)) {
        out.push({
          sceneOrder: s.sceneOrder,
          severity: 'WARNING',
          code: 'action_prompt_drift',
          message: `Action «${fields.action}» có thể lệch imagePromptEn — kiểm tra trước khi tạo ảnh.`,
        })
      }
    }
  }
  return out
}

/** Chỉ bản xuất ChatGPT/Production Pack — DB và Flux giữ prompt gốc. */
export function stripFluxBackgroundNegativeClauses(imagePromptEn: string): string {
  const raw = imagePromptEn.trim()
  if (!raw) return raw
  return raw
    .replace(/,?\s*\bno\s+text\s+on\s+image\b/gi, '')
    .replace(/,?\s*\bno\s+text\b/gi, '')
    .replace(/,?\s*\bon\s+image\b/gi, '')
    .replace(/,?\s*\bno\s+watermarks?\b/gi, '')
    .replace(/,?\s*\bno\s+subtitles?\b/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/,\s*,+/g, ',')
    .replace(/^,\s*/, '')
    .replace(/,\s*$/, '')
    .trim()
}

/** Bỏ cấm chữ/logo/watermark xung đột overlay ChatGPT (imagePromptEn hoặc từng mục Tránh). */
export function stripChatGptOverlayNegativeClauses(text: string): string {
  let s = stripFluxBackgroundNegativeClauses(text)
  s = s
    .replace(/,?\s*\bno\s+logos?\b/gi, '')
    .replace(/,?\s*\bno\s+branding\b/gi, '')
    .replace(/,?\s*\bno\s+letters?\b/gi, '')
    .replace(/,?\s*\bno\s+writing\b/gi, '')
    .replace(/,?\s*\bno\s+captions?\b/gi, '')
    .replace(/,?\s*\bno\s+typography\b/gi, '')
    .replace(/,?\s*không\s+chữ/gi, '')
    .replace(/,?\s*không\s+logo/gi, '')
    .replace(/,?\s*không\s+watermark/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/,\s*,+/g, ',')
    .replace(/^,\s*/, '')
    .replace(/,\s*$/, '')
    .trim()
  return s
}

export function normalizeMustNotShowForChatGptExport(items: string[]): string[] {
  const out: string[] = []
  for (const item of items) {
    const parts = item
      .split(/\s*·\s*/)
      .flatMap((p) => p.split(/,(?=\s*(?:no\s+|không\s))/i))
      .map((p) => stripChatGptOverlayNegativeClauses(p.trim()))
      .filter((p) => p.length > 2)
    for (const p of parts) {
      if (!/^(no\s+text|no\s+logo|không\s+chữ|không\s+logo)$/i.test(p)) out.push(p)
    }
  }
  return out
}

function feedingActionAlignedWithImagePrompt(action: string, narration: string, imagePromptEn: string): boolean {
  const blob = `${action} ${narration}`.toLowerCase()
  const en = imagePromptEn.toLowerCase()
  const feeding =
    /thức ăn|cho ăn|đong|chuẩn bị.{0,28}(ăn|mồi|thức)|cầm.{0,24}(thức ăn|mồi)|rải.{0,20}(thức|mồi)|tay.{0,20}thức ăn|mồi/
  if (!feeding.test(blob)) return false
  if (/\b(food|feed|pellet|flakes|scoop|portion|measuring)\b/.test(en)) return true
  if (/\b(hand|hands|holding|grip)\b/.test(en) && /\b(fish|aquarium|tank|bowl)\b/.test(en)) return true
  if (/tay cầm|hand holding/i.test(blob) && /\bhand/.test(en)) return true
  return false
}

export function formatSceneContractForPack(c: SceneImageContract): string {
  const primary = c.mustShow.filter(Boolean).join(' · ') || c.narration.trim().slice(0, 160)
  return [
    `--- Scene ${String(c.sceneNumber).padStart(2, '0')} — ${c.title} ---`,
    `ONE FRAME (một khoảnh khắc): ${primary}`,
    `Hành động / bố cục: ${c.mustShow.join(' · ') || '(theo sceneVisual)'}`,
    `Thiết bị: ${c.equipmentLock.join(' · ') || '(không suy thêm)'}`,
    `Chữ trên ảnh (chính xác — chỉ screenText): ${c.screenText}`,
    `Narration (TTS — KHÔNG in lên ảnh, không paraphrase): ${c.narration}`,
    `Bối cảnh: ${c.environmentLock}`,
    `Nhân vật: ${c.characterLock}`,
    `Tránh (pack ChatGPT — đã bỏ cấm chữ/logo xung đột overlay): ${normalizeMustNotShowForChatGptExport(c.mustNotShow).join(' · ') || '(theo contract)'}`,
    `imagePromptEn (nền ChatGPT — đã bỏ cấm chữ/watermark Flux; overlay theo contract): ${stripChatGptOverlayNegativeClauses(c.imagePromptEn)}`,
  ].join('\n')
}

function parseVisualFields(visual: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const chunk of visual.split(' · ')) {
    const m = chunk.trim().match(VISUAL_FIELD)
    if (!m) continue
    out[m[1]!.toLowerCase()] = m[2]!.trim()
  }
  return out
}

export function buildSceneImageContracts(
  introduction: string,
  scenes: ProductionQaSceneInput[],
  episodeNumber?: number,
): SceneImageContract[] {
  const brandChannel = resolveContentBrand(episodeNumber).channelName
  const plan = readEnvironmentPlan(introduction)
  const bible = parseVisualBibleFromIntroduction(introduction)
  const slices = scenes.map((s) => ({
    sceneOrder: s.sceneOrder,
    visualDescription: s.visualDescription,
    imagePromptEn: s.imagePromptEn,
    narration: s.narration,
  }))
  const charLock = resolveCharacterProfileLock(introduction, slices)

  return [...scenes]
    .sort((a, b) => a.sceneOrder - b.sceneOrder)
    .map((scene) => {
      const fields = parseVisualFields(scene.visualDescription)
      const assignment = plan?.sceneEnvironmentAssignments.find((a) => a.sceneOrder === scene.sceneOrder)
      const environmentLock =
        assignment?.environment ?? plan?.primaryEnvironment ?? bible?.setting ?? 'Theo Environment Plan / VISUAL_BIBLE'

      const mustShow = [fields.subject, fields.action, fields.location].filter(Boolean) as string[]
      const mustNotShow = fields.avoid ? [fields.avoid] : []
      if (/máy (câu )?ngang/i.test(scene.visualDescription)) {
        mustNotShow.push('Không vẽ spinning reel / fixed spool khi đã khóa máy ngang (conventional overhead).')
      }
      if (fields.equipment?.match(/không (có )?người|no human/i) || /không người/i.test(fields.avoid ?? '')) {
        mustNotShow.push('Không thêm cần thủ hoặc tay người ngoài phạm vi cảnh.')
      }

      const equipmentLock = fields.equipment ? [fields.equipment] : bible?.equipment ? [bible.equipment] : []

      const qaCriteria = [
        `Đúng số cảnh và screenText; narration không xuất hiện như chữ ảnh; ảnh cảnh không có logo ${brandChannel}.`,
        'Khớp mustShow / mustNotShow và equipmentLock.',
        'Cùng nhân vật/trang phục/ánh sáng với các cảnh có người.',
        'PASS chỉ khi khớp contract; REVIEW khi không chắc; FAIL khi lỗi thiết bị/bối cảnh/nội dung chữ rõ ràng.',
      ]

      return {
        sceneNumber: scene.sceneOrder,
        title: scene.screenText?.trim() || `Cảnh ${scene.sceneOrder}`,
        narration: scene.narration,
        screenText: scene.screenText,
        mustShow,
        mustNotShow,
        equipmentLock,
        environmentLock,
        characterLock:
          charLock.locked && !/không người|no human/i.test(scene.visualDescription)
            ? charLock.summaryLines.join(' · ')
            : 'Không áp khóa nhân vật (cảnh không người hoặc chưa khóa).',
        imagePromptEn: scene.imagePromptEn,
        qaCriteria,
      }
    })
}
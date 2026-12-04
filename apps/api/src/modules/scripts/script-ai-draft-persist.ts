import type { DraftPlan } from '@fcs/shared'
import {
  ScriptProductionMode,
  ScriptStatus,
  type Prisma,
} from '@prisma/client'
import { estimateDraftTimelineSeconds } from '@fcs/shared'
import { estimateDraftDurationSeconds } from '../llm/llm-schema'
import { formatVisualBibleBlock } from '../llm/llm-visual'
import type { LlmDraft } from '../llm/llm.types'
import { DEFAULT_TTS_VOICE } from '../tts/tts.types'
import { syncIdeaAfterScriptCreated } from '../ideas/idea-status-sync'
import { generatedImageEmbed } from '../image-generation/generated-image.service'
import { presentScriptTiktokCover } from './script-tiktok-cover'
import { withImagePreviewUrl } from '../image-generation/generated-image.service'
import { readEnvironmentPlan } from '@fcs/shared'
import { safeAutoApplyEnvironmentPlan } from './environment-plan-apply'

export const AI_DRAFT_NOTE = 'Bản nháp AI. Hãy kiểm tra lời thoại trước khi dựng video.'

const footageEmbed = {
  select: {
    id: true,
    originalName: true,
    durationMs: true,
    format: true,
    width: true,
    height: true,
  },
} as const

const sceneRowInclude = { footage: footageEmbed, generatedImage: generatedImageEmbed } as const

export const scriptDetailInclude = {
  scenes: { orderBy: { sceneOrder: 'asc' as const }, include: sceneRowInclude },
  sourceFootage: footageEmbed,
} as const

type Tx = Prisma.TransactionClient

export function mapScriptRowFromPrisma<
  T extends {
    id: string
    scenes?: { generatedImage?: Parameters<typeof withImagePreviewUrl>[0] }[]
  },
>(row: T) {
  const withScenes = row.scenes
    ? { ...row, scenes: row.scenes.map((scene) => ({ ...scene, generatedImage: withImagePreviewUrl(scene.generatedImage) })) }
    : row
  return presentScriptTiktokCover(withScenes)
}

function draftPersistFields(
  draft: LlmDraft,
  plan: DraftPlan,
  durationMode: 'auto' | 'manual',
) {
  const timelineSec = Math.round(estimateDraftTimelineSeconds(draft.scenes))
  const durationLabel =
    durationMode === 'auto' ? `Thời lượng auto ~${timelineSec}s` : `Mục tiêu ~${plan.targetDurationSec}s`
  const estimatedDuration = estimateDraftDurationSeconds(
    draft,
    durationMode === 'auto' ? timelineSec : plan.targetDurationSec,
  )
  const sceneCount = draft.scenes.length
  const hashtags = draft.hashtags.map((tag) => (tag.startsWith('#') ? tag : `#${tag}`))
  const introduction = draft.sharedVisualContext
    ? `${AI_DRAFT_NOTE}\n\n${formatVisualBibleBlock(draft.sharedVisualContext)}\nPhong cách hình: ${plan.visualStyle} · ${durationLabel}, ${draft.scenes.length} cảnh.`
    : `${AI_DRAFT_NOTE}\nPhong cách hình: ${plan.visualStyle} · ${durationLabel}.`
  return {
    estimatedDuration,
    sceneCount,
    hashtags,
    introduction,
    durationLabel,
  }
}

export async function createScriptFromAiDraftInTx(
  tx: Tx,
  userId: string,
  ideaId: string | null,
  draft: LlmDraft,
  plan: DraftPlan,
  durationMode: 'auto' | 'manual',
) {
  const { estimatedDuration, sceneCount, hashtags, introduction } = draftPersistFields(draft, plan, durationMode)
  const created = await tx.script.create({
    data: {
      userId,
      ideaId,
      title: draft.title,
      hook: draft.hook,
      introduction,
      mainContent: draft.scenes.map((scene) => scene.narration).join('\n\n'),
      conclusion: draft.cta,
      caption: draft.caption,
      hashtags,
      estimatedDuration,
      voiceStyle: DEFAULT_TTS_VOICE,
      status: ScriptStatus.DRAFT,
      productionMode: ScriptProductionMode.AI_GENERATED,
      sourceFootageId: null,
      scenes: {
        create: draft.scenes.map((scene, index) => ({
          sceneOrder: index + 1,
          duration: Math.max(
            1,
            scene.durationSeconds ?? Math.max(1, Math.round(estimatedDuration / sceneCount)),
          ),
          narration: scene.narration,
          visualDescription: scene.visualDescription,
          imagePromptEn: scene.imagePromptEn ?? '',
          screenText: scene.screenText ?? '',
          transition: '',
        })),
      },
    },
    include: scriptDetailInclude,
  })
  if (ideaId) await syncIdeaAfterScriptCreated(tx, userId, ideaId)
  await safeAutoApplyEnvironmentPlan(
    tx,
    {
      id: created.id,
      title: created.title,
      hook: created.hook,
      introduction: created.introduction,
      scenes: created.scenes.map((scene) => ({
        id: scene.id,
        sceneOrder: scene.sceneOrder,
        narration: scene.narration,
        visualDescription: scene.visualDescription,
        imagePromptEn: scene.imagePromptEn,
      })),
    },
    [],
  )
  const refreshed = await tx.script.findFirst({
    where: { id: created.id },
    include: scriptDetailInclude,
  })
  if (process.env.FAKE_LLM_FAIL === 'persist') {
    throw new Error('forced persist failure')
  }
  return mapScriptRowFromPrisma(refreshed ?? created)
}

export async function replaceScriptFromAiDraftInTx(
  tx: Tx,
  scriptId: string,
  draft: LlmDraft,
  plan: DraftPlan,
  durationMode: 'auto' | 'manual',
) {
  const prior = await tx.script.findFirst({ where: { id: scriptId }, select: { introduction: true } })
  const keepManualPlan = readEnvironmentPlan(prior?.introduction ?? '')?.environmentMode === 'MANUAL'
  const { estimatedDuration, sceneCount, hashtags, introduction } = draftPersistFields(draft, plan, durationMode)
  await tx.scriptScene.deleteMany({ where: { scriptId } })
  const updated = await tx.script.update({
    where: { id: scriptId },
    data: {
      title: draft.title,
      hook: draft.hook,
      introduction,
      mainContent: draft.scenes.map((scene) => scene.narration).join('\n\n'),
      conclusion: draft.cta,
      caption: draft.caption,
      hashtags,
      estimatedDuration,
      voiceStyle: DEFAULT_TTS_VOICE,
      productionMode: ScriptProductionMode.AI_GENERATED,
      scenes: {
        create: draft.scenes.map((scene, index) => ({
          sceneOrder: index + 1,
          duration: Math.max(
            1,
            scene.durationSeconds ?? Math.max(1, Math.round(estimatedDuration / sceneCount)),
          ),
          narration: scene.narration,
          visualDescription: scene.visualDescription,
          imagePromptEn: scene.imagePromptEn ?? '',
          screenText: scene.screenText ?? '',
          transition: '',
        })),
      },
    },
    include: scriptDetailInclude,
  })
  if (!keepManualPlan) {
    await safeAutoApplyEnvironmentPlan(
      tx,
      {
        id: updated.id,
        title: updated.title,
        hook: updated.hook,
        introduction: updated.introduction,
        scenes: updated.scenes.map((scene) => ({
          id: scene.id,
          sceneOrder: scene.sceneOrder,
          narration: scene.narration,
          visualDescription: scene.visualDescription,
          imagePromptEn: scene.imagePromptEn,
        })),
      },
      [],
    )
  }
  const refreshed = await tx.script.findFirst({
    where: { id: scriptId },
    include: scriptDetailInclude,
  })
  return mapScriptRowFromPrisma(refreshed ?? updated)
}
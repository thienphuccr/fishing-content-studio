/**
 * Live QA Wave 2B — 2× Gemini + pipeline, không persist.
 * Usage: npx tsx apps/api/scripts/wave2b-live-draft-qa.mts
 */
import { config } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeFileSync, mkdirSync } from 'node:fs'
import { estimateDraftTimelineSeconds } from '../../../packages/shared/src/content-duration.ts'
import {
  DEFAULT_TARGET_DURATION_SEC,
  resolveDraftPlan,
} from '../../../packages/shared/src/draft-planning.ts'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'
import { createRequire } from 'node:module'
import { buildGeminiDraftResponseSchema } from '../src/modules/llm/llm-gemini-draft-schema.ts'
import { GeminiJsonParseError, parseGeminiDraftJsonText } from '../src/modules/llm/llm-gemini-json.ts'
import { resolveDraftSceneConstraints } from '../src/modules/llm/llm-draft-plan.ts'
import { runDraftPipelineFromOptions } from '../src/modules/llm/llm-schema.ts'
import { buildDraftPipelineFailureLog } from '../src/modules/llm/llm-draft-validation.ts'
import { DraftPipelineError } from '../src/modules/llm/llm-draft-pipeline.ts'
import { readLlmFailurePhase, readLlmProviderStatus } from '../src/modules/llm/llm-error.ts'
import {
  geminiModel,
  llmProvider,
  llmTimeoutMs,
  type LlmDraftInput,
} from '../src/modules/llm/llm.types.ts'
import { LLM_QUALITY_SYSTEM_PROMPT } from '../src/modules/llm/llm-system-prompt.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const apiRoot = resolve(repoRoot, 'apps/api')
config({ path: resolve(repoRoot, '.env') })
const requireFromApi = createRequire(resolve(apiRoot, 'package.json'))

const CASES = [
  {
    id: 'FISHING_GEAR',
    pillar: 'FISHING_GEAR',
    topic: 'Vì sao máy câu cần vệ sinh sau khi câu biển?',
  },
  {
    id: 'FISH_DISCOVERY',
    pillar: 'FISH_DISCOVERY',
    topic: 'Vì sao cá hề sống được giữa xúc tu hải quỳ?',
  },
] as const

function assertWave2CodeLoaded() {
  const prompt = buildScriptDraftPrompt({
    topic: 't',
    pillar: 'FISH_DISCOVERY',
    targetDurationSec: 30,
    durationMode: 'manual',
  })
  const markers2a = ['backend TỰ TÍNH', 'nature documentary']
  const markers2b = ['BẮT BUỘC', 'mảng "scenes"', '6', '7']
  for (const m of [...markers2a, ...markers2b]) {
    if (!prompt.includes(m)) throw new Error(`Wave 2 marker missing: ${m}`)
  }
  const plan = resolveDraftPlan({ targetDurationSec: 30, pillar: 'FISHING_GEAR', maxScenes: 7 })
  const c = resolveDraftSceneConstraints(plan, 'manual')
  const schema = buildGeminiDraftResponseSchema(c.minScenes, c.maxScenes)
  const scenes = schema.properties?.scenes as { minItems?: string; maxItems?: string } | undefined
  if (scenes?.minItems !== String(c.minScenes) || scenes?.maxItems !== String(c.maxScenes)) {
    throw new Error('responseSchema scenes bounds mismatch with DraftPlan constraints')
  }
}

function countScenesFromRaw(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object' || !('scenes' in raw)) return null
  const scenes = (raw as { scenes: unknown }).scenes
  return Array.isArray(scenes) ? scenes.length : null
}

type CaseReport = Record<string, unknown>

/** Cùng config như gemini.adapter.generateDraft (responseSchema + parse). */
async function callGeminiAdapterEquivalent(
  input: LlmDraftInput,
  constraints: ReturnType<typeof resolveDraftSceneConstraints>,
): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
  const prompt = buildScriptDraftPrompt(input)
  const responseSchema = buildGeminiDraftResponseSchema(constraints.minScenes, constraints.maxScenes)
  const sdk = requireFromApi('@google/genai') as typeof import('@google/genai')
  const GoogleGenAI =
    sdk.GoogleGenAI ??
    (sdk as { default?: { GoogleGenAI: typeof sdk.GoogleGenAI } }).default?.GoogleGenAI
  if (!GoogleGenAI) throw new Error('Không nạp được @google/genai.GoogleGenAI')
  const ai = new GoogleGenAI({
    apiKey: key,
    httpOptions: { retryOptions: { attempts: 1 } },
  })
  const model = geminiModel()
  const timeoutMs = llmTimeoutMs()
  const response = await Promise.race([
    ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        temperature: 0.55,
        responseMimeType: 'application/json',
        responseSchema,
        systemInstruction: LLM_QUALITY_SYSTEM_PROMPT,
      },
    }),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Gemini quá thời gian.')), timeoutMs)
    }),
  ])
  const text = response.text?.trim()
  if (!text) throw new Error('Gemini không trả nội dung.')
  return parseGeminiDraftJsonText(text)
}

async function runCase(c: (typeof CASES)[number]): Promise<CaseReport> {
  const plan = resolveDraftPlan({
    targetDurationSec: DEFAULT_TARGET_DURATION_SEC,
    pillar: c.pillar,
    maxScenes: 7,
  })
  const durationMode = 'manual' as const
  const constraints = resolveDraftSceneConstraints(plan, durationMode)
  const responseSchemaSent = {
    scenesMinItems: String(constraints.minScenes),
    scenesMaxItems: String(constraints.maxScenes),
    hashtagMin: '3',
    hashtagMax: '5',
  }

  const input: LlmDraftInput = {
    topic: c.topic,
    pillar: c.pillar,
    targetDurationSec: plan.targetDurationSec,
    maxScenes: plan.maxScenes,
    visualStyle: plan.visualStyle,
    targetSceneCount: plan.targetSceneCount,
    durationMode,
  }

  const base: CaseReport = {
    caseId: c.id,
    topic: c.topic,
    pillar: c.pillar,
    sceneConstraints: constraints,
    responseSchemaSent,
    geminiRequestOk: false,
    jsonParseOk: false,
    sceneCount: null as number | null,
    sceneCountInBounds: null as boolean | null,
    pipelinePass: false,
    stage: null as string | null,
    errorCode: null as string | null,
    failurePhase: null as string | null,
    providerStatus: null as number | null,
    geminiMs: 0,
    pipelineMs: 0,
    timelineSec: null as number | null,
    estimatedDurationSec: null as number | null,
    sceneDurationsSec: null as number[] | null,
    message: '',
  }

  const geminiStarted = Date.now()
  let raw: unknown
  try {
    raw = await callGeminiAdapterEquivalent(input, constraints)
    base.geminiRequestOk = true
    base.jsonParseOk = true
    base.geminiMs = Date.now() - geminiStarted
  } catch (error) {
    base.geminiMs = Date.now() - geminiStarted
    base.failurePhase = readLlmFailurePhase(error)
    base.providerStatus = readLlmProviderStatus(error) ?? null
    const msg = error instanceof Error ? error.message : String(error)
    base.message = msg.slice(0, 600)
    if (error instanceof GeminiJsonParseError) {
      base.geminiRequestOk = true
      base.jsonParseOk = false
      base.stage = 'gemini_json_parse'
      base.errorCode = 'gemini_json_invalid'
    } else if (error instanceof DraftPipelineError) {
      base.geminiRequestOk = true
      base.jsonParseOk = true
      base.stage = error.stage
      base.errorCode = error.errorCode
    } else {
      base.stage = 'gemini_request'
      base.errorCode = 'gemini_failed'
      if (/responseSchema|response_schema|exception parsing response/i.test(msg)) {
        base.responseSchemaRejected = true
        base.responseSchemaRejectHint = msg.slice(0, 400)
      }
    }
    return base
  }

  const n = countScenesFromRaw(raw)
  base.sceneCount = n
  base.sceneCountInBounds =
    n != null ? n >= constraints.minScenes && n <= constraints.maxScenes : null

  const pipelineStarted = Date.now()
  try {
    const result = runDraftPipelineFromOptions(raw, { plan, durationMode })
    base.pipelineMs = Date.now() - pipelineStarted
    base.pipelinePass = true
    base.stage = 'persist'
    base.errorCode = 'ok'
    const draft = result.draft
    base.timelineSec = Math.round(estimateDraftTimelineSeconds(draft.scenes) * 10) / 10
    base.sceneDurationsSec = draft.scenes.map((s) => s.durationSeconds ?? 0)
    base.estimatedDurationSec = base.timelineSec
    base.draft = {
      title: draft.title,
      hook: draft.hook,
      cta: draft.cta,
      caption: draft.caption,
      hashtags: draft.hashtags,
      scenes: draft.scenes.map((s, i) => ({
        scene: i + 1,
        durationSeconds: s.durationSeconds,
        narration: s.narration,
        screenText: s.screenText,
        imagePromptEn: s.imagePromptEn,
      })),
    }
    if (result.autoFixes.length) base.autoFixes = result.autoFixes
  } catch (error) {
    base.pipelineMs = Date.now() - pipelineStarted
    const failLog = buildDraftPipelineFailureLog(error, base.pipelineMs)
    base.failurePhase = readLlmFailurePhase(error)
    if (error instanceof DraftPipelineError) {
      base.stage = error.stage
      base.errorCode = error.errorCode
    } else {
      base.stage = failLog.stage
      base.errorCode = failLog.errorCode
    }
    base.message = failLog.message
  }

  return base
}

async function main() {
  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.error('GEMINI_API_KEY missing')
    process.exit(1)
  }
  if (llmProvider() !== 'gemini') {
    console.error(`LLM_PROVIDER=${llmProvider()}`)
    process.exit(1)
  }
  assertWave2CodeLoaded()

  const outDir = resolve(repoRoot, 'storage', 'wave2b-live-draft-qa')
  mkdirSync(outDir, { recursive: true })

  const meta = {
    ranAt: new Date().toISOString(),
    wave2a2bVerified: true,
    llmProvider: llmProvider(),
    geminiModel: geminiModel(),
    geminiApiKeyConfigured: true,
  }

  const results: CaseReport[] = []
  for (const c of CASES) {
    const row = await runCase(c)
    results.push(row)
    writeFileSync(resolve(outDir, `${c.id}.json`), JSON.stringify({ meta, ...row }, null, 2), 'utf8')
    console.log(
      JSON.stringify({
        caseId: c.id,
        geminiRequestOk: row.geminiRequestOk,
        jsonParseOk: row.jsonParseOk,
        sceneCount: row.sceneCount,
        pipelinePass: row.pipelinePass,
        stage: row.stage,
        errorCode: row.errorCode,
      }),
    )
  }
  writeFileSync(resolve(outDir, 'summary.json'), JSON.stringify({ meta, results }, null, 2), 'utf8')
}

void main().catch((e) => {
  console.error(e)
  process.exit(1)
})
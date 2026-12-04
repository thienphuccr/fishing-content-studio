/**
 * Live QA Wave 2C — 1× Gemini FISH_DISCOVERY, không persist DB.
 * Usage: npx tsx apps/api/scripts/wave2c-live-draft-qa.mts
 */
import { config } from 'dotenv'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeFileSync, mkdirSync } from 'node:fs'
import { estimateDraftTimelineSeconds } from '../../../packages/shared/src/content-duration.ts'
import { DEFAULT_TARGET_DURATION_SEC, resolveDraftPlan } from '../../../packages/shared/src/draft-planning.ts'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'
import { createRequire } from 'node:module'
import { buildGeminiDraftResponseSchema } from '../src/modules/llm/llm-gemini-draft-schema.ts'
import { draftStructuralVisualGuidance } from '../src/modules/llm/llm-draft-structural-contract.ts'
import { GeminiJsonParseError, parseGeminiDraftJsonText } from '../src/modules/llm/llm-gemini-json.ts'
import { resolveDraftSceneConstraints } from '../src/modules/llm/llm-draft-plan.ts'
import { runDraftPipelineFromOptions } from '../src/modules/llm/llm-schema.ts'
import { buildDraftPipelineFailureLog } from '../src/modules/llm/llm-draft-validation.ts'
import { DraftPipelineError } from '../src/modules/llm/llm-draft-pipeline.ts'
import { readLlmFailurePhase, readLlmProviderStatus } from '../src/modules/llm/llm-error.ts'
import { geminiModel, llmProvider, llmTimeoutMs, type LlmDraftInput } from '../src/modules/llm/llm.types.ts'
import { LLM_QUALITY_SYSTEM_PROMPT } from '../src/modules/llm/llm-system-prompt.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const apiRoot = resolve(repoRoot, 'apps/api')
config({ path: resolve(repoRoot, '.env') })
const requireFromApi = createRequire(resolve(apiRoot, 'package.json'))

const CASE = {
  id: 'FISH_DISCOVERY',
  pillar: 'FISH_DISCOVERY' as const,
  topic: 'Vì sao cá hề sống được giữa xúc tu hải quỳ?',
}

function assertWave2cLoaded() {
  const guidance = draftStructuralVisualGuidance()
  if (!guidance.includes('avoid')) throw new Error('Wave 2C structural guidance missing')
  const prompt = buildScriptDraftPrompt({
    topic: CASE.topic,
    pillar: CASE.pillar,
    targetDurationSec: 30,
    durationMode: 'manual',
  })
  if (!prompt.includes('sharedVisualContext')) throw new Error('Wave 2C prompt missing sharedVisualContext')
}

async function callGeminiOnce(
  input: LlmDraftInput,
  constraints: ReturnType<typeof resolveDraftSceneConstraints>,
  plan: ReturnType<typeof resolveDraftPlan>,
): Promise<{ rawText: string; parsed: unknown }> {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) throw new Error('Thiếu GEMINI_API_KEY.')
  const prompt = buildScriptDraftPrompt(input)
  const responseSchema = buildGeminiDraftResponseSchema(constraints.minScenes, constraints.maxScenes, {
    draftPlan: plan,
    targetSceneCount: plan.targetSceneCount,
  })
  const sdk = requireFromApi('@google/genai') as typeof import('@google/genai')
  const GoogleGenAI =
    sdk.GoogleGenAI ??
    (sdk as { default?: { GoogleGenAI: typeof sdk.GoogleGenAI } }).default?.GoogleGenAI
  if (!GoogleGenAI) throw new Error('Không nạp GoogleGenAI')
  const ai = new GoogleGenAI({ apiKey: key, httpOptions: { retryOptions: { attempts: 1 } } })
  const timeoutMs = llmTimeoutMs()
  const response = await Promise.race([
    ai.models.generateContent({
      model: geminiModel(),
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
  const rawText = response.text?.trim() ?? ''
  if (!rawText) throw new Error('Gemini không trả nội dung.')
  const parsed = parseGeminiDraftJsonText(rawText)
  return { rawText, parsed }
}

async function main() {
  assertWave2cLoaded()
  const plan = resolveDraftPlan({
    targetDurationSec: DEFAULT_TARGET_DURATION_SEC,
    pillar: CASE.pillar,
    maxScenes: 7,
  })
  const durationMode = 'manual' as const
  const constraints = resolveDraftSceneConstraints(plan, durationMode)
  const input: LlmDraftInput = {
    topic: CASE.topic,
    pillar: CASE.pillar,
    targetDurationSec: plan.targetDurationSec,
    maxScenes: plan.maxScenes,
    visualStyle: plan.visualStyle,
    targetSceneCount: plan.targetSceneCount,
    durationMode,
  }

  const outDir = resolve(repoRoot, 'storage', 'wave2c-live-draft-qa')
  mkdirSync(outDir, { recursive: true })

  const report: Record<string, unknown> = {
    ranAt: new Date().toISOString(),
    caseId: CASE.id,
    topic: CASE.topic,
    durationMode,
    planTargetSec: plan.targetDurationSec,
    sceneConstraints: constraints,
    geminiRequestOk: false,
    jsonParseOk: false,
    sceneCount: null as number | null,
    pipelinePass: false,
    stage: null as string | null,
    errorCode: null as string | null,
    failurePhase: null as string | null,
    geminiMs: 0,
    pipelineMs: 0,
  }

  const geminiStart = Date.now()
  let raw: unknown
  let rawText = ''
  try {
    const result = await callGeminiOnce(input, constraints, plan)
    rawText = result.rawText
    raw = result.parsed
    report.geminiRequestOk = true
    report.jsonParseOk = true
    report.geminiMs = Date.now() - geminiStart
    writeFileSync(resolve(outDir, 'gemini-raw.json.txt'), rawText, 'utf8')
  } catch (error) {
    report.geminiMs = Date.now() - geminiStart
    report.failurePhase = readLlmFailurePhase(error)
    report.providerStatus = readLlmProviderStatus(error) ?? null
    const msg = error instanceof Error ? error.message : String(error)
    report.message = msg
    if (error instanceof GeminiJsonParseError && rawText) {
      report.geminiRequestOk = true
      report.jsonParseOk = false
      report.stage = 'gemini_json_parse'
      report.errorCode = 'gemini_json_invalid'
      writeFileSync(resolve(outDir, 'gemini-raw.json.txt'), rawText, 'utf8')
    } else if (error instanceof GeminiJsonParseError) {
      report.geminiRequestOk = true
      report.jsonParseOk = false
      report.stage = 'gemini_json_parse'
      report.errorCode = 'gemini_json_invalid'
    } else {
      report.stage = 'gemini_request'
      report.errorCode = 'gemini_failed'
    }
    writeFileSync(resolve(outDir, 'report.json'), JSON.stringify(report, null, 2))
    console.log(JSON.stringify(report))
    return
  }

  const scenes = (raw as { scenes?: unknown }).scenes
  report.sceneCount = Array.isArray(scenes) ? scenes.length : null

  const pipelineStart = Date.now()
  try {
    const result = runDraftPipelineFromOptions(raw, { plan, durationMode })
    report.pipelineMs = Date.now() - pipelineStart
    report.pipelinePass = true
    report.stage = 'ok'
    report.errorCode = 'ok'
    report.timelineSec = Math.round(estimateDraftTimelineSeconds(result.draft.scenes) * 10) / 10
    report.totalNarrationChars = result.draft.scenes.reduce(
      (sum, s) => sum + s.narration.trim().length,
      0,
    )
    report.planMaxNarrationChars = plan.maxNarrationChars
    report.sceneNarrations = result.draft.scenes.map((s, i) => ({
      scene: i + 1,
      chars: s.narration.trim().length,
      narration: s.narration.trim(),
    }))
    writeFileSync(resolve(outDir, 'draft-payload.json'), JSON.stringify(result.draft, null, 2), 'utf8')
  } catch (error) {
    report.pipelineMs = Date.now() - pipelineStart
    const fail = buildDraftPipelineFailureLog(error, report.pipelineMs as number)
    report.failurePhase = readLlmFailurePhase(error)
    if (error instanceof DraftPipelineError) {
      report.stage = error.stage
      report.errorCode = error.errorCode
    } else {
      report.stage = fail.stage
      report.errorCode = fail.errorCode
    }
    report.message = fail.message
    writeFileSync(resolve(outDir, 'parsed.json'), JSON.stringify(raw, null, 2), 'utf8')
  }

  writeFileSync(resolve(outDir, 'report.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report))
}

void main().catch((e) => {
  console.error(e)
  process.exit(1)
})
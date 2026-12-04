/**
 * One-off QA: 2× Gemini draft + pipeline. Không persist, không ảnh/TTS.
 * Usage (repo root): npx tsx apps/api/scripts/wave2a-live-draft-qa.mts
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
import { createRequire } from 'node:module'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'
import { LLM_QUALITY_SYSTEM_PROMPT } from '../src/modules/llm/llm-system-prompt'
import { runDraftPipelineFromOptions } from '../src/modules/llm/llm-schema'
import {
  buildDraftPipelineFailureLog,
  buildDraftPipelineSuccessLog,
} from '../src/modules/llm/llm-draft-validation'
import { DraftPipelineError } from '../src/modules/llm/llm-draft-pipeline'
import { geminiModel, llmProvider, llmTimeoutMs, type LlmDraftInput } from '../src/modules/llm/llm.types'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const apiRoot = resolve(repoRoot, 'apps/api')
config({ path: resolve(repoRoot, '.env') })

const requireFromApi = createRequire(resolve(apiRoot, 'package.json'))

function stripFence(text: string) {
  const trimmed = text.trim()
  if (!trimmed.startsWith('```')) return trimmed
  return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
}

async function callGeminiDraftOnce(input: LlmDraftInput): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) throw new Error('Thiếu GEMINI_API_KEY. Không gọi Gemini.')
  const prompt = buildScriptDraftPrompt(input)
  const sdk = requireFromApi('@google/genai') as typeof import('@google/genai')
  const GoogleGenAI = sdk.GoogleGenAI ?? (sdk as { default?: { GoogleGenAI: typeof sdk.GoogleGenAI } }).default?.GoogleGenAI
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
        systemInstruction: LLM_QUALITY_SYSTEM_PROMPT,
      },
    }),
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Gemini quá thời gian.')), timeoutMs)
    }),
  ])
  const text = response.text?.trim()
  if (!text) throw new Error('Gemini không trả nội dung.')
  return JSON.parse(stripFence(text)) as unknown
}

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

function assertWave2aPromptLoaded(): void {
  const sample = buildScriptDraftPrompt({
    topic: 't',
    pillar: 'FISH_DISCOVERY',
    targetDurationSec: 30,
  })
  const markers = ['backend TỰ TÍNH', 'FISH_DISCOVERY', 'nature documentary']
  const missing = markers.filter((m) => !sample.includes(m))
  if (missing.length) {
    throw new Error(`Wave 2A prompt markers missing: ${missing.join(', ')}`)
  }
}

async function runCase(c: (typeof CASES)[number]) {
  const plan = resolveDraftPlan({
    targetDurationSec: DEFAULT_TARGET_DURATION_SEC,
    pillar: c.pillar,
  })
  const durationMode = 'manual' as const
  const geminiStarted = Date.now()
  let raw: unknown
  try {
    raw = await callGeminiDraftOnce({
      topic: c.topic,
      pillar: c.pillar,
      targetDurationSec: plan.targetDurationSec,
      maxScenes: plan.maxScenes,
      visualStyle: plan.visualStyle,
      targetSceneCount: plan.targetSceneCount,
      durationMode,
    })
  } catch (error) {
    return {
      caseId: c.id,
      topic: c.topic,
      pillar: c.pillar,
      ok: false,
      phase: 'gemini',
      stage: 'gemini_request',
      errorCode: 'gemini_failed',
      geminiMs: Date.now() - geminiStarted,
      pipelineMs: 0,
      timelineSec: null,
      message: error instanceof Error ? error.message : String(error),
    }
  }
  const geminiMs = Date.now() - geminiStarted
  const pipelineStarted = Date.now()
  try {
    const result = runDraftPipelineFromOptions(raw, { plan, durationMode })
    const draft = result.draft
    const timelineSec = Math.round(estimateDraftTimelineSeconds(draft.scenes) * 10) / 10
    const successLog = buildDraftPipelineSuccessLog({
      autoFixes: result.autoFixes,
      durationMs: Date.now() - pipelineStarted,
      sceneCount: draft.scenes.length,
      hookLen: draft.hook.trim().length,
      captionLen: draft.caption.trim().length,
    })
    return {
      caseId: c.id,
      topic: c.topic,
      pillar: c.pillar,
      ok: true,
      phase: 'pipeline',
      stage: successLog.stage,
      errorCode: successLog.errorCode,
      geminiMs,
      pipelineMs: Date.now() - pipelineStarted,
      timelineSec,
      autoFixes: result.autoFixes,
      draft: {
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
      },
    }
  } catch (error) {
    const failLog = buildDraftPipelineFailureLog(error, Date.now() - pipelineStarted)
    const stage = error instanceof DraftPipelineError ? error.stage : failLog.stage
    const errorCode = error instanceof DraftPipelineError ? error.errorCode : failLog.errorCode
    return {
      caseId: c.id,
      topic: c.topic,
      pillar: c.pillar,
      ok: false,
      phase: 'pipeline',
      stage,
      errorCode,
      classification: failLog.classification,
      geminiMs,
      pipelineMs: Date.now() - pipelineStarted,
      timelineSec: null,
      message: failLog.message,
    }
  }
}

async function main() {
  const key = process.env.GEMINI_API_KEY?.trim()
  if (!key) {
    console.error('GEMINI_API_KEY missing')
    process.exit(1)
  }
  if (llmProvider() !== 'gemini') {
    console.error(`LLM_PROVIDER=${llmProvider()} — cần gemini`)
    process.exit(1)
  }
  assertWave2aPromptLoaded()

  const outDir = resolve(repoRoot, 'storage', 'wave2a-live-draft-qa')
  mkdirSync(outDir, { recursive: true })

  const meta = {
    ranAt: new Date().toISOString(),
    wave2aPromptVerified: true,
    llmProvider: llmProvider(),
    geminiModel: geminiModel(),
    geminiApiKeyConfigured: true,
  }

  const results = []
  for (const c of CASES) {
    const row = await runCase(c)
    results.push(row)
    const file = resolve(outDir, `${c.id}.json`)
    writeFileSync(file, JSON.stringify({ meta, ...row }, null, 2), 'utf8')
    console.log(JSON.stringify({ caseId: c.id, ok: row.ok, stage: row.stage, errorCode: row.errorCode }))
  }

  writeFileSync(resolve(outDir, 'summary.json'), JSON.stringify({ meta, results }, null, 2), 'utf8')
}

void main().catch((e) => {
  console.error(e)
  process.exit(1)
})
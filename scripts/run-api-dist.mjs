#!/usr/bin/env node
/**
 * Chạy API đã build mà không kế thừa biến môi trường Vitest/test từ shell hiện tại.
 * Dùng sau `npm run build -w @fcs/api` cho smoke thủ công / live Gemini (opt-in).
 */
import { spawn } from 'node:child_process'
import { config as loadEnv } from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const main = path.join(root, 'apps', 'api', 'dist', 'main.js')

loadEnv({ path: path.join(root, '.env'), override: true })

const STRIP_KEYS = [
  'VITEST',
  'VITEST_WORKER_ID',
  'VITEST_POOL_ID',
  'FAKE_LLM_FAIL',
  'GEMINI_LIVE_SMOKE',
  'LLM_ALLOW_GEMINI',
]

const env = { ...process.env }
for (const key of STRIP_KEYS) delete env[key]

const child = spawn(process.execPath, [main], { env, cwd: root, stdio: 'inherit' })
child.on('exit', (code, signal) => {
  if (signal) process.exit(1)
  process.exit(code ?? 0)
})
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { defaultFontFile } from '../../media/default-font'
import { DEFAULT_IMAGE_HEIGHT, DEFAULT_IMAGE_WIDTH } from './image.types'
import type { SceneTextOverlayCopy } from './scene-image-text-content'

function ffmpegBin() {
  return process.env.FFMPEG_PATH?.trim() || 'ffmpeg'
}

function escapeDrawtext(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/:/g, '\\:').replace(/%/g, '\\%')
}

function wrapTextLines(text: string, maxChars: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ''
  for (const word of words) {
    const trial = current ? `${current} ${word}` : word
    if (trial.length > maxChars && current) {
      lines.push(current)
      current = word
    } else {
      current = trial
    }
    if (lines.length >= maxLines) break
  }
  if (lines.length < maxLines && current) lines.push(current)
  return lines.slice(0, maxLines)
}

export function splitForHighlightedDraw(text: string, highlight: string | null) {
  if (!highlight || !text.includes(highlight)) {
    return { before: text, highlight: '', after: '' }
  }
  const idx = text.indexOf(highlight)
  return {
    before: text.slice(0, idx),
    highlight,
    after: text.slice(idx + highlight.length),
  }
}

export function buildSceneOverlayFilterChain(input: {
  sceneOrder: number
  copy: SceneTextOverlayCopy
  width?: number
  height?: number
}): string {
  const w = input.width ?? DEFAULT_IMAGE_WIDTH
  const h = input.height ?? DEFAULT_IMAGE_HEIGHT
  const font = defaultFontFile()
  const fontOpt = font ? `fontfile='${font}':` : ''
  const filters: string[] = []

  const topY = Math.round(h * 0.055)
  const topH = 150
  filters.push(`drawbox=x=48:y=${topY}:w=${w - 96}:h=${topH}:color=black@0.82:t=fill`)
  filters.push(`drawbox=x=48:y=${topY}:w=${w - 96}:h=${topH}:color=white@0.85:t=3`)
  filters.push(`drawbox=x=62:y=${topY + 18}:w=84:h=84:color=0xFFD200@1:t=fill`)
  filters.push(
    `drawtext=${fontOpt}text='${escapeDrawtext(String(input.sceneOrder))}':x=92:y=${topY + 42}:fontsize=48:fontcolor=black`,
  )

  const headlineLines = wrapTextLines(input.copy.headline, 34, 2)
  const line0 = headlineLines[0] ?? ''
  const line1 = headlineLines[1] ?? ''
  if (line0) {
    filters.push(
      `drawtext=${fontOpt}text='${escapeDrawtext(line0)}':x=165:y=${topY + 38}:fontsize=34:fontcolor=white`,
    )
  }
  if (line1) {
    filters.push(
      `drawtext=${fontOpt}text='${escapeDrawtext(line1)}':x=165:y=${topY + 82}:fontsize=32:fontcolor=white`,
    )
  }

  if (input.copy.footer) {
    const footerLines = wrapTextLines(input.copy.footer, 32, 2)
    const bottomH = footerLines.length > 1 ? 132 : 96
    const bottomY = h - bottomH - 72
    filters.push(`drawbox=x=48:y=${bottomY}:w=${w - 96}:h=${bottomH}:color=black@0.82:t=fill`)
    filters.push(`drawbox=x=48:y=${bottomY}:w=${w - 96}:h=${bottomH}:color=white@0.85:t=3`)
    filters.push(`drawbox=x=72:y=${bottomY + Math.round(bottomH * 0.32)}:w=4:h=56:color=white@0.9:t=fill`)

    const fy = bottomY + 26
    footerLines.forEach((line, i) => {
      filters.push(
        `drawtext=${fontOpt}text='${escapeDrawtext(line)}':x=96:y=${fy + i * 36}:fontsize=${i === 0 ? 30 : 28}:fontcolor=white`,
      )
    })
  }

  return filters.join(',')
}

function runFfmpeg(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegBin(), args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error('FFmpeg overlay quá thời gian.'))
    }, timeoutMs)
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `FFmpeg overlay thoát mã ${code}.`))
    })
  })
}

export async function applySceneTextOverlayToPng(
  png: Buffer,
  input: { sceneOrder: number; copy: SceneTextOverlayCopy },
  timeoutMs = 60_000,
) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fcs-scene-overlay-'))
  const inputPath = path.join(dir, 'in.png')
  const outputPath = path.join(dir, 'out.png')
  try {
    await fs.writeFile(inputPath, png)
    const chain = buildSceneOverlayFilterChain({
      sceneOrder: input.sceneOrder,
      copy: input.copy,
    })
    await runFfmpeg(
      ['-y', '-hide_banner', '-loglevel', 'error', '-i', inputPath, '-vf', chain, '-frames:v', '1', outputPath],
      timeoutMs,
    )
    return await fs.readFile(outputPath)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}
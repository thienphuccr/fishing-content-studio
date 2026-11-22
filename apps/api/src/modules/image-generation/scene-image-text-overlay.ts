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
  const h0 = splitForHighlightedDraw(line0, input.copy.headlineHighlight)
  let textX = 165
  if (h0.before) {
    filters.push(
      `drawtext=${fontOpt}text='${escapeDrawtext(h0.before)}':x=${textX}:y=${topY + 38}:fontsize=34:fontcolor=white`,
    )
    textX += Math.round(h0.before.length * 17.5)
  }
  if (h0.highlight) {
    filters.push(
      `drawtext=${fontOpt}text='${escapeDrawtext(h0.highlight)}':x=${textX}:y=${topY + 38}:fontsize=34:fontcolor=0xFFD200`,
    )
    textX += Math.round(h0.highlight.length * 17.5)
  }
  if (h0.after) {
    filters.push(
      `drawtext=${fontOpt}text='${escapeDrawtext(h0.after)}':x=${textX}:y=${topY + 38}:fontsize=34:fontcolor=white`,
    )
  }
  if (line1) {
    filters.push(
      `drawtext=${fontOpt}text='${escapeDrawtext(line1)}':x=165:y=${topY + 82}:fontsize=32:fontcolor=white`,
    )
  }

  if (input.copy.footer) {
    const bottomY = h - 248
    const bottomH = 168
    filters.push(`drawbox=x=48:y=${bottomY}:w=${w - 96}:h=${bottomH}:color=black@0.82:t=fill`)
    filters.push(`drawbox=x=48:y=${bottomY}:w=${w - 96}:h=${bottomH}:color=white@0.85:t=3`)
    filters.push(`drawbox=x=72:y=${bottomY + 52}:w=4:h=64:color=white@0.9:t=fill`)

    const footerLines = wrapTextLines(input.copy.footer, 36, 3)
    const f0 = splitForHighlightedDraw(footerLines[0] ?? '', input.copy.footerHighlight)
    let fx = 96
    const fy = bottomY + 28
    if (f0.before) {
      filters.push(`drawtext=${fontOpt}text='${escapeDrawtext(f0.before)}':x=${fx}:y=${fy}:fontsize=30:fontcolor=white`)
      fx += Math.round(f0.before.length * 16)
    }
    if (f0.highlight) {
      filters.push(`drawtext=${fontOpt}text='${escapeDrawtext(f0.highlight)}':x=${fx}:y=${fy}:fontsize=30:fontcolor=0xFFD200`)
      fx += Math.round(f0.highlight.length * 16)
    }
    if (f0.after) {
      filters.push(`drawtext=${fontOpt}text='${escapeDrawtext(f0.after)}':x=${fx}:y=${fy}:fontsize=30:fontcolor=white`)
    }
    for (let i = 1; i < footerLines.length; i += 1) {
      filters.push(
        `drawtext=${fontOpt}text='${escapeDrawtext(footerLines[i]!)}':x=96:y=${fy + i * 38}:fontsize=28:fontcolor=white`,
      )
    }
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
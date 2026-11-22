import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

function ffmpegBin() {
  return process.env.FFMPEG_PATH?.trim() || 'ffmpeg'
}

function runFfmpeg(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegBin(), args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      reject(new Error('FFmpeg resize quá thời gian.'))
    }, timeoutMs)
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `FFmpeg thoát mã ${code}.`))
    })
  })
}

/** Cover-crop to portrait 9:16 without stretching. */
export async function jpegToPortraitPng(jpeg: Buffer, width: number, height: number, timeoutMs = 60_000) {
  if (jpeg.length < 3 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
    throw new Error('Response không phải JPEG hợp lệ.')
  }
  return rasterToPortraitPng(jpeg, '.jpg', width, height, timeoutMs)
}

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

function assertRasterMagic(bytes: Buffer, ext: '.jpg' | '.png' | '.webp') {
  if (bytes.length < 12) throw new Error('File ảnh quá nhỏ hoặc không hợp lệ.')
  if (ext === '.jpg' && (bytes[0] !== 0xff || bytes[1] !== 0xd8)) {
    throw new Error('File không phải JPEG hợp lệ.')
  }
  if (ext === '.png' && bytes.subarray(0, 8).compare(PNG_SIG) !== 0) {
    throw new Error('File không phải PNG hợp lệ.')
  }
  if (ext === '.webp' && (bytes.subarray(0, 4).toString() !== 'RIFF' || bytes.subarray(8, 12).toString() !== 'WEBP')) {
    throw new Error('File không phải WebP hợp lệ.')
  }
}

export async function rasterToPortraitPng(
  bytes: Buffer,
  ext: '.jpg' | '.png' | '.webp',
  width: number,
  height: number,
  timeoutMs = 60_000,
) {
  assertRasterMagic(bytes, ext)
  const dir = await mkdtemp(path.join(os.tmpdir(), 'fcs-img-norm-'))
  const input = path.join(dir, `in${ext}`)
  const output = path.join(dir, 'out.png')
  try {
    await fs.writeFile(input, bytes)
    const vf = `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`
    await runFfmpeg(['-y', '-hide_banner', '-loglevel', 'error', '-i', input, '-vf', vf, '-frames:v', '1', output], timeoutMs)
    return await fs.readFile(output)
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined)
  }
}

export function imageExtFromMime(mime?: string): '.jpg' | '.png' | '.webp' {
  const m = (mime || '').toLowerCase()
  if (m.includes('png')) return '.png'
  if (m.includes('webp')) return '.webp'
  return '.jpg'
}
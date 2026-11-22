import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export function resolveFfmpegBin() {
  return resolveMediaBin(process.env.FFMPEG_PATH, 'ffmpeg')
}

export function resolveFfprobeBin() {
  return resolveMediaBin(process.env.FFPROBE_PATH, 'ffprobe')
}

export async function convertAudioToWav(inputPath: string, outputPath: string) {
  await fs.promises.mkdir(path.dirname(outputPath), { recursive: true })
  await runMedia(resolveFfmpegBin(), [
    '-y',
    '-i',
    inputPath,
    '-ac',
    '1',
    '-ar',
    '16000',
    '-c:a',
    'pcm_s16le',
    outputPath,
  ])
}

export async function probeAudioDurationMs(filePath: string) {
  const stdout = await runMedia(resolveFfprobeBin(), [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'csv=p=0',
    filePath,
  ])
  const seconds = Number(stdout.trim())
  if (!Number.isFinite(seconds) || seconds <= 0) {
    throw new Error('Không đọc được thời lượng audio thực tế.')
  }
  return Math.round(seconds * 1000)
}

export async function assertAudibleWav(filePath: string) {
  const stat = await fs.promises.stat(filePath)
  if (stat.size < 1000) {
    throw new Error('WAV Edge TTS không có âm thanh thực tế (file quá nhỏ).')
  }
  const log = await runMedia(
    resolveFfmpegBin(),
    ['-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'],
    true,
  )
  const maxMatch = /max_volume:\s*([-\d.]+)\s*dB/i.exec(log)
  if (!maxMatch || /inf/i.test(maxMatch[1]) || Number(maxMatch[1]) < -40) {
    throw new Error('WAV Edge TTS không có âm thanh thực tế (im lặng hoặc quá nhỏ).')
  }
}

function resolveMediaBin(envValue: string | undefined, bin: 'ffmpeg' | 'ffprobe') {
  if (envValue && fs.existsSync(envValue)) return envValue
  if (process.platform === 'win32') {
    const packages = path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages')
    try {
      for (const dir of fs.readdirSync(packages)) {
        if (!dir.startsWith('Gyan.FFmpeg')) continue
        const root = path.join(packages, dir)
        for (const nested of fs.readdirSync(root)) {
          const candidate = path.join(root, nested, 'bin', `${bin}.exe`)
          if (fs.existsSync(candidate)) return candidate
        }
      }
    } catch {
      // PATH
    }
  }
  return bin
}

function runMedia(command: string, args: string[], includeStderr = false) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, { windowsHide: true })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString()
    })
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString()
    })
    child.on('error', (error) => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(new Error('Chưa cài FFmpeg/ffprobe hoặc không có trên PATH.'))
        return
      }
      reject(error)
    })
    child.on('close', (code) => {
      if (code === 0) {
        resolve(includeStderr ? `${stdout}\n${stderr}` : stdout)
        return
      }
      const hint = stderr.trim().split('\n').slice(-4).join(' ')
      reject(new Error(hint || `FFmpeg thoát với mã ${code ?? 'unknown'}.`))
    })
  })
}

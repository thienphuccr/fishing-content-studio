import { Injectable } from '@nestjs/common'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000
const MAX_DURATION_SEC = 15
export const MAX_NARRATION_DURATION_SEC = 60

export type ProbeResult = {
  width: number
  height: number
  durationMs: number
  codec?: string
  pixFmt?: string
  formatName?: string
  audioCodec?: string
}

@Injectable()
export class FfmpegRunner {
  private child: ChildProcessWithoutNullStreams | null = null

  ffmpegBin() {
    return resolveBinary(process.env.FFMPEG_PATH, 'ffmpeg')
  }

  ffprobeBin() {
    return resolveBinary(process.env.FFPROBE_PATH, 'ffprobe')
  }

  timeoutMs() {
    const raw = Number(process.env.VIDEO_FFMPEG_TIMEOUT_MS)
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_TIMEOUT_MS
  }

  async assertAvailable() {
    await this.run(this.ffmpegBin(), ['-version'], 15_000)
    await this.run(this.ffprobeBin(), ['-version'], 15_000)
  }

  async assertLibass() {
    const version = await this.runCapture(this.ffmpegBin(), ['-version'], 15_000)
    const filters = await this.runCapture(this.ffmpegBin(), ['-hide_banner', '-filters'], 15_000).catch(() => '')
    const combined = `${version}\n${filters}`
    if (!/libass/i.test(combined) && !/\bass\s/i.test(combined) && !/\bsubtitles\s/i.test(combined)) {
      throw new Error('FFmpeg chưa biên dịch libass (thiếu bộ lọc ass/subtitles). Không burn-in phụ đề được.')
    }
  }

  async probe(filePath: string, timeoutMs = 20_000): Promise<ProbeResult> {
    const stdout = await this.runCapture(
      this.ffprobeBin(),
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height,codec_name,pix_fmt',
        '-show_entries',
        'format=duration,format_name',
        '-of',
        'json',
        filePath,
      ],
      timeoutMs,
    )
    const parsed = JSON.parse(stdout) as {
      streams?: { width?: number; height?: number; codec_name?: string; pix_fmt?: string }[]
      format?: { duration?: string; format_name?: string }
    }
    const stream = parsed.streams?.[0]
    const durationSec = Number(parsed.format?.duration ?? 0)
    if (!stream?.width || !stream.height) {
      throw new Error('Clip không có luồng video hợp lệ.')
    }
    return {
      width: stream.width,
      height: stream.height,
      durationMs: Number.isFinite(durationSec) ? Math.round(durationSec * 1000) : 0,
      codec: stream.codec_name,
      pixFmt: stream.pix_fmt,
      formatName: parsed.format?.format_name,
    }
  }

  async probeAudio(filePath: string, timeoutMs = 20_000) {
    const stdout = await this.runCapture(
      this.ffprobeBin(),
      [
        '-v',
        'error',
        '-select_streams',
        'a:0',
        '-show_entries',
        'stream=codec_name',
        '-show_entries',
        'format=duration',
        '-of',
        'json',
        filePath,
      ],
      timeoutMs,
    )
    const parsed = JSON.parse(stdout) as {
      streams?: { codec_name?: string }[]
      format?: { duration?: string }
    }
    const durationSec = Number(parsed.format?.duration ?? 0)
    return {
      codec: parsed.streams?.[0]?.codec_name,
      durationMs: Number.isFinite(durationSec) ? Math.round(durationSec * 1000) : 0,
    }
  }

  async renderVerticalMp4(inputPath: string, outputPath: string, overlayText: string) {
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true })
    const font = defaultFontFile()
    const text = escapeDrawtext(overlayText || 'Fishing Content Studio')
    const drawtext = font
      ? `drawtext=fontfile='${font}':text='${text}':x=(w-text_w)/2:y=h-160:fontsize=42:fontcolor=white:borderw=3:bordercolor=black`
      : `drawtext=text='${text}':x=(w-text_w)/2:y=h-160:fontsize=42:fontcolor=white:borderw=3:bordercolor=black`
    const filter = [
      'scale=1080:1920:force_original_aspect_ratio=increase',
      'crop=1080:1920',
      'fps=30',
      'format=yuv420p',
      drawtext,
    ].join(',')
    await this.run(this.ffmpegBin(), [
      '-y',
      '-i',
      inputPath,
      '-t',
      String(MAX_DURATION_SEC),
      '-map',
      '0:v:0',
      '-map',
      '0:a?',
      '-vf',
      filter,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      '-shortest',
      outputPath,
    ])
  }

  async renderNarrationMp4(input: {
    footagePath: string
    voicePath: string
    assPath: string
    outputPath: string
    durationMs: number
  }) {
    await this.assertLibass()
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const seconds = Math.min(MAX_NARRATION_DURATION_SEC, Math.max(0.2, input.durationMs / 1000))
    const ass = escapeFilterPath(input.assPath)
    const fontsDir = defaultFontsDir()
    const subtitles = fontsDir
      ? `subtitles='${ass}':fontsdir='${fontsDir}'`
      : `subtitles='${ass}'`
    const filter = [
      'scale=1080:1920:force_original_aspect_ratio=increase',
      'crop=1080:1920',
      'fps=30',
      'format=yuv420p',
      subtitles,
    ].join(',')
    await this.run(this.ffmpegBin(), [
      '-y',
      '-stream_loop',
      '-1',
      '-i',
      input.footagePath,
      '-i',
      input.voicePath,
      '-t',
      seconds.toFixed(3),
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-vf',
      filter,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-ar',
      '48000',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      '-shortest',
      input.outputPath,
    ])
  }

  killCurrent() {
    if (this.child && !this.child.killed) {
      this.child.kill('SIGKILL')
    }
    this.child = null
  }

  private run(command: string, args: string[], timeoutMs = this.timeoutMs()) {
    return this.runCapture(command, args, timeoutMs).then(() => undefined)
  }

  private runCapture(command: string, args: string[], timeoutMs = this.timeoutMs()) {
    return new Promise<string>((resolve, reject) => {
      const child = spawn(command, args, { windowsHide: true })
      this.child = child
      let stdout = ''
      let stderr = ''
      let settled = false
      const finish = (error?: Error, value?: string) => {
        if (settled) return
        settled = true
        clearTimeout(timer)
        this.child = null
        if (error) reject(error)
        else resolve(value ?? '')
      }
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
        const minutes = Math.round(timeoutMs / 60000)
        finish(new Error(minutes >= 1 ? `FFmpeg quá thời gian (${minutes} phút).` : 'FFmpeg quá thời gian.'))
      }, timeoutMs)
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString()
      })
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString()
        if (stderr.length > 12_000) stderr = stderr.slice(-12_000)
      })
      child.on('error', (error) => {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
          finish(new Error('Chưa cài FFmpeg/ffprobe hoặc không có trên PATH.'))
          return
        }
        finish(error)
      })
      child.on('close', (code) => {
        if (code === 0) {
          finish(undefined, stdout)
          return
        }
        const hint = stderr.trim().split('\n').slice(-4).join(' ')
        finish(new Error(hint || `FFmpeg thoát với mã ${code ?? 'unknown'}.`))
      })
    })
  }
}

function resolveBinary(envValue: string | undefined, bin: 'ffmpeg' | 'ffprobe') {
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
      // fall through to PATH
    }
  }
  return bin
}

function defaultFontFile() {
  if (process.platform === 'win32') return 'C\\:/Windows/Fonts/arial.ttf'
  if (fs.existsSync('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')) {
    return '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
  }
  return ''
}

function defaultFontsDir() {
  if (process.platform === 'win32') return 'C\\:/Windows/Fonts'
  if (fs.existsSync('/usr/share/fonts/truetype/dejavu')) return '/usr/share/fonts/truetype/dejavu'
  return ''
}

function escapeFilterPath(filePath: string) {
  return filePath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/,/g, '\\,')
}

function escapeDrawtext(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/:/g, '\\:').replace(/%/g, '\\%')
}

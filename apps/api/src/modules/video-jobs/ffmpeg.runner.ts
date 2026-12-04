import { Injectable } from '@nestjs/common'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import fs from 'node:fs'
import { defaultFontFile } from '../../media/default-font'
import path from 'node:path'
import { buildScriptImagesMuxVideoFilter } from '../../media/script-images-mux'
import {
  PORTRAIT_H,
  PORTRAIT_W,
  SCRIPT_IMAGES_FPS,
  buildScriptImagesKenBurnsFilter,
} from '../../media/vertical-portrait-fit'
import { buildScriptRenderAmixFilter } from '../../media/script-audio-mix'
import {
  buildSceneSegmentVideoFilter,
  buildXfadeFilterComplex,
  sceneVideoFileDurationSec,
  transitionOverlapSec,
  type VideoTransitionPreset,
} from '../../media/video-transition-presets'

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
  frameRate?: number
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
        'stream=width,height,codec_name,pix_fmt,avg_frame_rate,r_frame_rate',
        '-show_entries',
        'format=duration,format_name',
        '-of',
        'json',
        filePath,
      ],
      timeoutMs,
    )
    const parsed = JSON.parse(stdout) as {
      streams?: {
        width?: number
        height?: number
        codec_name?: string
        pix_fmt?: string
        avg_frame_rate?: string
        r_frame_rate?: string
      }[]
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
      frameRate: parseFrameRate(stream.avg_frame_rate) ?? parseFrameRate(stream.r_frame_rate),
    }
  }

  async renderKenBurnsImageSegment(input: {
    imagePath: string
    outputPath: string
    durationSec: number
    sceneOrder: number
  }) {
    await this.renderScriptSceneVideoSegment({
      imagePath: input.imagePath,
      outputPath: input.outputPath,
      contentDurationSec: input.durationSec,
      sceneIndex: input.sceneOrder - 1,
      sceneCount: 1,
      preset: 'gentle',
      jobSeed: `legacy-${input.sceneOrder}`,
    })
  }

  async renderScriptSceneVideoSegment(input: {
    imagePath: string
    outputPath: string
    contentDurationSec: number
    sceneIndex: number
    sceneCount: number
    preset: VideoTransitionPreset
    jobSeed: string
  }) {
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const fps = SCRIPT_IMAGES_FPS
    const fileDuration = sceneVideoFileDurationSec(
      input.contentDurationSec,
      input.preset,
      input.sceneIndex,
      input.sceneCount,
    )
    const frames = Math.max(1, Math.round(fileDuration * fps))
    const seconds = (frames / fps).toFixed(3)
    const { width, height } = await this.probe(input.imagePath)
    const filter = buildSceneSegmentVideoFilter({
      preset: input.preset,
      sceneIndex: input.sceneIndex,
      sceneCount: input.sceneCount,
      width,
      height,
      frames,
      fps,
      jobSeed: input.jobSeed,
    })
    await this.run(this.ffmpegBin(), [
      '-y',
      '-loop',
      '1',
      '-i',
      input.imagePath,
      '-vf',
      filter,
      '-t',
      seconds,
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-movflags',
      '+faststart',
      input.outputPath,
    ])
  }

  /** MP4 scene — giữ chuyển động nguồn; trim hoặc loop để khớp thời lượng cảnh; không Ken Burns. */
  async renderScriptSceneFootageSegment(input: {
    videoPath: string
    outputPath: string
    contentDurationSec: number
    sourceDurationSec: number
    sceneIndex: number
    sceneCount: number
    preset: VideoTransitionPreset
    jobSeed: string
  }) {
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const fileDuration = sceneVideoFileDurationSec(
      input.contentDurationSec,
      input.preset,
      input.sceneIndex,
      input.sceneCount,
    )
    const targetSec = Math.max(0.2, fileDuration)
    const sourceSec = Math.max(0.05, input.sourceDurationSec)
    const vf = `scale=${PORTRAIT_W}:${PORTRAIT_H}:force_original_aspect_ratio=increase,crop=${PORTRAIT_W}:${PORTRAIT_H},fps=${SCRIPT_IMAGES_FPS},format=yuv420p`

    const args = ['-y']
    if (sourceSec < targetSec - 0.08) {
      const loops = Math.max(0, Math.ceil(targetSec / sourceSec) - 1)
      args.push('-stream_loop', String(loops))
    }
    args.push('-i', input.videoPath, '-vf', vf, '-t', targetSec.toFixed(3), '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', '30', '-movflags', '+faststart', input.outputPath)
    await this.run(this.ffmpegBin(), args)
  }

  async concatScriptSceneVideos(input: {
    segmentPaths: string[]
    contentDurationsSec: number[]
    preset: VideoTransitionPreset
    jobSeed: string
    listPath: string
    outputPath: string
  }) {
    const transitionSec = transitionOverlapSec(input.preset)
    if (
      input.segmentPaths.length <= 1 ||
      transitionSec <= 0 ||
      input.preset === 'none'
    ) {
      await this.concatVideoSegments(input.segmentPaths, input.listPath, input.outputPath)
      return
    }

    await this.assertXfadeAvailable()

    const filter = buildXfadeFilterComplex(
      input.segmentPaths.length,
      input.contentDurationsSec,
      input.preset,
      transitionSec,
      input.jobSeed,
    )
    if (!filter) {
      await this.concatVideoSegments(input.segmentPaths, input.listPath, input.outputPath)
      return
    }

    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const args = ['-y']
    for (const segment of input.segmentPaths) args.push('-i', segment)
    args.push(
      '-filter_complex',
      filter,
      '-map',
      '[vout]',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-movflags',
      '+faststart',
      '-an',
      input.outputPath,
    )
    await this.run(this.ffmpegBin(), args)
  }

  async assertXfadeAvailable() {
    const filters = await this.runCapture(this.ffmpegBin(), ['-hide_banner', '-filters'], 15_000).catch(() => '')
    if (!/\bxfade\b/.test(filters)) {
      throw new Error('FFmpeg thiếu bộ lọc xfade. Không ghép chuyển cảnh được — chọn Không hiệu ứng hoặc nâng cấp FFmpeg.')
    }
  }

  /** Trích / lặp audio gốc từ clip MP4 cảnh — khớp durationSec (giây). */
  async renderFootageSceneSourceAudioSegment(input: {
    videoPath: string
    durationSec: number
    sourceDurationSec: number
    volumePercent?: number
    outputPath: string
  }) {
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const targetSec = Math.max(0.2, input.durationSec)
    const sourceSec = Math.max(0.05, input.sourceDurationSec)
    const audio = await this.probeAudio(input.videoPath).catch(() => ({ codec: undefined, durationMs: 0 }))
    if (!audio.codec) {
      await this.renderSceneAudioSegment({ durationSec: targetSec, outputPath: input.outputPath })
      return
    }
    const args = ['-y']
    if (sourceSec < targetSec - 0.08) {
      const loops = Math.max(0, Math.ceil(targetSec / sourceSec) - 1)
      args.push('-stream_loop', String(loops))
    }
    const volume = Math.min(1, Math.max(0, (input.volumePercent ?? 20) / 100))
    const af = volume > 0 ? `volume=${volume.toFixed(4)},apad` : 'volume=0,apad'
    args.push(
      '-i',
      input.videoPath,
      '-vn',
      '-af',
      af,
      '-t',
      targetSec.toFixed(3),
      '-c:a',
      'pcm_s16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      input.outputPath,
    )
    await this.run(this.ffmpegBin(), args)
  }

  async mixScriptRenderAudioWav(input: {
    voicePath: string
    musicPath?: string | null
    sourceMixPath?: string | null
    durationSec: number
    outputPath: string
  }) {
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const seconds = Math.max(0.2, input.durationSec).toFixed(3)
    const includeBgm = Boolean(input.musicPath)
    const includeSource = Boolean(input.sourceMixPath)
    if (!includeBgm && !includeSource) {
      throw new Error('mixScriptRenderAudioWav cần nhạc nền và/hoặc audio nguồn.')
    }
    const filter = buildScriptRenderAmixFilter({
      durationSec: input.durationSec,
      includeBgm,
      includeSourceAudio: includeSource,
    })
    const args = ['-y', '-i', input.voicePath]
    if (includeBgm) args.push('-stream_loop', '-1', '-i', input.musicPath!)
    if (includeSource) args.push('-i', input.sourceMixPath!)
    args.push(
      '-filter_complex',
      filter,
      '-map',
      '[aout]',
      '-t',
      seconds,
      '-c:a',
      'pcm_s16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      input.outputPath,
    )
    await this.run(this.ffmpegBin(), args)
  }

  async renderSceneAudioSegment(input: {
    voicePath?: string
    durationSec: number
    outputPath: string
  }) {
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const seconds = Math.max(0.2, input.durationSec).toFixed(3)
    if (!input.voicePath) {
      await this.run(this.ffmpegBin(), [
        '-y',
        '-f',
        'lavfi',
        '-i',
        'anullsrc=r=48000:cl=stereo',
        '-t',
        seconds,
        '-c:a',
        'pcm_s16le',
        input.outputPath,
      ])
      return
    }
    await this.run(this.ffmpegBin(), [
      '-y',
      '-i',
      input.voicePath,
      '-af',
      'apad',
      '-t',
      seconds,
      '-c:a',
      'pcm_s16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      input.outputPath,
    ])
  }

  async concatAudioWav(segmentPaths: string[], listPath: string, outputPath: string) {
    const body = segmentPaths.map((segment) => `file '${toConcatPath(segment)}'`).join('\n')
    await fs.promises.writeFile(listPath, body, 'utf8')
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true })
    await this.run(this.ffmpegBin(), [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-c:a',
      'pcm_s16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      outputPath,
    ])
  }

  async muxScriptImagesNarrationMp4(input: {
    videoPath: string
    voicePath: string
    assPath: string
    outputPath: string
    durationMs: number
    burnSubtitles?: boolean
  }) {
    const burnSubtitles = input.burnSubtitles !== false
    if (burnSubtitles) await this.assertLibass()
    await fs.promises.mkdir(path.dirname(input.outputPath), { recursive: true })
    const seconds = Math.max(0.2, input.durationMs / 1000).toFixed(3)
    const ass = escapeFilterPath(input.assPath)
    const fontsDir = defaultFontsDir()
    const subtitles = fontsDir
      ? `subtitles='${ass}':fontsdir='${fontsDir}'`
      : `subtitles='${ass}'`
    const filter = buildScriptImagesMuxVideoFilter(burnSubtitles, subtitles)
    await this.run(this.ffmpegBin(), [
      '-y',
      '-i',
      input.videoPath,
      '-i',
      input.voicePath,
      '-t',
      seconds,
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

  async concatVideoSegments(segmentPaths: string[], listPath: string, outputPath: string) {
    const body = segmentPaths.map((segment) => `file '${toConcatPath(segment)}'`).join('\n')
    await fs.promises.writeFile(listPath, body, 'utf8')
    await fs.promises.mkdir(path.dirname(outputPath), { recursive: true })
    await this.run(this.ffmpegBin(), [
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-pix_fmt',
      'yuv420p',
      '-r',
      '30',
      '-movflags',
      '+faststart',
      '-an',
      outputPath,
    ])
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

function toConcatPath(filePath: string) {
  return path.resolve(filePath).replace(/\\/g, '/').replace(/'/g, "'\\''")
}

function parseFrameRate(raw: string | undefined) {
  if (!raw) return undefined
  if (raw.includes('/')) {
    const [num, den] = raw.split('/').map((part) => Number(part))
    if (!Number.isFinite(num) || !Number.isFinite(den) || den === 0) return undefined
    return num / den
  }
  const value = Number(raw)
  return Number.isFinite(value) ? value : undefined
}

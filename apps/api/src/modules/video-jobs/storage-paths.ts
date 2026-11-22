import fs from 'node:fs/promises'
import path from 'node:path'

const OUTPUT_NAME = 'output.mp4'

export function storageRoot() {
  return path.resolve(process.env.STORAGE_ROOT || path.join(process.cwd(), '..', '..', 'storage'))
}

export function footageDir(userId: string, assetId: string) {
  return path.join(storageRoot(), 'users', userId, 'footage', assetId)
}

export function footageFile(userId: string, assetId: string, storedName: string) {
  assertSafeSegment(userId)
  assertSafeSegment(assetId)
  assertSafeSegment(storedName)
  return path.join(footageDir(userId, assetId), storedName)
}

export function scriptCoverDir(userId: string, scriptId: string) {
  assertSafeSegment(userId)
  assertSafeSegment(scriptId)
  return path.join(storageRoot(), 'users', userId, 'script-covers', scriptId)
}

export function scriptCoverFile(userId: string, scriptId: string, storedName: string) {
  assertSafeSegment(storedName)
  return path.join(scriptCoverDir(userId, scriptId), storedName)
}

export function generatedImageDir(userId: string, assetId: string) {
  assertSafeSegment(userId)
  assertSafeSegment(assetId)
  return path.join(storageRoot(), 'users', userId, 'generated-images', assetId)
}

export function generatedImageFile(userId: string, assetId: string, storedName: string) {
  assertSafeSegment(storedName)
  return path.join(generatedImageDir(userId, assetId), storedName)
}

export function jobDir(userId: string, jobId: string) {
  assertSafeSegment(userId)
  assertSafeSegment(jobId)
  return path.join(storageRoot(), 'users', userId, 'jobs', jobId)
}

export function jobOutputFile(userId: string, jobId: string) {
  return path.join(jobDir(userId, jobId), OUTPUT_NAME)
}

export function jobVoiceFile(userId: string, jobId: string) {
  return path.join(jobDir(userId, jobId), 'voice.wav')
}

export function jobSceneVoiceFile(userId: string, jobId: string, sceneOrder: number) {
  assertSafeSegment(String(sceneOrder))
  return path.join(jobDir(userId, jobId), `scene-${sceneOrder}-voice.wav`)
}

export function jobScriptTimingFile(userId: string, jobId: string) {
  return path.join(jobDir(userId, jobId), 'script-timing.json')
}

export function jobConcatVideoFile(userId: string, jobId: string) {
  return path.join(jobDir(userId, jobId), 'concat-video.mp4')
}

export function jobSubtitlesFile(userId: string, jobId: string) {
  return path.join(jobDir(userId, jobId), 'subtitles.ass')
}

export function assertInsideStorage(filePath: string) {
  const resolved = path.resolve(filePath)
  const root = storageRoot() + path.sep
  if (resolved !== storageRoot() && !resolved.startsWith(root)) {
    throw new Error('Đường dẫn file nằm ngoài storage.')
  }
  return resolved
}

export async function ensureDir(dir: string) {
  assertInsideStorage(dir)
  await fs.mkdir(dir, { recursive: true })
}

function assertSafeSegment(value: string) {
  if (!value || value.includes('..') || value.includes('/') || value.includes('\\') || value.includes('\0')) {
    throw new Error('Tên file không hợp lệ.')
  }
}

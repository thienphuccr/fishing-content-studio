import { open } from 'node:fs/promises'

export type SniffedContainer = 'mp4' | 'mov' | 'mkv' | 'webm'

export async function sniffVideoContainer(filePath: string): Promise<SniffedContainer | null> {
  const handle = await open(filePath, 'r')
  try {
    const buf = Buffer.alloc(16)
    const { bytesRead } = await handle.read(buf, 0, 16, 0)
    if (bytesRead < 8) return null
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'mkv'
    if (bytesRead >= 12 && buf.toString('ascii', 4, 8) === 'ftyp') {
      const brand = buf.toString('ascii', 8, 12)
      if (brand === 'qt  ') return 'mov'
      return 'mp4'
    }
    return null
  } finally {
    await handle.close()
  }
}

export function normalizeFormat(formatName: string | undefined, sniffed: SniffedContainer | null) {
  const raw = (formatName || '').toLowerCase()
  if (raw.includes('webm')) return 'webm'
  if (raw.includes('matroska')) return 'mkv'
  if (raw.includes('mp4')) return 'mp4'
  if (raw.includes('mov') || raw.includes('quicktime')) return 'mov'
  if (sniffed === 'mkv') return 'mkv'
  if (sniffed === 'webm') return 'webm'
  if (sniffed === 'mov') return 'mov'
  if (sniffed === 'mp4') return 'mp4'
  return ''
}

export function extensionForFormat(format: string) {
  if (format === 'webm') return '.webm'
  if (format === 'mkv') return '.mkv'
  if (format === 'mov') return '.mov'
  return '.mp4'
}

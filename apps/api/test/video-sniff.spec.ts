import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sniffVideoContainer } from '../src/modules/footage/video-sniff'

describe('video sniff', () => {
  let dir: string

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'fcs-sniff-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('detects mp4 and mov ftyp brands', async () => {
    const mp4 = path.join(dir, 'a.mp4')
    const mov = path.join(dir, 'a.mov')
    await writeFile(mp4, ftyp('isom'))
    await writeFile(mov, ftyp('qt  '))
    expect(await sniffVideoContainer(mp4)).toBe('mp4')
    expect(await sniffVideoContainer(mov)).toBe('mov')
  })

  it('detects ebml as mkv/webm family and rejects text', async () => {
    const mkv = path.join(dir, 'a.mkv')
    const txt = path.join(dir, 'a.txt')
    await writeFile(mkv, Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00, 0x00, 0x00, 0x00]))
    await writeFile(txt, 'hello world this is not video')
    expect(await sniffVideoContainer(mkv)).toBe('mkv')
    expect(await sniffVideoContainer(txt)).toBeNull()
  })
})

function ftyp(brand: string) {
  const buf = Buffer.alloc(12)
  buf.writeUInt32BE(0, 0)
  buf.write('ftyp', 4)
  buf.write(brand, 8)
  return buf
}

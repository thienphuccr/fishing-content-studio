import type { Request, Response } from 'express'
import fs from 'node:fs'
import { stat } from 'node:fs/promises'

export async function sendMp4WithRange(req: Request, res: Response, filePath: string) {
  const info = await stat(filePath)
  const size = info.size
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Content-Type', 'video/mp4')
  res.setHeader('Cache-Control', 'private, no-store')

  const range = req.headers.range
  if (!range) {
    res.setHeader('Content-Length', size)
    fs.createReadStream(filePath).pipe(res)
    return
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range)
  if (!match) {
    res.status(416).setHeader('Content-Range', `bytes */${size}`).end()
    return
  }
  const start = match[1] ? Number(match[1]) : 0
  const end = match[2] ? Number(match[2]) : size - 1
  if (!Number.isInteger(start) || !Number.isInteger(end) || start > end || start >= size) {
    res.status(416).setHeader('Content-Range', `bytes */${size}`).end()
    return
  }
  const safeEnd = Math.min(end, size - 1)
  res.status(206)
  res.setHeader('Content-Range', `bytes ${start}-${safeEnd}/${size}`)
  res.setHeader('Content-Length', safeEnd - start + 1)
  fs.createReadStream(filePath, { start, end: safeEnd }).pipe(res)
}

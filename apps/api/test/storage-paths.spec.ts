import { afterEach, describe, expect, it } from 'vitest'
import path from 'node:path'
import { assertInsideStorage, jobOutputFile, jobSubtitlesFile, jobVoiceFile, storageRoot } from '../src/modules/video-jobs/storage-paths'

describe('video storage paths', () => {
  const previous = process.env.STORAGE_ROOT

  afterEach(() => {
    if (previous === undefined) delete process.env.STORAGE_ROOT
    else process.env.STORAGE_ROOT = previous
  })

  it('keeps output under storage/users/{userId}/jobs/{jobId}/', () => {
    process.env.STORAGE_ROOT = path.resolve('C:\\tmp\\fcs-storage')
    const file = jobOutputFile('user-1', 'job-1')
    expect(file.replace(/\\/g, '/')).toMatch(/users\/user-1\/jobs\/job-1\/output\.mp4$/)
    expect(jobVoiceFile('user-1', 'job-1').replace(/\\/g, '/')).toMatch(/users\/user-1\/jobs\/job-1\/voice\.wav$/)
    expect(jobSubtitlesFile('user-1', 'job-1').replace(/\\/g, '/')).toMatch(/users\/user-1\/jobs\/job-1\/subtitles\.ass$/)
    expect(assertInsideStorage(file)).toBe(path.resolve(file))
  })

  it('rejects path traversal', () => {
    process.env.STORAGE_ROOT = path.resolve('/tmp/fcs-storage')
    expect(() => jobOutputFile('..', 'job-1')).toThrow(/không hợp lệ/i)
    expect(() => assertInsideStorage(path.join(storageRoot(), '..', 'etc', 'passwd'))).toThrow(/ngoài storage/)
  })
})

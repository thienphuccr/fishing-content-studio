import { describe, expect, it } from 'vitest'
import { videoJobCanDelete } from './video-job-delete'

describe('videoJobCanDelete', () => {
  it('allows completed or failed jobs only', () => {
    expect(videoJobCanDelete('PREVIEW_READY')).toBe(true)
    expect(videoJobCanDelete('FAILED')).toBe(true)
    expect(videoJobCanDelete('QUEUED')).toBe(false)
    expect(videoJobCanDelete('SYNTHESIZING')).toBe(false)
    expect(videoJobCanDelete('RENDERING')).toBe(false)
  })
})
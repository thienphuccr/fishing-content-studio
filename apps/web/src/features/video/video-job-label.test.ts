import { describe, expect, it } from 'vitest'
import { videoJobDisplayTitle, videoJobIdeaTitle, videoJobScriptTitle } from './video-job-label'
import type { VideoJob } from '@/types/api'

const base: VideoJob = {
  id: 'job-1',
  userId: 'u1',
  renderKind: 'SCRIPT_IMAGES',
  footageAssetId: null,
  scriptId: 's1',
  status: 'PREVIEW_READY',
  overlayText: '',
  narration: '',
  voiceName: 'vi-VN-HoaiMyNeural',
  audioDurationMs: 0,
  lastError: '',
  attempts: 0,
  workerId: null,
  claimedAt: null,
  startedAt: null,
  finishedAt: null,
  createdAt: '',
  updatedAt: '',
}

describe('video-job-label', () => {
  it('prefers script title for display', () => {
    expect(
      videoJobDisplayTitle({
        ...base,
        script: { id: 's1', title: 'Kịch bản câu đêm', ideaId: 'i1', idea: { id: 'i1', title: 'Idea' } },
      }),
    ).toBe('Kịch bản câu đêm')
  })

  it('exposes idea and script sources', () => {
    const job = {
      ...base,
      script: { id: 's1', title: 'Script', ideaId: 'i1', idea: { id: 'i1', title: 'Chủ đề gốc' } },
    }
    expect(videoJobScriptTitle(job)).toBe('Script')
    expect(videoJobIdeaTitle(job)).toBe('Chủ đề gốc')
    expect(videoJobIdeaTitle({ ...job, script: { id: 's1', title: 'S', ideaId: null } })).toBeNull()
  })
})
import { describe, expect, it } from 'vitest'
import { UNNAMED_VIDEO_LABEL } from '@fcs/shared'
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
  showSubtitles: true,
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
  it('prefers stored job title', () => {
    expect(
      videoJobDisplayTitle({
        ...base,
        videoTitle: 'Tên đã lưu',
        script: {
          id: 's1',
          title: 'Kịch bản',
          ideaId: 'i1',
          idea: { id: 'i1', title: 'Chủ đề' },
        },
      }),
    ).toBe('Tên đã lưu')
  })

  it('uses idea title before script title', () => {
    expect(
      videoJobDisplayTitle({
        ...base,
        script: {
          id: 's1',
          title: 'Kịch bản câu đêm',
          ideaId: 'i1',
          idea: { id: 'i1', title: '3 mẹo câu đêm' },
        },
      }),
    ).toBe('3 mẹo câu đêm')
  })

  it('falls back for orphan job', () => {
    expect(videoJobDisplayTitle({ ...base, scriptId: null, script: null })).toBe(UNNAMED_VIDEO_LABEL)
    expect(
      videoJobDisplayTitle({
        ...base,
        renderKind: 'SINGLE_FOOTAGE',
        footage: { id: 'f1', originalName: 'upload.mp4' } as VideoJob['footage'],
      }),
    ).toBe('upload.mp4')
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
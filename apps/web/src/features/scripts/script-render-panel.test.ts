import { describe, expect, it, vi } from 'vitest'
import { renderScriptVideo } from './api'

vi.mock('@/lib/api', () => ({
  apiClient: {
    post: vi.fn(),
  },
}))

import { apiClient } from '@/lib/api'

describe('renderScriptVideo subtitle option (5.8.4)', () => {
  it('sends showSubtitles false by default', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: 'job-1', showSubtitles: false } })
    await renderScriptVideo('script-1')
    expect(apiClient.post).toHaveBeenCalledWith(
      '/scripts/script-1/render-video',
      { showSubtitles: false },
      expect.any(Object),
    )
  })

  it('sends showSubtitles false when disabled', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: 'job-2', showSubtitles: false } })
    await renderScriptVideo('script-1', { showSubtitles: false })
    expect(apiClient.post).toHaveBeenCalledWith(
      '/scripts/script-1/render-video',
      { showSubtitles: false },
      expect.any(Object),
    )
  })

  it('sends transition preset when chosen', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { id: 'job-3' } })
    await renderScriptVideo('script-1', { transitionPreset: 'dynamic' })
    expect(apiClient.post).toHaveBeenCalledWith(
      '/scripts/script-1/render-video',
      { showSubtitles: false, transitionPreset: 'dynamic' },
      expect.any(Object),
    )
  })
})
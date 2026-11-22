import { describe, expect, it } from 'vitest'
import {
  ASS_FONT_SIZE,
  ASS_MARGIN_V,
  ASS_PLAY_RES_X,
  ASS_PLAY_RES_Y,
  buildAssDocument,
  buildCues,
  formatAssTime,
} from '../src/modules/video-jobs/ass-subtitles'
import { FAKE_TTS_WORDS } from '../src/modules/tts/fake-tts.adapter'

describe('ASS subtitles', () => {
  it('keeps Vietnamese Unicode and real WordBoundary times, not an even split', () => {
    const audioDurationMs = 1500
    const cues = buildCues(FAKE_TTS_WORDS, audioDurationMs)
    expect(cues.length).toBeGreaterThan(0)
    expect(cues.every((cue) => cue.endMs <= audioDurationMs)).toBe(true)
    expect(cues[0].startMs).toBe(40)
    expect(cues[cues.length - 1].endMs).toBe(1500)
    const joined = cues.map((cue) => cue.text).join(' ')
    expect(joined).toContain('Câu')
    expect(joined).toContain('mực')
    expect(joined).toContain('đêm')
    expect(joined).toContain('bờ.')
    const durations = FAKE_TTS_WORDS.map((word) => word.durationMs)
    expect(new Set(durations).size).toBeGreaterThan(1)
    const even = Math.round(audioDurationMs / FAKE_TTS_WORDS.length)
    expect(durations.every((duration) => duration === even)).toBe(false)
  })

  it('wraps long Vietnamese lines to at most two ASS lines and caps at audio duration', () => {
    const words = [
      { text: 'Buổi', offsetMs: 0, durationMs: 200 },
      { text: 'tối', offsetMs: 200, durationMs: 180 },
      { text: 'câu', offsetMs: 400, durationMs: 160 },
      { text: 'mực', offsetMs: 580, durationMs: 220 },
      { text: 'ven', offsetMs: 820, durationMs: 140 },
      { text: 'bờ', offsetMs: 980, durationMs: 150 },
      { text: 'cần', offsetMs: 1150, durationMs: 140 },
      { text: 'đèn', offsetMs: 1310, durationMs: 180 },
      { text: 'pin', offsetMs: 1510, durationMs: 200 },
      { text: 'và', offsetMs: 1730, durationMs: 120 },
      { text: 'mồi', offsetMs: 1870, durationMs: 160 },
      { text: 'tươi.', offsetMs: 2050, durationMs: 400 },
    ]
    const cues = buildCues(words, 2200)
    expect(cues.every((cue) => cue.endMs <= 2200)).toBe(true)
    expect(cues.every((cue) => cue.text.split('\\N').length <= 2)).toBe(true)
    expect(cues.some((cue) => cue.text.includes('mực') || cue.text.includes('tươi'))).toBe(true)
    const ass = buildAssDocument(cues)
    expect(ass).toContain(`PlayResX: ${ASS_PLAY_RES_X}`)
    expect(ass).toContain(`PlayResY: ${ASS_PLAY_RES_Y}`)
    expect(ass).toContain('Alignment,')
    expect(ass).toMatch(/MarginV, Encoding/)
    expect(ass).toContain('MarginV, Encoding')
    expect(ass).toContain(`,2,72,72,${ASS_MARGIN_V},1`)
    expect(ass).toContain(`,Arial,${ASS_FONT_SIZE},`)
    expect(ass).toContain('Dialogue:')
  })

  it('formats ASS timestamps from milliseconds', () => {
    expect(formatAssTime(40)).toBe('0:00:00.04')
    expect(formatAssTime(1500)).toBe('0:00:01.50')
    expect(formatAssTime(61_234)).toBe('0:01:01.23')
  })
})

import { VideoTransitionPreset as DbPreset } from '@prisma/client'
import {
  DEFAULT_VIDEO_TRANSITION_PRESET,
  normalizeVideoTransitionPreset,
  type VideoTransitionPreset,
} from '../../media/video-transition-presets'

const TO_DB: Record<VideoTransitionPreset, DbPreset> = {
  none: DbPreset.NONE,
  gentle: DbPreset.GENTLE,
  dynamic: DbPreset.DYNAMIC,
  light_rotate: DbPreset.LIGHT_ROTATE,
  random: DbPreset.RANDOM,
}

const FROM_DB: Record<DbPreset, VideoTransitionPreset> = {
  [DbPreset.NONE]: 'none',
  [DbPreset.GENTLE]: 'gentle',
  [DbPreset.DYNAMIC]: 'dynamic',
  [DbPreset.LIGHT_ROTATE]: 'light_rotate',
  [DbPreset.RANDOM]: 'random',
}

export function videoTransitionPresetToDb(raw?: string | null): DbPreset {
  return TO_DB[normalizeVideoTransitionPreset(raw ?? DEFAULT_VIDEO_TRANSITION_PRESET)]
}

export function videoTransitionPresetFromDb(value: DbPreset): VideoTransitionPreset {
  return FROM_DB[value] ?? DEFAULT_VIDEO_TRANSITION_PRESET
}
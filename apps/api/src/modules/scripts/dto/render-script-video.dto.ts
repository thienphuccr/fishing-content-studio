import { Transform } from 'class-transformer'
import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator'
import { VIDEO_TRANSITION_PRESETS } from '../../../media/video-transition-presets'

export class RenderScriptVideoDto {
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null) return true
    if (value === false || value === 'false' || value === 0 || value === '0') return false
    return true
  })
  @IsBoolean()
  showSubtitles?: boolean

  @IsOptional()
  @IsString()
  @IsIn([...VIDEO_TRANSITION_PRESETS])
  transitionPreset?: string
}
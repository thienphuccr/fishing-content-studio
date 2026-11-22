import { Transform } from 'class-transformer'
import { IsBoolean, IsOptional } from 'class-validator'

export class RenderScriptVideoDto {
  @IsOptional()
  @Transform(({ value }) => {
    if (value === undefined || value === null) return true
    if (value === false || value === 'false' || value === 0 || value === '0') return false
    return true
  })
  @IsBoolean()
  showSubtitles?: boolean
}
import { Transform } from 'class-transformer'
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator'
import { DEFAULT_TTS_VOICE, MAX_NARRATION_CHARS } from '../../tts/tts.types'

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

export class CreateVideoJobDto {
  @IsOptional()
  @IsUUID()
  footageId?: string

  @IsOptional()
  @IsString()
  @MaxLength(80)
  overlayText?: string

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(MAX_NARRATION_CHARS)
  narration?: string

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @IsIn([DEFAULT_TTS_VOICE])
  voiceName?: string
}

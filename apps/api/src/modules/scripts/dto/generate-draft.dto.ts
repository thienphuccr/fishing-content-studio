import { VISUAL_STYLES } from '@fcs/shared'
import { Transform, Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator'

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value

export class GenerateDraftDto {
  @IsOptional()
  @IsUUID()
  ideaId?: string

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(200)
  topic?: string

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(15)
  @Max(60)
  targetDurationSec?: number

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(3)
  @Max(15)
  maxScenes?: number

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn([...VISUAL_STYLES])
  visualStyle?: string
}
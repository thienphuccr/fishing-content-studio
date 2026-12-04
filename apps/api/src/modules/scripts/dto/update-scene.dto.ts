import { SceneRenderMediaKind } from '@prisma/client'
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateIf } from 'class-validator'

export class UpdateSceneDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  sceneOrder?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  duration?: number

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  narration?: string

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  visualDescription?: string

  @IsOptional()
  @IsString()
  @MaxLength(1800)
  imagePromptEn?: string

  @IsOptional()
  @IsString()
  @MaxLength(200)
  screenText?: string

  @IsOptional()
  @IsString()
  @MaxLength(50)
  transition?: string

  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsUUID('4')
  footageAssetId?: string | null

  @IsOptional()
  @IsEnum(SceneRenderMediaKind)
  renderMediaKind?: SceneRenderMediaKind

  @IsOptional()
  @IsBoolean()
  keepFootageAudio?: boolean

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  footageAudioVolumePercent?: number

  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsUUID('4')
  generatedImageAssetId?: string | null
}

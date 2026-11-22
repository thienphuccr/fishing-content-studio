import { ScriptProductionMode, ScriptStatus } from '@prisma/client'
import { Type } from 'class-transformer'
import {
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator'

export class CreateScriptSceneDto {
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
}

export class CreateScriptDto {
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string

  @IsOptional()
  @IsUUID()
  ideaId?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  hook?: string

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  introduction?: string

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  mainContent?: string

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  conclusion?: string

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  caption?: string

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[]

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(600)
  estimatedDuration?: number

  @IsOptional()
  @IsString()
  @MaxLength(50)
  voiceStyle?: string

  @IsOptional()
  @IsEnum(ScriptStatus)
  status?: ScriptStatus

  @IsOptional()
  @IsEnum(ScriptProductionMode)
  productionMode?: ScriptProductionMode

  @IsOptional()
  @IsUUID()
  sourceFootageId?: string | null

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateScriptSceneDto)
  scenes?: CreateScriptSceneDto[]
}

import { ScriptProductionMode, ScriptStatus } from '@prisma/client'
import { IsArray, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator'

export class UpdateScriptDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string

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

  /** Phần Mở đầu do user chỉnh — server ghép lại metadata nhúng (ENVIRONMENT_PLAN, PRODUCTION_LOCK, …). */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  introductionBody?: string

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
}

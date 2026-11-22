import { IdeaCategory, IdeaPriority, IdeaSource, IdeaStatus } from '@prisma/client'
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class UpdateIdeaDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string

  @IsOptional()
  @IsEnum(IdeaCategory)
  category?: IdeaCategory

  @IsOptional()
  @IsString()
  @MaxLength(200)
  targetAudience?: string

  @IsOptional()
  @IsString()
  @MaxLength(500)
  contentAngle?: string

  @IsOptional()
  @IsEnum(IdeaPriority)
  priority?: IdeaPriority

  @IsOptional()
  @IsEnum(IdeaStatus)
  status?: IdeaStatus

  @IsOptional()
  @IsEnum(IdeaSource)
  source?: IdeaSource

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string
}

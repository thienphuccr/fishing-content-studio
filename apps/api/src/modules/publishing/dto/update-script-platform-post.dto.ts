import { PostStatus } from '@prisma/client'
import { IsArray, IsDateString, IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class UpdateScriptPlatformPostDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  caption?: string

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[]

  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus

  @IsOptional()
  @IsDateString()
  scheduledAt?: string | null

  @IsOptional()
  @IsDateString()
  publishedAt?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  postUrl?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(200)
  externalPostId?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string
}
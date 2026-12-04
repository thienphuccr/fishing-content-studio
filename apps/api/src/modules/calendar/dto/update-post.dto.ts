import { PostPlatform, PostStatus } from '@prisma/client'
import { IsArray, IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator'

export class UpdatePostDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title?: string

  @IsOptional()
  @IsEnum(PostPlatform)
  platform?: PostPlatform

  @IsOptional()
  @IsUUID()
  scriptId?: string | null

  @IsOptional()
  @IsDateString()
  scheduledAt?: string | null

  @IsOptional()
  @IsDateString()
  publishedAt?: string | null

  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus

  @IsOptional()
  @IsString()
  @MaxLength(200)
  externalPostId?: string | null

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  caption?: string

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  hashtags?: string[]

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  postUrl?: string
}

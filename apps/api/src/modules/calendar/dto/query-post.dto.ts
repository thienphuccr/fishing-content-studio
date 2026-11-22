import { PostPlatform, PostStatus } from '@prisma/client'
import { IsDateString, IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const POST_SORT_FIELDS = ['createdAt', 'updatedAt', 'title', 'scheduledAt', 'publishedAt', 'status'] as const
export type PostSortField = (typeof POST_SORT_FIELDS)[number]

export class QueryPostDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(POST_SORT_FIELDS)
  declare sort?: PostSortField

  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus

  @IsOptional()
  @IsEnum(PostPlatform)
  platform?: PostPlatform

  @IsOptional()
  @IsUUID()
  scriptId?: string

  @IsOptional()
  @IsDateString()
  from?: string

  @IsOptional()
  @IsDateString()
  to?: string
}

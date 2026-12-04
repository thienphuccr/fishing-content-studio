import { PostPlatform } from '@prisma/client'
import { IsDateString, IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const ANALYTICS_SORT_FIELDS = [
  'recordedAt',
  'createdAt',
  'views',
  'likes',
  'comments',
  'shares',
  'saves',
  'clicks',
  'orders',
  'revenue',
] as const
export type AnalyticsSortField = (typeof ANALYTICS_SORT_FIELDS)[number]

export class QueryAnalyticsDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(ANALYTICS_SORT_FIELDS)
  declare sort?: AnalyticsSortField

  @IsOptional()
  @IsUUID()
  contentPostId?: string

  @IsOptional()
  @IsDateString()
  from?: string

  @IsOptional()
  @IsDateString()
  to?: string

  @IsOptional()
  @IsEnum(PostPlatform)
  platform?: PostPlatform
}

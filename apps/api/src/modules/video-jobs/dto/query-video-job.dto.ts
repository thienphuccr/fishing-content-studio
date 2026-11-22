import { IsIn, IsOptional, IsUUID } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const VIDEO_JOB_SORT_FIELDS = ['createdAt', 'updatedAt'] as const
export type VideoJobSortField = (typeof VIDEO_JOB_SORT_FIELDS)[number]

export class QueryVideoJobDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(VIDEO_JOB_SORT_FIELDS)
  declare sort?: VideoJobSortField

  @IsOptional()
  @IsUUID()
  scriptId?: string
}

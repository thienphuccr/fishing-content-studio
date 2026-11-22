import { IsIn, IsOptional } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const FOOTAGE_SORT_FIELDS = ['createdAt', 'originalName', 'durationMs', 'sizeBytes'] as const
export type FootageSortField = (typeof FOOTAGE_SORT_FIELDS)[number]

export class QueryFootageDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(FOOTAGE_SORT_FIELDS)
  declare sort?: FootageSortField
}

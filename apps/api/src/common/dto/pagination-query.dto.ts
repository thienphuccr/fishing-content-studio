import { Type } from 'class-transformer'
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator'
import { DEFAULT_LIMIT, DEFAULT_PAGE, MAX_LIMIT } from '../pagination'

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = DEFAULT_PAGE

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_LIMIT)
  limit: number = DEFAULT_LIMIT

  @IsOptional()
  @IsIn(['asc', 'desc'])
  order: 'asc' | 'desc' = 'desc'

  @IsOptional()
  @Type(() => String)
  @IsString()
  sort?: string

  @IsOptional()
  @Type(() => String)
  @IsString()
  search?: string
}

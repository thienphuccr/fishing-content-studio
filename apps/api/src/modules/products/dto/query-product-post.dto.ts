import { IsIn, IsOptional, IsUUID } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const PRODUCT_POST_SORT_FIELDS = ['createdAt'] as const

export class QueryProductPostDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(PRODUCT_POST_SORT_FIELDS)
  declare sort?: 'createdAt'

  @IsOptional()
  @IsUUID()
  productId?: string

  @IsOptional()
  @IsUUID()
  contentPostId?: string
}

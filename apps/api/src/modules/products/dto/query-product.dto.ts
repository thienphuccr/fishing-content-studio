import { ProductCategory, ProductStatus } from '@prisma/client'
import { IsEnum, IsIn, IsOptional } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const PRODUCT_SORT_FIELDS = ['createdAt', 'updatedAt', 'name', 'price', 'status'] as const
export type ProductSortField = (typeof PRODUCT_SORT_FIELDS)[number]

export class QueryProductDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(PRODUCT_SORT_FIELDS)
  declare sort?: ProductSortField

  @IsOptional()
  @IsEnum(ProductStatus)
  status?: ProductStatus

  @IsOptional()
  @IsEnum(ProductCategory)
  category?: ProductCategory
}

import { IsOptional, IsUUID } from 'class-validator'

export class UpdateProductPostDto {
  @IsOptional()
  @IsUUID()
  productId?: string

  @IsOptional()
  @IsUUID()
  contentPostId?: string
}

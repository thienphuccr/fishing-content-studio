import { IsUUID } from 'class-validator'

export class CreateProductPostDto {
  @IsUUID()
  productId!: string

  @IsUUID()
  contentPostId!: string
}

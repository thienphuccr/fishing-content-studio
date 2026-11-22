import { Equals, IsBoolean, IsDateString, IsOptional, IsString, MaxLength } from 'class-validator'

export class MarkScriptPublishedDto {
  @IsBoolean()
  @Equals(true, { message: 'Cần xác nhận thao tác.' })
  confirm!: boolean

  @IsOptional()
  @IsDateString()
  publishedAt?: string

  @IsOptional()
  @IsString()
  @MaxLength(2048)
  tiktokUrl?: string
}
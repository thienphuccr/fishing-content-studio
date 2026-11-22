import { Type } from 'class-transformer'
import { IsDateString, IsOptional, IsString, IsUUID } from 'class-validator'

export class QueryAnalyticsSummaryDto {
  @IsOptional()
  @Type(() => String)
  @IsString()
  search?: string

  @IsOptional()
  @IsUUID()
  contentPostId?: string

  @IsOptional()
  @IsDateString()
  from?: string

  @IsOptional()
  @IsDateString()
  to?: string
}

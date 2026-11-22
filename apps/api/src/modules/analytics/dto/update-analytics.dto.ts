import { IsDateString, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator'

export class UpdateAnalyticsDto {
  @IsOptional()
  @IsDateString()
  recordedAt?: string

  @IsOptional()
  @IsInt()
  @Min(0)
  views?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  likes?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  comments?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  shares?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  saves?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  clicks?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  orders?: number

  @IsOptional()
  @IsInt()
  @Min(0)
  revenue?: number

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string
}

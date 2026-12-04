import { IsDateString, IsInt, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator'

export class UpdateAnalyticsDto {
  @IsOptional()
  @IsDateString()
  recordedAt?: string

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  views?: number | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  likes?: number | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  comments?: number | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  shares?: number | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  saves?: number | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  clicks?: number | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  orders?: number | null

  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsInt()
  @Min(0)
  revenue?: number | null

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string
}
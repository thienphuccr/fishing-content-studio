import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator'

export class UpdateDraftRecoveryDto {
  @IsOptional()
  @IsString()
  @MaxLength(1_000_000)
  rawGeminiText?: string

  @IsOptional()
  @IsObject()
  workingJson?: Record<string, unknown>
}
import { IsBoolean, IsOptional, IsUUID } from 'class-validator'

export class ApplyDraftRecoveryDto {
  @IsBoolean()
  confirm!: true

  @IsOptional()
  @IsUUID()
  targetScriptId?: string
}
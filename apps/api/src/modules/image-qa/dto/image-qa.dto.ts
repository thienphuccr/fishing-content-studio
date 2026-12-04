import { IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, MaxLength, Min } from 'class-validator'

const APPROVALS = ['APPROVED', 'NEEDS_FIX', 'OVERRIDE_FAIL', 'PENDING'] as const
const FEEDBACK_KINDS = ['CONFIRMED_ERROR', 'FALSE_POSITIVE', 'OVERRIDE_FAIL', 'FIXED_OK'] as const

export class ImageQaRunBodyDto {
  @IsOptional()
  @IsBoolean()
  force?: boolean

  /** Chỉ QA ảnh UNCHECKED/STALE/ERROR (batch). */
  @IsOptional()
  @IsBoolean()
  onlyMissing?: boolean
}

export class ImageQaApprovalDto {
  @IsIn(APPROVALS)
  approval!: (typeof APPROVALS)[number]

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  overrideReason?: string
}

export class ImageQaApprovalParamDto {
  @IsUUID()
  runId!: string
}

export class ImageQaFeedbackDto {
  @IsIn(FEEDBACK_KINDS)
  kind!: (typeof FEEDBACK_KINDS)[number]

  @IsOptional()
  @IsInt()
  @Min(0)
  findingIndex?: number
}
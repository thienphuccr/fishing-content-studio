import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'

export class SaveEnvironmentPlanDto {
  @IsIn(['AUTO', 'MANUAL'])
  mode!: 'AUTO' | 'MANUAL'

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  primaryEnvironment?: string

  @IsOptional()
  @IsString()
  @MaxLength(400)
  environmentDescription?: string

  @IsOptional()
  @IsBoolean()
  applyPrompts?: boolean

  @IsOptional()
  @IsBoolean()
  confirmImpact?: boolean
}

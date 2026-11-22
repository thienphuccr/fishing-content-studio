import { Transform } from 'class-transformer'
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, Max, Min } from 'class-validator'
import { CONTENT_PILLARS, isContentPillar } from '@fcs/shared'

export class SuggestIdeasDto {
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @Transform(({ value }) => {
    if (value == null) return undefined
    const arr = Array.isArray(value) ? value : [value]
    return arr.map(String).filter((p) => isContentPillar(p))
  })
  pillars?: (typeof CONTENT_PILLARS)[number][]

  @IsInt()
  @Min(1)
  @Max(12)
  count = 3
}
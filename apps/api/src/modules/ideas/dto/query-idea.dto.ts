import { CONTENT_PILLARS, isContentPillar } from '@fcs/shared'
import { IdeaCategory, IdeaPriority, IdeaSource, IdeaStatus } from '@prisma/client'
import { IsEnum, IsIn, IsOptional, IsString } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const IDEA_SORT_FIELDS = ['createdAt', 'updatedAt', 'title', 'priority', 'status'] as const
export type IdeaSortField = (typeof IDEA_SORT_FIELDS)[number]

export class QueryIdeaDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(IDEA_SORT_FIELDS)
  declare sort?: IdeaSortField

  @IsOptional()
  @IsEnum(IdeaCategory)
  category?: IdeaCategory

  @IsOptional()
  @IsEnum(IdeaStatus)
  status?: IdeaStatus

  @IsOptional()
  @IsEnum(IdeaPriority)
  priority?: IdeaPriority

  @IsOptional()
  @IsEnum(IdeaSource)
  source?: IdeaSource

  /** Lọc theo dòng `contentPillar=` trong notes — không đổi schema. */
  @IsOptional()
  @IsString()
  @IsIn([...CONTENT_PILLARS])
  pillar?: (typeof CONTENT_PILLARS)[number]
}

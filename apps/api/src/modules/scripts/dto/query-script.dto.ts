import { PostPlatform, PostStatus, ScriptStatus } from '@prisma/client'
import { IsEnum, IsIn, IsOptional, IsUUID } from 'class-validator'
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto'

export const SCRIPT_SORT_FIELDS = ['createdAt', 'updatedAt', 'title', 'estimatedDuration', 'status'] as const
export type ScriptSortField = (typeof SCRIPT_SORT_FIELDS)[number]

export class QueryScriptDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(SCRIPT_SORT_FIELDS)
  declare sort?: ScriptSortField

  @IsOptional()
  @IsEnum(ScriptStatus)
  status?: ScriptStatus

  @IsOptional()
  @IsUUID()
  ideaId?: string

  @IsOptional()
  @IsEnum(PostPlatform)
  publishPlatform?: PostPlatform

  @IsOptional()
  @IsEnum(PostStatus)
  publishPostStatus?: PostStatus
}

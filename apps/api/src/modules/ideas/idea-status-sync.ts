import { IdeaStatus, Prisma, ScriptStatus } from '@prisma/client'

type DbLike = Pick<Prisma.TransactionClient, 'idea' | 'script'>

const PRODUCTION_SOURCES: IdeaStatus[] = [IdeaStatus.BACKLOG, IdeaStatus.SELECTED]

/** Gợi ý trạng thái khi backfill (không hạ COMPLETED/ARCHIVED). */
export function backfillTargetIdeaStatus(
  current: IdeaStatus,
  scriptCount: number,
  publishedCount: number,
): IdeaStatus | null {
  if (current === IdeaStatus.ARCHIVED || current === IdeaStatus.COMPLETED) return null
  if (scriptCount <= 0) return null
  if (publishedCount > 0) return IdeaStatus.COMPLETED
  if (PRODUCTION_SOURCES.includes(current)) return IdeaStatus.IN_PRODUCTION
  return null
}

/** Sau khi Script (có ideaId) lưu thành công. */
export async function syncIdeaAfterScriptCreated(db: DbLike, userId: string, ideaId: string): Promise<number> {
  const result = await db.idea.updateMany({
    where: {
      id: ideaId,
      userId,
      status: { in: PRODUCTION_SOURCES },
    },
    data: { status: IdeaStatus.IN_PRODUCTION },
  })
  return result.count
}

/** Sau mark-published — chỉ khi có ≥1 Script PUBLISHED gắn ideaId. */
export async function syncIdeaAfterMarkPublished(db: DbLike, userId: string, ideaId: string): Promise<number> {
  const published = await db.script.count({
    where: { userId, ideaId, status: ScriptStatus.PUBLISHED },
  })
  if (published < 1) return 0
  const result = await db.idea.updateMany({
    where: {
      id: ideaId,
      userId,
      status: { notIn: [IdeaStatus.ARCHIVED, IdeaStatus.COMPLETED] },
    },
    data: { status: IdeaStatus.COMPLETED },
  })
  return result.count
}
import { ConflictException, NotFoundException } from '@nestjs/common'
import { DraftRecoveryStatus, Prisma } from '@prisma/client'
import type { DraftRecovery } from '@prisma/client'

type Tx = Prisma.TransactionClient

/** Khóa hàng recovery PENDING — serialize apply đồng thời. */
export async function lockPendingDraftRecoveryOrThrow(
  tx: Tx,
  recoveryId: string,
  userId: string,
): Promise<DraftRecovery> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT id
    FROM "DraftRecovery"
    WHERE id = CAST(${recoveryId} AS uuid)
      AND "userId" = CAST(${userId} AS uuid)
      AND status = CAST(${DraftRecoveryStatus.PENDING} AS "DraftRecoveryStatus")
    FOR UPDATE
  `)
  if (rows.length === 0) {
    throw new ConflictException('Recovery đã được áp dụng hoặc không còn chờ xử lý.')
  }
  const row = await tx.draftRecovery.findFirst({ where: { id: recoveryId, userId } })
  if (!row) {
    throw new NotFoundException('Không tìm thấy draft recovery.')
  }
  if (row.status !== DraftRecoveryStatus.PENDING) {
    throw new ConflictException('Recovery đã được áp dụng hoặc không còn chờ xử lý.')
  }
  return row
}

export async function lockScriptForUserOrThrow(tx: Tx, scriptId: string, userId: string) {
  const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
    SELECT id
    FROM "Script"
    WHERE id = CAST(${scriptId} AS uuid)
      AND "userId" = CAST(${userId} AS uuid)
    FOR UPDATE
  `)
  if (rows.length === 0) {
    throw new NotFoundException('Không tìm thấy kịch bản.')
  }
  return tx.script.findFirstOrThrow({ where: { id: scriptId, userId } })
}

/** Đánh dấu RECOVERED chỉ khi vẫn PENDING — phòng thủ kép sau FOR UPDATE. */
export async function finalizeRecoveryRecovered(
  tx: Tx,
  recoveryId: string,
  userId: string,
  appliedScriptId: string,
) {
  const result = await tx.draftRecovery.updateMany({
    where: {
      id: recoveryId,
      userId,
      status: DraftRecoveryStatus.PENDING,
    },
    data: {
      status: DraftRecoveryStatus.RECOVERED,
      appliedScriptId,
      recoveredAt: new Date(),
    },
  })
  if (result.count !== 1) {
    throw new ConflictException('Recovery đã được áp dụng bởi yêu cầu khác.')
  }
}
import { BadRequestException } from '@nestjs/common'
import { ScriptStatus, VideoJobStatus } from '@prisma/client'
import fs from 'node:fs/promises'
import type { PrismaService } from '../../database/prisma.service'
import { assertInsideStorage, jobOutputFile } from '../video-jobs/storage-paths'

export const MARK_PUBLISH_NEED_READY_VIDEO =
  'Cần có video render thành công trước khi đánh dấu đã đăng.'

/** Có ít nhất một VideoJob PREVIEW_READY của script với output.mp4 tồn tại và > 0 byte. */
export async function scriptHasReadyVideoFile(
  prisma: PrismaService,
  userId: string,
  scriptId: string,
): Promise<boolean> {
  const jobs = await prisma.videoJob.findMany({
    where: { userId, scriptId, status: VideoJobStatus.PREVIEW_READY },
    select: { id: true },
    orderBy: [{ finishedAt: 'desc' }, { createdAt: 'desc' }],
  })
  for (const job of jobs) {
    const filePath = jobOutputFile(userId, job.id)
    assertInsideStorage(filePath)
    try {
      const stat = await fs.stat(filePath)
      if (stat.isFile() && stat.size > 0) return true
    } catch {
      // thử job PREVIEW_READY khác (vd. job mới FAILED nhưng job cũ còn file)
    }
  }
  return false
}

export async function assertScriptReadyVideoForMarkPublished(
  prisma: PrismaService,
  userId: string,
  scriptId: string,
  status: ScriptStatus,
) {
  if (status === ScriptStatus.PUBLISHED) return
  if (status !== ScriptStatus.APPROVED) {
    throw new BadRequestException('Chỉ kịch bản đã duyệt mới được đánh dấu đã đăng.')
  }
  const ready = await scriptHasReadyVideoFile(prisma, userId, scriptId)
  if (!ready) throw new BadRequestException(MARK_PUBLISH_NEED_READY_VIDEO)
}
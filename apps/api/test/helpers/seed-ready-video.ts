import { VideoJobStatus, type PrismaClient } from '@prisma/client'
import { mkdir, writeFile } from 'node:fs/promises'
import { jobDir, jobOutputFile } from '../../src/modules/video-jobs/storage-paths'

export async function seedReadyVideoJob(
  prisma: PrismaClient,
  userId: string,
  scriptId: string,
  bytes = 'fake-mp4-bytes',
) {
  const job = await prisma.videoJob.create({
    data: {
      userId,
      scriptId,
      status: VideoJobStatus.PREVIEW_READY,
      overlayText: '',
      narration: 'qa',
      voiceName: 'vi-VN-HoaiMyNeural',
    },
  })
  await mkdir(jobDir(userId, job.id), { recursive: true })
  await writeFile(jobOutputFile(userId, job.id), bytes)
  return job
}
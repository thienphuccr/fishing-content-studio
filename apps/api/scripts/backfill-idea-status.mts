/**
 * Backfill Idea.status theo Script liên kết (ideaId).
 * Mặc định dry-run; ghi DB chỉ khi --apply.
 * npx tsx apps/api/scripts/backfill-idea-status.mts [--apply]
 * Tuỳ chọn: SEED_EMAIL trong .env để giới hạn một user.
 */
import { config } from 'dotenv'
import { resolve } from 'node:path'
import { IdeaStatus, PrismaClient, ScriptStatus } from '@prisma/client'
import { backfillTargetIdeaStatus } from '../src/modules/ideas/idea-status-sync.ts'

config({ path: resolve(process.cwd(), '.env') })
config({ path: resolve(process.cwd(), '../../.env') })

const apply = process.argv.includes('--apply')
const prisma = new PrismaClient()

type ChangeRow = {
  ideaId: string
  userEmail: string
  title: string
  from: IdeaStatus
  to: IdeaStatus
  scriptCount: number
  publishedCount: number
}

async function main() {
  const emailFilter = process.env.SEED_EMAIL?.trim()
  let userIdFilter: string | undefined
  if (emailFilter) {
    const u = await prisma.user.findUnique({ where: { email: emailFilter }, select: { id: true, email: true } })
    if (!u) throw new Error(`Không tìm thấy user SEED_EMAIL=${emailFilter}`)
    userIdFilter = u.id
  }

  const ideas = await prisma.idea.findMany({
    where: userIdFilter ? { userId: userIdFilter } : {},
    select: {
      id: true,
      title: true,
      status: true,
      userId: true,
      user: { select: { email: true } },
    },
    orderBy: { createdAt: 'asc' },
  })

  const changes: ChangeRow[] = []
  let examined = 0

  for (const idea of ideas) {
    const scriptCount = await prisma.script.count({ where: { ideaId: idea.id } })
    if (scriptCount <= 0) continue
    examined += 1
    const publishedCount = await prisma.script.count({
      where: { ideaId: idea.id, status: ScriptStatus.PUBLISHED },
    })
    const target = backfillTargetIdeaStatus(idea.status, scriptCount, publishedCount)
    if (!target || target === idea.status) continue
    changes.push({
      ideaId: idea.id,
      userEmail: idea.user.email,
      title: idea.title,
      from: idea.status,
      to: target,
      scriptCount,
      publishedCount,
    })
  }

  if (apply && changes.length > 0) {
    await prisma.$transaction(
      changes.map((row) =>
        prisma.idea.updateMany({
          where: {
            id: row.ideaId,
            status: row.from,
          },
          data: { status: row.to },
        }),
      ),
    )
  }

  console.log(
    JSON.stringify(
      {
        mode: apply ? 'apply' : 'dry-run',
        database: process.env.DATABASE_URL?.replace(/:[^:@/]+@/, ':***@'),
        userFilter: emailFilter ?? null,
        ideasInScope: ideas.length,
        ideasWithScripts: examined,
        proposedChanges: changes.length,
        changes,
        applied: apply ? changes.length : 0,
      },
      null,
      2,
    ),
  )
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
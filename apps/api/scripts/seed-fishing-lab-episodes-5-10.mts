/**
 * Seed một lần: 6 ý tưởng Fishing Lab #5–#10.
 * User: SEED_EMAIL trong .env gốc (không hardcode userId).
 * Chạy: npm run build -w @fcs/shared && npx tsx apps/api/scripts/seed-fishing-lab-episodes-5-10.mts
 */
import { config } from 'dotenv'
import { resolve } from 'node:path'
import {
  IdeaCategory,
  IdeaPriority,
  IdeaSource,
  IdeaStatus,
  PrismaClient,
} from '@prisma/client'
import {
  normalizeTitleForDedupe,
  parseContentPillarFromNotes,
  type ContentPillar,
} from '../../../packages/shared/src/content-pillars.ts'
import {
  mergeIdeaNotesMetadata,
  parseLabEpisodeFromNotes,
  type ContentGoal,
} from '../../../packages/shared/src/idea-notes-metadata.ts'

config({ path: resolve(process.cwd(), '.env') })
config({ path: resolve(process.cwd(), '../../.env') })

type SeedRow = {
  labEpisode: number
  title: string
  contentPillar: ContentPillar
  category: IdeaCategory
  priority: IdeaPriority
  targetAudience: string
  contentAngle: string
  description: string
  contentGoal: ContentGoal
  extraNoteLines: string[]
}

const ROWS: SeedRow[] = [
  {
    labEpisode: 5,
    title: 'Vì sao cá thường tụ tập gần vật cản dưới nước?',
    contentPillar: 'FISH_DISCOVERY',
    category: IdeaCategory.FISH_SPECIES,
    priority: IdeaPriority.HIGH,
    targetAudience:
      'Người yêu thích câu cá nước ngọt, người mới câu và người muốn hiểu tập tính cá.',
    contentAngle:
      'Khám phá vai trò của cây chìm, đá, cọc và cấu trúc dưới nước đối với nơi trú ẩn, nguồn thức ăn và dòng nước.',
    description:
      'Giải thích vì sao một số loài cá thường xuất hiện quanh vật cản dưới nước. Phân biệt ảnh hưởng của loài cá, nhiệt độ, dòng chảy và điều kiện môi trường. Không khẳng định mọi loài cá đều thích vật cản.',
    contentGoal: 'attraction',
    extraNoteLines: ['contentFormat=discovery'],
  },
  {
    labEpisode: 6,
    title: '3 sai lầm khiến máy câu nhanh xuống cấp',
    contentPillar: 'FISHING_GEAR',
    category: IdeaCategory.FISHING_TIPS,
    priority: IdeaPriority.HIGH,
    targetAudience: 'Người sử dụng máy câu đứng và máy câu ngang, đặc biệt người mới.',
    contentAngle: 'Những thói quen bảo quản và sử dụng máy câu có thể khiến thiết bị nhanh hỏng.',
    description:
      'Phân tích ba sai lầm có cơ sở kỹ thuật, chẳng hạn bảo quản máy khi còn ẩm, vệ sinh sai cách hoặc sử dụng lực không phù hợp. Phân biệt máy câu nước ngọt và nước mặn; không khuyến khích tự tháo bộ phận phức tạp nếu không có kinh nghiệm.',
    contentGoal: 'knowledge',
    extraNoteLines: ['contentFormat=listicle', 'affiliatePotential=high'],
  },
  {
    labEpisode: 7,
    title: 'Cá lớn kéo mạnh, xử lý thế nào để hạn chế đứt dây?',
    contentPillar: 'FISHING',
    category: IdeaCategory.FISHING_TIPS,
    priority: IdeaPriority.HIGH,
    targetAudience: 'Người câu cá nước ngọt, người mới tập xử lý cá lớn.',
    contentAngle: 'Tình huống cá bất ngờ kéo mạnh và cách kiểm soát cần, dây, lực hãm.',
    description:
      'Minh họa tình huống cá lớn kéo dây đột ngột. Giải thích vai trò của drag, góc cần, sức chịu tải dây và cách giữ lực ổn định. Không hướng dẫn siết hãm tối đa hoặc giật cần quá mạnh.',
    contentGoal: 'attraction',
    extraNoteLines: ['contentFormat=scenario'],
  },
  {
    labEpisode: 8,
    title: 'Cùng một hồ, vì sao người câu được cá còn người khác thì không?',
    contentPillar: 'FISHING',
    category: IdeaCategory.FISHING_KNOWLEDGE,
    priority: IdeaPriority.MEDIUM,
    targetAudience: 'Người mới câu cá và người muốn cải thiện khả năng chọn điểm câu.',
    contentAngle: 'So sánh vị trí, độ sâu, thời điểm, loại mồi và cách trình bày mồi.',
    description:
      'Giải thích các yếu tố có thể khiến kết quả câu khác nhau ngay trong cùng một hồ. Không khẳng định một yếu tố đơn lẻ quyết định chắc chắn việc cá cắn câu.',
    contentGoal: 'engagement',
    extraNoteLines: ['contentFormat=comparison'],
  },
  {
    labEpisode: 9,
    title: 'Cá cảm nhận chuyển động trong nước bằng cách nào?',
    contentPillar: 'FISH_DISCOVERY',
    category: IdeaCategory.FISH_SPECIES,
    priority: IdeaPriority.HIGH,
    targetAudience:
      'Người yêu thích khám phá sinh học cá và người câu cá muốn hiểu cách cá phát hiện chuyển động.',
    contentAngle: 'Khám phá hệ đường bên (lateral line) và khả năng cảm nhận dao động nước ở cá.',
    description:
      'Giải thích vai trò của hệ đường bên trong việc cảm nhận chuyển động và thay đổi áp suất cục bộ của nước. Phân biệt với thị giác, thính giác và khứu giác; tránh khẳng định mọi loài có khả năng giống nhau.',
    contentGoal: 'attraction',
    extraNoteLines: ['contentFormat=discovery'],
  },
  {
    labEpisode: 10,
    title: 'Dây PE 4 sợi và 8 sợi khác nhau ở đâu?',
    contentPillar: 'FISHING_GEAR',
    category: IdeaCategory.GEAR_REVIEW,
    priority: IdeaPriority.HIGH,
    targetAudience: 'Người đang lựa chọn dây PE cho máy câu đứng, câu đáy và câu lure.',
    contentAngle:
      'So sánh cấu trúc bện, độ tròn, cảm giác sử dụng, độ ồn và độ bền trong các điều kiện khác nhau.',
    description:
      'Phân tích ưu nhược điểm thường gặp của PE 4 sợi và 8 sợi, đồng thời giải thích rằng chất lượng phụ thuộc cả vật liệu, công nghệ bện, lớp phủ và nhà sản xuất. Không mặc định PE 8 sợi luôn tốt hơn hoặc bền hơn PE 4 sợi.',
    contentGoal: 'knowledge',
    extraNoteLines: ['contentFormat=comparison', 'affiliatePotential=high'],
  },
]

function buildNotes(row: SeedRow): string {
  const body = row.extraNoteLines.join('\n')
  return mergeIdeaNotesMetadata(body, {
    contentPillar: row.contentPillar,
    labEpisode: row.labEpisode,
    contentGoal: row.contentGoal,
  })
}

async function findDuplicate(
  prisma: PrismaClient,
  userId: string,
  row: SeedRow,
): Promise<{ id: string; title: string; notes: string } | null> {
  const byEpisode = await prisma.idea.findMany({
    where: {
      userId,
      notes: { contains: `labEpisode=${row.labEpisode}` },
    },
    select: { id: true, title: true, notes: true },
  })
  if (byEpisode.length > 0) return byEpisode[0]!

  const wantKey = normalizeTitleForDedupe(row.title)
  const candidates = await prisma.idea.findMany({
    where: { userId },
    select: { id: true, title: true, notes: true },
  })
  return candidates.find((i) => normalizeTitleForDedupe(i.title) === wantKey) ?? null
}

async function main() {
  const email = process.env.SEED_EMAIL?.trim().toLowerCase()
  if (!email) {
    throw new Error('Thiếu SEED_EMAIL trong .env — không seed để tránh gán sai user.')
  }

  const prisma = new PrismaClient()
  try {
    const user = await prisma.user.findUnique({ where: { email } })
    if (!user) {
      throw new Error(`Không tìm thấy user với SEED_EMAIL=${email}. Chạy prisma db seed hoặc kiểm tra .env.`)
    }

    const userCount = await prisma.user.count()
    if (userCount > 1) {
      console.warn(`Cảnh báo: DB có ${userCount} user — chỉ ghi cho ${email}.`)
    }

    const results: Array<{
      episode: number
      action: 'created' | 'skipped'
      id: string
      title: string
      pillar: string | undefined
    }> = []

    for (const row of ROWS) {
      const dup = await findDuplicate(prisma, user.id, row)
      if (dup) {
        results.push({
          episode: row.labEpisode,
          action: 'skipped',
          id: dup.id,
          title: dup.title,
          pillar: parseContentPillarFromNotes(dup.notes),
        })
        continue
      }

      const created = await prisma.idea.create({
        data: {
          userId: user.id,
          title: row.title,
          description: row.description,
          category: row.category,
          targetAudience: row.targetAudience,
          contentAngle: row.contentAngle,
          priority: row.priority,
          status: IdeaStatus.BACKLOG,
          source: IdeaSource.MANUAL,
          notes: buildNotes(row),
        },
        select: { id: true, title: true, notes: true },
      })

      results.push({
        episode: row.labEpisode,
        action: 'created',
        id: created.id,
        title: created.title,
        pillar: parseContentPillarFromNotes(created.notes),
      })
    }

    const episodesPresent = new Set<number>()
    for (const r of results) episodesPresent.add(r.episode)
    for (const ep of [5, 6, 7, 8, 9, 10]) {
      if (!episodesPresent.has(ep)) {
        const extra = await prisma.idea.findMany({
          where: { userId: user.id, notes: { contains: `labEpisode=${ep}` } },
          select: { id: true },
        })
        if (extra[0]) episodesPresent.add(ep)
      }
    }

    console.log(
      JSON.stringify(
        {
          database: process.env.DATABASE_URL?.replace(/:[^:@/]+@/, ':***@'),
          targetUser: { id: user.id, email: user.email, displayName: user.displayName },
          results,
          episodesCovered: [...episodesPresent].sort((a, b) => a - b),
          created: results.filter((r) => r.action === 'created').length,
          skipped: results.filter((r) => r.action === 'skipped').length,
        },
        null,
        2,
      ),
    )

    for (const row of ROWS) {
      const hit = results.find((r) => r.episode === row.labEpisode)
      const notes =
        hit?.action === 'created'
          ? buildNotes(row)
          : (await prisma.idea.findUnique({ where: { id: hit!.id }, select: { notes: true } }))?.notes
      if (parseContentPillarFromNotes(notes ?? '') !== row.contentPillar) {
        throw new Error(`Episode ${row.labEpisode}: pillar mismatch after seed`)
      }
      if (parseLabEpisodeFromNotes(notes ?? '') !== row.labEpisode) {
        throw new Error(`Episode ${row.labEpisode}: labEpisode mismatch after seed`)
      }
    }
  } finally {
    await prisma.$disconnect()
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
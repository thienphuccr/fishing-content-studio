import { Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import { CreateIdeaDto } from './dto/create-idea.dto'
import { IDEA_SORT_FIELDS, QueryIdeaDto } from './dto/query-idea.dto'
import { UpdateIdeaDto } from './dto/update-idea.dto'

@Injectable()
export class IdeasService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: QueryIdeaDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where: Prisma.IdeaWhereInput = {
      userId,
      ...(query.category ? { category: query.category } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.priority ? { priority: query.priority } : {}),
      ...(query.source ? { source: query.source } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
              { notes: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.idea.findMany({
        where,
        orderBy: orderByField(query.sort, IDEA_SORT_FIELDS, 'updatedAt', query.order),
        skip,
        take,
      }),
      this.prisma.idea.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.idea.findFirst({ where: { id, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy ý tưởng.')
    return row
  }

  create(userId: string, dto: CreateIdeaDto) {
    return this.prisma.idea.create({
      data: {
        userId,
        title: dto.title.trim(),
        description: dto.description ?? '',
        category: dto.category,
        targetAudience: dto.targetAudience ?? '',
        contentAngle: dto.contentAngle ?? '',
        priority: dto.priority,
        status: dto.status,
        source: dto.source,
        notes: dto.notes ?? '',
      },
    })
  }

  async update(userId: string, id: string, dto: UpdateIdeaDto) {
    await this.get(userId, id)
    return this.prisma.idea.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title.trim() } : {}),
        ...(dto.description != null ? { description: dto.description } : {}),
        ...(dto.category != null ? { category: dto.category } : {}),
        ...(dto.targetAudience != null ? { targetAudience: dto.targetAudience } : {}),
        ...(dto.contentAngle != null ? { contentAngle: dto.contentAngle } : {}),
        ...(dto.priority != null ? { priority: dto.priority } : {}),
        ...(dto.status != null ? { status: dto.status } : {}),
        ...(dto.source != null ? { source: dto.source } : {}),
        ...(dto.notes != null ? { notes: dto.notes } : {}),
      },
    })
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id)
    await this.prisma.idea.delete({ where: { id } })
    return { ok: true }
  }
}

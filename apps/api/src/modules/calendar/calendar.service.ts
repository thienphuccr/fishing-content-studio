import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { isPrismaUniqueViolation } from '../../common/prisma-errors'
import { Prisma } from '@prisma/client'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import { CreatePostDto } from './dto/create-post.dto'
import { POST_SORT_FIELDS, QueryPostDto } from './dto/query-post.dto'
import { UpdatePostDto } from './dto/update-post.dto'

@Injectable()
export class CalendarService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: QueryPostDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const scheduledAt =
      query.from || query.to
        ? {
            ...(query.from ? { gte: new Date(query.from) } : {}),
            ...(query.to ? { lte: new Date(query.to) } : {}),
          }
        : undefined
    const where: Prisma.ContentPostWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.platform ? { platform: query.platform } : {}),
      ...(query.scriptId ? { scriptId: query.scriptId } : {}),
      ...(scheduledAt ? { scheduledAt } : {}),
      ...(query.search
        ? {
            OR: [
              { title: { contains: query.search, mode: 'insensitive' } },
              { notes: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.contentPost.findMany({
        where,
        orderBy: orderByField(query.sort, POST_SORT_FIELDS, 'scheduledAt', query.order),
        skip,
        take,
      }),
      this.prisma.contentPost.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.contentPost.findFirst({
      where: { id, userId },
      include: { products: true, analytics: { orderBy: { recordedAt: 'desc' } } },
    })
    if (!row) throw new NotFoundException('Không tìm thấy bài đăng.')
    return row
  }

  async create(userId: string, dto: CreatePostDto) {
    const scriptId = await this.ownedScriptId(userId, dto.scriptId)
    try {
      return await this.prisma.contentPost.create({
        data: {
          userId,
          scriptId,
          title: dto.title.trim(),
          platform: dto.platform,
          scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
          publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : null,
          status: dto.status,
          externalPostId: dto.externalPostId ?? null,
          notes: dto.notes ?? '',
          caption: dto.caption ?? '',
          hashtags: dto.hashtags ?? [],
          postUrl: dto.postUrl ?? '',
        },
      })
    } catch (error) {
      if (scriptId && isPrismaUniqueViolation(error)) {
        throw new ConflictException(
          'Đã có bài đăng cho kịch bản và nền tảng này. Sửa bài hiện có trong lịch hoặc chi tiết kịch bản.',
        )
      }
      throw error
    }
  }

  async update(userId: string, id: string, dto: UpdatePostDto) {
    await this.get(userId, id)
    const scriptId = dto.scriptId === undefined ? undefined : await this.ownedScriptId(userId, dto.scriptId)
    return this.prisma.contentPost.update({
      where: { id },
      data: {
        ...(dto.title != null ? { title: dto.title.trim() } : {}),
        ...(scriptId !== undefined ? { scriptId } : {}),
        ...(dto.platform != null ? { platform: dto.platform } : {}),
        ...(dto.scheduledAt !== undefined
          ? { scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null }
          : {}),
        ...(dto.publishedAt !== undefined
          ? { publishedAt: dto.publishedAt ? new Date(dto.publishedAt) : null }
          : {}),
        ...(dto.status != null ? { status: dto.status } : {}),
        ...(dto.externalPostId !== undefined ? { externalPostId: dto.externalPostId } : {}),
        ...(dto.notes != null ? { notes: dto.notes } : {}),
        ...(dto.caption != null ? { caption: dto.caption } : {}),
        ...(dto.hashtags != null ? { hashtags: dto.hashtags } : {}),
        ...(dto.postUrl != null ? { postUrl: dto.postUrl } : {}),
      },
    })
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id)
    await this.prisma.contentPost.delete({ where: { id } })
    return { ok: true }
  }

  private async ownedScriptId(userId: string, value?: string | null) {
    if (value == null || value === '') return null
    const script = await this.prisma.script.findFirst({ where: { id: value, userId } })
    if (!script) throw new BadRequestException('Script does not belong to the current user.')
    return script.id
  }
}

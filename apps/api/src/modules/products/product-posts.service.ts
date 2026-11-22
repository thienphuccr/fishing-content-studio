import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { rethrowUnique } from '../../common/prisma-errors'
import { PrismaService } from '../../database/prisma.service'
import { CreateProductPostDto } from './dto/create-product-post.dto'
import { PRODUCT_POST_SORT_FIELDS, QueryProductPostDto } from './dto/query-product-post.dto'
import { UpdateProductPostDto } from './dto/update-product-post.dto'

const include = {
  product: true,
  contentPost: true,
} as const

@Injectable()
export class ProductPostsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: QueryProductPostDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where: Prisma.ProductPostWhereInput = {
      product: { userId },
      contentPost: { userId },
      ...(query.productId ? { productId: query.productId } : {}),
      ...(query.contentPostId ? { contentPostId: query.contentPostId } : {}),
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.productPost.findMany({
        where,
        include,
        orderBy: orderByField(query.sort, PRODUCT_POST_SORT_FIELDS, 'createdAt', query.order),
        skip,
        take,
      }),
      this.prisma.productPost.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.productPost.findFirst({
      where: { id, product: { userId }, contentPost: { userId } },
      include,
    })
    if (!row) throw new NotFoundException('Không tìm thấy liên kết sản phẩm.')
    return row
  }

  async create(userId: string, dto: CreateProductPostDto) {
    await this.assertOwnedPair(userId, dto.productId, dto.contentPostId)
    try {
      return await this.prisma.productPost.create({
        data: { productId: dto.productId, contentPostId: dto.contentPostId },
        include,
      })
    } catch (error) {
      rethrowUnique(error, 'Product is already linked to this post.')
    }
  }

  async update(userId: string, id: string, dto: UpdateProductPostDto) {
    const current = await this.get(userId, id)
    const productId = dto.productId ?? current.productId
    const contentPostId = dto.contentPostId ?? current.contentPostId
    await this.assertOwnedPair(userId, productId, contentPostId)
    try {
      return await this.prisma.productPost.update({
        where: { id },
        data: { productId, contentPostId },
        include,
      })
    } catch (error) {
      rethrowUnique(error, 'Product is already linked to this post.')
    }
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id)
    await this.prisma.productPost.delete({ where: { id } })
    return { ok: true }
  }

  private async assertOwnedPair(userId: string, productId: string, contentPostId: string) {
    const [product, post] = await Promise.all([
      this.prisma.product.findFirst({ where: { id: productId, userId } }),
      this.prisma.contentPost.findFirst({ where: { id: contentPostId, userId } }),
    ])
    if (!product || !post) {
      throw new BadRequestException('Product and content post must belong to the current user.')
    }
  }
}

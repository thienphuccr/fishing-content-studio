import { Injectable, NotFoundException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { orderByField, paginated, paginationArgs } from '../../common/pagination'
import { PrismaService } from '../../database/prisma.service'
import { CreateProductDto } from './dto/create-product.dto'
import { PRODUCT_SORT_FIELDS, QueryProductDto } from './dto/query-product.dto'
import { UpdateProductDto } from './dto/update-product.dto'

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(userId: string, query: QueryProductDto) {
    const { skip, take, page, limit } = paginationArgs(query.page, query.limit)
    const where: Prisma.ProductWhereInput = {
      userId,
      ...(query.status ? { status: query.status } : {}),
      ...(query.category ? { category: query.category } : {}),
      ...(query.search
        ? {
            OR: [
              { name: { contains: query.search, mode: 'insensitive' } },
              { brand: { contains: query.search, mode: 'insensitive' } },
              { description: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    }
    const [data, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        orderBy: orderByField(query.sort, PRODUCT_SORT_FIELDS, 'updatedAt', query.order),
        skip,
        take,
      }),
      this.prisma.product.count({ where }),
    ])
    return paginated(data, total, page, limit)
  }

  async get(userId: string, id: string) {
    const row = await this.prisma.product.findFirst({
      where: { id, userId },
      include: { posts: true },
    })
    if (!row) throw new NotFoundException('Không tìm thấy sản phẩm.')
    return row
  }

  create(userId: string, dto: CreateProductDto) {
    return this.prisma.product.create({
      data: {
        userId,
        name: dto.name.trim(),
        brand: dto.brand ?? '',
        category: dto.category,
        description: dto.description ?? '',
        price: dto.price ?? null,
        currency: dto.currency ?? 'VND',
        productUrl: dto.productUrl ?? '',
        affiliateUrl: dto.affiliateUrl ?? '',
        imageUrl: dto.imageUrl ?? '',
        status: dto.status,
        notes: dto.notes ?? '',
      },
    })
  }

  async update(userId: string, id: string, dto: UpdateProductDto) {
    await this.get(userId, id)
    return this.prisma.product.update({
      where: { id },
      data: {
        ...(dto.name != null ? { name: dto.name.trim() } : {}),
        ...(dto.brand != null ? { brand: dto.brand } : {}),
        ...(dto.category != null ? { category: dto.category } : {}),
        ...(dto.description != null ? { description: dto.description } : {}),
        ...(dto.price !== undefined ? { price: dto.price } : {}),
        ...(dto.currency != null ? { currency: dto.currency } : {}),
        ...(dto.productUrl != null ? { productUrl: dto.productUrl } : {}),
        ...(dto.affiliateUrl != null ? { affiliateUrl: dto.affiliateUrl } : {}),
        ...(dto.imageUrl != null ? { imageUrl: dto.imageUrl } : {}),
        ...(dto.status != null ? { status: dto.status } : {}),
        ...(dto.notes != null ? { notes: dto.notes } : {}),
      },
    })
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id)
    await this.prisma.product.delete({ where: { id } })
    return { ok: true }
  }
}

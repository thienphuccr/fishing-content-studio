import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CreateProductPostDto } from './dto/create-product-post.dto'
import { QueryProductPostDto } from './dto/query-product-post.dto'
import { UpdateProductPostDto } from './dto/update-product-post.dto'
import { ProductPostsService } from './product-posts.service'

@Controller('product-posts')
@UseGuards(JwtAuthGuard)
export class ProductPostsController {
  constructor(private readonly productPosts: ProductPostsService) {}

  @Get()
  list(@CurrentUser() user: AuthPayload, @Query() query: QueryProductPostDto) {
    return this.productPosts.list(user.userId, query)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.productPosts.get(user.userId, id)
  }

  @Post()
  create(@CurrentUser() user: AuthPayload, @Body() dto: CreateProductPostDto) {
    return this.productPosts.create(user.userId, dto)
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductPostDto,
  ) {
    return this.productPosts.update(user.userId, id, dto)
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.productPosts.remove(user.userId, id)
  }
}

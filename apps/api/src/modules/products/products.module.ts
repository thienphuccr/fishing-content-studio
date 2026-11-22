import { Module } from '@nestjs/common'
import { ProductPostsController } from './product-posts.controller'
import { ProductPostsService } from './product-posts.service'
import { ProductsController } from './products.controller'
import { ProductsService } from './products.service'

@Module({
  controllers: [ProductsController, ProductPostsController],
  providers: [ProductsService, ProductPostsService],
})
export class ProductsModule {}

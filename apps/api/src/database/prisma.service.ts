import { Injectable, OnModuleInit } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'
import { config } from 'dotenv'
import path from 'node:path'

config({ path: path.resolve(__dirname, '../../../../.env') })

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  async onModuleInit() {
    await this.$connect()
  }
}

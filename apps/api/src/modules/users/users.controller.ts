import { Controller, Get, UnauthorizedException, UseGuards } from '@nestjs/common'
import { CurrentUser } from '../../common/decorators/current-user'
import { toPublicUser } from '../../common/public-user'
import { PrismaService } from '../../database/prisma.service'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'

@Controller('users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('me')
  async me(@CurrentUser() user: { userId: string }) {
    const row = await this.prisma.user.findUnique({ where: { id: user.userId } })
    if (!row) throw new UnauthorizedException()
    return toPublicUser(row)
  }
}

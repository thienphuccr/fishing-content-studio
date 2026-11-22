import { Body, Controller, Post, UseGuards } from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { WorkspaceCleanupService } from './workspace-cleanup.service'

@Controller('workspace')
@UseGuards(JwtAuthGuard)
export class WorkspaceController {
  constructor(private readonly cleanup: WorkspaceCleanupService) {}

  @Post('cleanup/preview')
  preview(
    @CurrentUser() user: AuthPayload,
    @Body() body: { includeDemoIdeas?: boolean },
  ) {
    return this.cleanup.preview(user.userId, { includeDemoIdeas: body.includeDemoIdeas ?? true })
  }

  @Post('cleanup')
  execute(
    @CurrentUser() user: AuthPayload,
    @Body() body: { includeDemoIdeas?: boolean; confirm?: boolean },
  ) {
    if (!body.confirm) {
      return this.cleanup.preview(user.userId, { includeDemoIdeas: body.includeDemoIdeas ?? true })
    }
    return this.cleanup.execute(user.userId, {
      includeDemoIdeas: body.includeDemoIdeas ?? true,
      confirm: true,
    })
  }
}
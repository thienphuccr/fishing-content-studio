import { Module } from '@nestjs/common'
import { WorkspaceCleanupService } from './workspace-cleanup.service'
import { WorkspaceController } from './workspace.controller'

@Module({
  controllers: [WorkspaceController],
  providers: [WorkspaceCleanupService],
})
export class WorkspaceModule {}
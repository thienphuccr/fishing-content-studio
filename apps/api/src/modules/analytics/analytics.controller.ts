import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { AnalyticsService } from './analytics.service'
import { CreateAnalyticsDto } from './dto/create-analytics.dto'
import { QueryAnalyticsDto } from './dto/query-analytics.dto'
import { QueryAnalyticsSummaryDto } from './dto/query-analytics-summary.dto'
import { UpdateAnalyticsDto } from './dto/update-analytics.dto'

@Controller('analytics')
@UseGuards(JwtAuthGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  list(@CurrentUser() user: AuthPayload, @Query() query: QueryAnalyticsDto) {
    return this.analytics.list(user.userId, query)
  }

  @Get('summary')
  summary(@CurrentUser() user: AuthPayload, @Query() query: QueryAnalyticsSummaryDto) {
    return this.analytics.summary(user.userId, query)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.analytics.get(user.userId, id)
  }

  @Post()
  create(@CurrentUser() user: AuthPayload, @Body() dto: CreateAnalyticsDto) {
    return this.analytics.create(user.userId, dto)
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAnalyticsDto,
  ) {
    return this.analytics.update(user.userId, id, dto)
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.analytics.remove(user.userId, id)
  }
}

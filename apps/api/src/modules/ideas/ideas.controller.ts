import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CreateIdeaDto } from './dto/create-idea.dto'
import { CreateQuickIdeaDto } from './dto/create-quick-idea.dto'
import { QueryIdeaDto } from './dto/query-idea.dto'
import { SuggestIdeasDto } from './dto/suggest-ideas.dto'
import { UpdateIdeaDto } from './dto/update-idea.dto'
import { IdeasService } from './ideas.service'

@Controller('ideas')
@UseGuards(JwtAuthGuard)
export class IdeasController {
  constructor(private readonly ideas: IdeasService) {}

  @Get()
  list(@CurrentUser() user: AuthPayload, @Query() query: QueryIdeaDto) {
    return this.ideas.list(user.userId, query)
  }

  @Get('pillar-counts')
  pillarCounts(@CurrentUser() user: AuthPayload) {
    return this.ideas.pillarCounts(user.userId)
  }

  @Get('next-lab-episode')
  nextLabEpisode(@CurrentUser() user: AuthPayload, @Query('count') count?: string) {
    const parsed = Number.parseInt(count ?? '1', 10)
    const safe = Number.isFinite(parsed) ? Math.min(50, Math.max(1, parsed)) : 1
    return this.ideas.peekNextLabEpisodes(user.userId, safe)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.ideas.get(user.userId, id)
  }

  @Post()
  create(@CurrentUser() user: AuthPayload, @Body() dto: CreateIdeaDto) {
    return this.ideas.create(user.userId, dto)
  }

  @Post('quick')
  createQuick(@CurrentUser() user: AuthPayload, @Body() dto: CreateQuickIdeaDto) {
    return this.ideas.createQuick(user.userId, dto)
  }

  @Post('suggest')
  suggest(@CurrentUser() user: AuthPayload, @Body() dto: SuggestIdeasDto) {
    return this.ideas.suggestIdeas(user.userId, dto)
  }

  @Post('from-suggestion')
  createFromSuggestion(
    @CurrentUser() user: AuthPayload,
    @Body()
    body: {
      title: string
      hook: string
      contentAngle: string
      targetAudience: string
      appealReason: string
      suggestedCategory: string
      pillar?: string
    },
  ) {
    return this.ideas.createFromSuggestion(user.userId, body)
  }

  @Post('from-suggestions')
  createFromSuggestions(
    @CurrentUser() user: AuthPayload,
    @Body()
    body: {
      items: Array<{
        title: string
        hook: string
        contentAngle: string
        targetAudience: string
        appealReason: string
        suggestedCategory: string
        pillar?: string
      }>
    },
  ) {
    return this.ideas.createFromSuggestions(user.userId, body.items ?? [])
  }

  @Post(':id/enrich-metadata')
  enrichMetadata(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.ideas.enrichQuickMetadata(user.userId, id)
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateIdeaDto,
  ) {
    return this.ideas.update(user.userId, id, dto)
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.ideas.remove(user.userId, id)
  }
}

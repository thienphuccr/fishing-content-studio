import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CreateIdeaDto } from './dto/create-idea.dto'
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

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.ideas.get(user.userId, id)
  }

  @Post()
  create(@CurrentUser() user: AuthPayload, @Body() dto: CreateIdeaDto) {
    return this.ideas.create(user.userId, dto)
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

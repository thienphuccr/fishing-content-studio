import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common'
import { CurrentUser, type AuthPayload } from '../../common/decorators/current-user'
import { JwtAuthGuard } from '../auth/jwt-auth.guard'
import { CalendarService } from './calendar.service'
import { CreatePostDto } from './dto/create-post.dto'
import { QueryPostDto } from './dto/query-post.dto'
import { UpdatePostDto } from './dto/update-post.dto'

@Controller('calendar')
@UseGuards(JwtAuthGuard)
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get()
  list(@CurrentUser() user: AuthPayload, @Query() query: QueryPostDto) {
    return this.calendar.list(user.userId, query)
  }

  @Get(':id')
  get(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.calendar.get(user.userId, id)
  }

  @Post()
  create(@CurrentUser() user: AuthPayload, @Body() dto: CreatePostDto) {
    return this.calendar.create(user.userId, dto)
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePostDto,
  ) {
    return this.calendar.update(user.userId, id, dto)
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthPayload, @Param('id', ParseUUIDPipe) id: string) {
    return this.calendar.remove(user.userId, id)
  }
}

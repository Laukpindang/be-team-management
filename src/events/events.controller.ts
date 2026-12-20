import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
} from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@/auth/jwt-auth.guard';

@ApiTags('events')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('teams/:teamId/events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  create(
    @Param('teamId') teamId: string,
    @Body() createEventDto: CreateEventDto,
  ) {
    return this.eventsService.create(teamId, createEventDto);
  }

  @Get()
  findAll(@Param('teamId') teamId: string) {
    return this.eventsService.findAll(teamId);
  }

  @Get('with-tasks')
  findAllWithTasks(@Param('teamId') teamId: string) {
    return this.eventsService.findAllWithTasks(teamId);
  }

  @Get(':id')
  findOne(@Param('teamId') teamId: string, @Param('id') id: string) {
    return this.eventsService.findOne(teamId, id);
  }

  @Delete(':id')
  remove(@Param('teamId') teamId: string, @Param('id') id: string) {
    return this.eventsService.remove(teamId, id);
  }
}

import {
  BadGatewayException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@/prisma/prisma.service';

import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import {
  NormalizedTaskRecommendation,
  normalizeTaskRecommendation,
} from './utils/normalize-task-recommendation';

interface GroqChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | null;
    };
  }>;
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}
  create(eventId: string, data: CreateTaskDto) {
    return this.prisma.task.create({
      data: {
        ...data,
        eventId,
        status: data.assigneeId ? 'IN_PROGRESS' : 'UNASSIGNED',
      },
    });
  }

  findAll(eventId: string) {
    return this.prisma.task.findMany({ where: { eventId } });
  }

  async findOne(eventId: string, id: string) {
    const task = await this.prisma.task.findUnique({ where: { id, eventId } });
    if (!task) {
      throw new NotFoundException(`Task dengan id ${id} tidak ditemukan`);
    }
    return task;
  }

  async update(eventId: string, id: string, newTask: UpdateTaskDto) {
    const exist = await this.prisma.task.findUnique({ where: { id, eventId } });
    if (!exist) {
      throw new NotFoundException(`Task dengan id ${id} tidak ditemukan`);
    }
    return this.prisma.task.update({ where: { id }, data: newTask });
  }

  async remove(eventId: string, id: string) {
    const exist = await this.prisma.task.findUnique({ where: { id, eventId } });
    if (!exist) {
      throw new NotFoundException(`Task dengan id ${id} tidak ditemukan`);
    }
    await this.prisma.task.delete({ where: { id } });
  }

  async recommend(
    eventId: string,
    userId: string,
  ): Promise<NormalizedTaskRecommendation> {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        name: true,
        description: true,
        startTime: true,
        endTime: true,
        teamId: true,
        team: {
          select: {
            name: true,
            description: true,
          },
        },
        tasks: {
          orderBy: { createdAt: 'asc' },
          select: {
            title: true,
            description: true,
            dueDate: true,
            status: true,
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException(`Event dengan id ${eventId} tidak ditemukan`);
    }

    const membership = await this.prisma.teamMember.findUnique({
      where: {
        userId_teamId: {
          userId,
          teamId: event.teamId,
        },
      },
      select: { id: true },
    });

    if (!membership) {
      throw new ForbiddenException(
        'Anda tidak memiliki akses ke event ini karena bukan anggota tim terkait',
      );
    }

    const rawContent = await this.requestRecommendation(event);
    return normalizeTaskRecommendation(rawContent, event);
  }

  private async requestRecommendation(event: {
    name: string;
    description: string;
    startTime: Date;
    endTime: Date;
    team: { name: string; description: string };
    tasks: Array<{
      title: string;
      description: string;
      dueDate: Date;
      status: string;
    }>;
  }): Promise<string> {
    const apiKey = this.configService.get<string>('AI_API_KEY');
    const model = this.configService.get<string>('AI_MODEL');
    const apiUrl = this.configService.get<string>('AI_URL');

    if (!model || !apiUrl || !apiKey) {
      throw new InternalServerErrorException(
        'Environment variables untuk AI belum dikonfigurasi',
      );
    }

    let response: Response;
    try {
      response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          temperature: 0.7,
          response_format: { type: 'json_object' },
          messages: this.buildRecommendationMessages(event),
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new BadGatewayException('Gagal menghubungi layanan AI');
    }

    if (!response.ok) {
      throw new BadGatewayException(
        `Layanan AI mengembalikan status ${response.status}`,
      );
    }

    const payload = (await response.json()) as GroqChatCompletionResponse;
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      throw new BadGatewayException(
        'Respons AI tidak mengandung rekomendasi task',
      );
    }

    return content;
  }

  private buildRecommendationMessages(event: {
    name: string;
    description: string;
    startTime: Date;
    endTime: Date;
    team: { name: string; description: string };
    tasks: Array<{
      title: string;
      description: string;
      dueDate: Date;
      status: string;
    }>;
  }) {
    const existingTasksText =
      event.tasks.length > 0
        ? event.tasks
            .map(
              (task, index) =>
                `${index + 1}. [${task.status}] ${task.title} - ${task.description} (due: ${task.dueDate.toISOString()})`,
            )
            .join('\n')
        : 'Belum ada task yang dibuat.';

    return [
      {
        role: 'system',
        content: [
          'You are an event task planning assistant.',
          'Recommend exactly ONE practical next task for the given event, avoiding duplication of already created tasks.',
          'Respond ONLY with a valid JSON object containing these exact keys:',
          '- "title": string (5 to 50 characters)',
          '- "description": string (10 to 100 characters)',
          '- "dueDate": string on or before the event endTime, USE format "dd-MM-yyyyThh:mm" followed by optional ":ss" or ":ss.SSS"',
        ].join('\n'),
      },
      {
        role: 'user',
        content: [
          `Team: ${event.team.name} (${event.team.description})`,
          `Event Name: ${event.name}`,
          `Event Description: ${event.description}`,
          `Event Start Time: ${event.startTime.toISOString()}`,
          `Event End Time: ${event.endTime.toISOString()}`,
          `Existing Tasks:\n${existingTasksText}`,
        ].join('\n'),
      },
    ];
  }
}

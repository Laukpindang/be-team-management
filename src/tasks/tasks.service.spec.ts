jest.mock('@/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import {
  BadGatewayException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '@/prisma/prisma.service';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  const mockEvent = {
    id: 'event-1',
    name: 'Annual Tech Conference',
    description: 'Yearly engineering conference',
    startTime: new Date('2026-11-20T08:00:00.000Z'),
    endTime: new Date('2026-11-20T17:00:00.000Z'),
    teamId: 'team-1',
    team: {
      name: 'Core Events',
      description: 'Main organizing team',
    },
    tasks: [
      {
        title: 'Book main auditorium',
        description: 'Confirm auditorium booking with venue manager.',
        dueDate: new Date('2026-11-18T12:00:00.000Z'),
        status: 'COMPLETED',
      },
    ],
  };

  let prismaMock: {
    event: { findUnique: jest.Mock };
    teamMember: { findUnique: jest.Mock };
  };
  let configMock: { get: jest.Mock };
  let service: TasksService;

  beforeEach(() => {
    prismaMock = {
      event: { findUnique: jest.fn() },
      teamMember: { findUnique: jest.fn() },
    };
    configMock = {
      get: jest.fn((key: string) => {
        if (key === 'AI_API_KEY') return 'test-groq-key';
        if (key === 'AI_MODEL') return 'llama-3.3-70b-versatile';
        return undefined;
      }),
    };
    service = new TasksService(
      prismaMock as unknown as PrismaService,
      configMock as unknown as ConfigService,
    );
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('throws NotFoundException when event does not exist', async () => {
    prismaMock.event.findUnique.mockResolvedValue(null);

    await expect(service.recommend('missing-event', 'user-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('throws ForbiddenException when requesting user is not a member of the event team', async () => {
    prismaMock.event.findUnique.mockResolvedValue(mockEvent);
    prismaMock.teamMember.findUnique.mockResolvedValue(null);

    await expect(service.recommend('event-1', 'outsider-1')).rejects.toThrow(
      ForbiddenException,
    );
    expect(prismaMock.teamMember.findUnique).toHaveBeenCalledWith({
      where: {
        userId_teamId: {
          userId: 'outsider-1',
          teamId: 'team-1',
        },
      },
      select: { id: true },
    });
  });

  it('fetches event and tasks, calls Groq API, and returns normalized recommendation', async () => {
    prismaMock.event.findUnique.mockResolvedValue(mockEvent);
    prismaMock.teamMember.findUnique.mockResolvedValue({ id: 'member-1' });

    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: jest.fn().mockResolvedValue({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'Send speaker schedule confirmation',
                description:
                  'Email final session slots and technical check-in times to all speakers.',
                dueDate: '2026-11-19T15:00:00.000Z',
              }),
            },
          },
        ],
      }),
    } as unknown as Response);

    const result = await service.recommend('event-1', 'user-1');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.groq.com/openai/v1/chat/completions');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Authorization: 'Bearer test-groq-key',
      'Content-Type': 'application/json',
    });

    const sentBody = JSON.parse(init.body as string) as {
      model: string;
      messages: Array<{ role: string; content: string }>;
    };
    expect(sentBody.model).toBe('llama-3.3-70b-versatile');
    expect(sentBody.messages[1].content).toContain('Annual Tech Conference');
    expect(sentBody.messages[1].content).toContain('Book main auditorium');

    expect(result).toEqual({
      title: 'Send speaker schedule confirmation',
      description:
        'Email final session slots and technical check-in times to all speakers.',
      dueDate: '2026-11-19T15:00:00.000Z',
    });
  });

  it('throws BadGatewayException when Groq returns non-ok status', async () => {
    prismaMock.event.findUnique.mockResolvedValue(mockEvent);
    prismaMock.teamMember.findUnique.mockResolvedValue({ id: 'member-1' });

    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 503,
    } as unknown as Response);

    await expect(service.recommend('event-1', 'user-1')).rejects.toThrow(
      BadGatewayException,
    );
  });
});

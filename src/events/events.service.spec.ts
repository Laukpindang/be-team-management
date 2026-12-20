jest.mock('@/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { PrismaService } from '@/prisma/prisma.service';
import { EventsService } from './events.service';

describe('EventsService', () => {
  let prismaMock: {
    event: { findMany: jest.Mock };
  };
  let service: EventsService;

  beforeEach(() => {
    prismaMock = {
      event: { findMany: jest.fn() },
    };
    service = new EventsService(prismaMock as unknown as PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('returns team events with nested tasks in a single query', async () => {
    const expected = [
      {
        id: 'event-1',
        name: 'Launch',
        description: 'Product launch event',
        startTime: new Date('2026-12-01T08:00:00.000Z'),
        endTime: new Date('2026-12-01T17:00:00.000Z'),
        tasks: [
          {
            id: 'task-1',
            title: 'Prepare deck',
            description: 'Finalize presentation slides',
            dueDate: new Date('2026-11-30T12:00:00.000Z'),
            status: 'IN_PROGRESS',
            eventId: 'event-1',
            assigneeId: 'user-1',
            createdAt: new Date('2026-11-20T08:00:00.000Z'),
            updatedAt: new Date('2026-11-20T08:00:00.000Z'),
          },
        ],
      },
    ];
    prismaMock.event.findMany.mockResolvedValue(expected);

    const result = await service.findAllWithTasks('team-1');

    expect(prismaMock.event.findMany).toHaveBeenCalledWith({
      where: { teamId: 'team-1' },
      omit: { teamId: true, createdAt: true, updatedAt: true },
      orderBy: { startTime: 'asc' },
      include: {
        tasks: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    expect(result).toEqual(expected);
  });
});

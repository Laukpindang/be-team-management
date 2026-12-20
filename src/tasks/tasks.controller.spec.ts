jest.mock('@/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

describe('TasksController', () => {
  it('delegates recommend to TasksService with eventId and current user id', async () => {
    const expected = {
      title: 'Confirm catering order',
      description: 'Verify final headcount and dietary options with caterer.',
      dueDate: '2026-11-19T10:00:00.000Z',
    };
    const recommendMock = jest.fn().mockResolvedValue(expected);
    const controller = new TasksController({
      recommend: recommendMock,
    } as unknown as TasksService);

    const result = await controller.recommend('event-1', 'user-1');

    expect(recommendMock).toHaveBeenCalledWith('event-1', 'user-1');
    expect(result).toEqual(expected);
  });
});

jest.mock('@/prisma/prisma.service', () => ({
  PrismaService: class {},
}));

import { EventsController } from './events.controller';
import { EventsService } from './events.service';

describe('EventsController', () => {
  it('delegates findAllWithTasks to EventsService with teamId', async () => {
    const expected = [{ id: 'event-1', name: 'Launch', tasks: [] }];
    const findAllWithTasksMock = jest.fn().mockResolvedValue(expected);
    const controller = new EventsController({
      findAllWithTasks: findAllWithTasksMock,
    } as unknown as EventsService);

    const result = await controller.findAllWithTasks('team-1');

    expect(findAllWithTasksMock).toHaveBeenCalledWith('team-1');
    expect(result).toEqual(expected);
  });
});

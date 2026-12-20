import { BadGatewayException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateTaskDto } from '../dto/create-task.dto';
import { normalizeTaskRecommendation } from './normalize-task-recommendation';

describe('normalizeTaskRecommendation', () => {
  const event = {
    name: 'Annual Tech Conference',
    startTime: new Date('2026-11-20T08:00:00.000Z'),
    endTime: new Date('2026-11-20T17:00:00.000Z'),
  };

  it('parses fenced JSON, strips extra fields, and satisfies CreateTaskDto validation', async () => {
    const raw = [
      '```json',
      JSON.stringify({
        title: '  Prepare speaker welcome kits  ',
        description:
          '  Assemble badges, lanyards, and printed schedules for all keynote speakers.  ',
        due_date: '2026-11-20T07:30:00.000Z',
        priority: 'HIGH',
      }),
      '```',
    ].join('\n');

    const result = normalizeTaskRecommendation(raw, event);

    expect(result).toEqual({
      title: 'Prepare speaker welcome kits',
      description:
        'Assemble badges, lanyards, and printed schedules for all keynote speakers.',
      dueDate: '2026-11-20T07:30:00.000Z',
    });

    const dto = plainToInstance(CreateTaskDto, result);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors).toHaveLength(0);
  });

  it('normalizes undersized and oversized text fields and invalid or out-of-range dueDate', async () => {
    const result = normalizeTaskRecommendation(
      {
        task: {
          title: 'Hi',
          description: 'Short',
          dueDate: '2026-12-01T10:00:00.000Z',
        },
      },
      event,
    );

    expect(result.title.length).toBeGreaterThanOrEqual(5);
    expect(result.title.length).toBeLessThanOrEqual(50);
    expect(result.description.length).toBeGreaterThanOrEqual(10);
    expect(result.description.length).toBeLessThanOrEqual(100);
    expect(result.dueDate).toBe('2026-11-20T17:00:00.000Z');

    const longResult = normalizeTaskRecommendation(
      {
        title: 'A'.repeat(80),
        description: 'B'.repeat(160),
        dueDate: 'not-a-date',
      },
      event,
    );

    expect(longResult.title).toHaveLength(50);
    expect(longResult.description).toHaveLength(100);
    expect(longResult.dueDate).toBe('2026-11-20T17:00:00.000Z');

    const dto = plainToInstance(CreateTaskDto, longResult);
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors).toHaveLength(0);
  });

  it('throws BadGatewayException when AI response is not valid JSON', () => {
    expect(() => normalizeTaskRecommendation('not json at all', event)).toThrow(
      BadGatewayException,
    );
  });
});

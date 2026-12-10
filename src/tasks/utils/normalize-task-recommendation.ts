import { BadGatewayException } from '@nestjs/common';

const TITLE_MIN_LENGTH = 5;
const TITLE_MAX_LENGTH = 50;
const DESCRIPTION_MIN_LENGTH = 10;
const DESCRIPTION_MAX_LENGTH = 100;

export interface NormalizeTaskEventContext {
  name: string;
  startTime: Date;
  endTime: Date;
}

export interface NormalizedTaskRecommendation {
  title: string;
  description: string;
  dueDate: string;
}

function stripCodeFences(text: string): string {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fencedMatch) {
    return fencedMatch[1].trim();
  }
  return trimmed;
}

function parseJsonObject(raw: unknown): Record<string, unknown> {
  if (typeof raw === 'string') {
    const cleaned = stripCodeFences(raw);
    let parsed: unknown;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start !== -1 && end > start) {
        try {
          parsed = JSON.parse(cleaned.slice(start, end + 1));
        } catch {
          throw new BadGatewayException('Format respons AI tidak valid');
        }
      } else {
        throw new BadGatewayException('Format respons AI tidak valid');
      }
    }
    return unwrapObject(parsed);
  }

  return unwrapObject(raw);
}

function unwrapObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadGatewayException('Respons AI harus berupa objek JSON');
  }

  const record = value as Record<string, unknown>;
  for (const key of ['task', 'recommendation', 'data']) {
    const nested = record[key];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return nested as Record<string, unknown>;
    }
  }

  return record;
}

function pickFirstString(
  record: Record<string, unknown>,
  keys: string[],
): string {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') {
      const normalized = value.replace(/\s+/g, ' ').trim();
      if (normalized.length > 0) {
        return normalized;
      }
    }
  }
  return '';
}

function normalizeBoundedText(
  value: string,
  fallback: string,
  padPrefix: string,
  minLength: number,
  maxLength: number,
): string {
  let text = (value || fallback).replace(/\s+/g, ' ').trim();

  if (text.length < minLength) {
    text = `${padPrefix}${text}`.replace(/\s+/g, ' ').trim();
  }
  if (text.length < minLength) {
    text = `${text} ${fallback}`.replace(/\s+/g, ' ').trim();
  }
  if (text.length > maxLength) {
    text = text.slice(0, maxLength).trim();
  }
  if (text.length < minLength) {
    text = text.padEnd(minLength, '.');
  }

  return text;
}

function normalizeDueDate(
  record: Record<string, unknown>,
  event: NormalizeTaskEventContext,
): string {
  const candidate =
    record.dueDate ?? record.due_date ?? record.deadline ?? record.due;

  let parsed =
    candidate instanceof Date ||
    typeof candidate === 'string' ||
    typeof candidate === 'number'
      ? new Date(candidate)
      : new Date(NaN);

  if (Number.isNaN(parsed.getTime())) {
    parsed = new Date(event.endTime);
  } else if (parsed.getTime() > event.endTime.getTime()) {
    parsed = new Date(event.endTime);
  }

  return parsed.toISOString();
}

export function normalizeTaskRecommendation(
  raw: unknown,
  event: NormalizeTaskEventContext,
): NormalizedTaskRecommendation {
  const record = parseJsonObject(raw);

  const rawTitle = pickFirstString(record, [
    'title',
    'name',
    'taskTitle',
    'task_title',
  ]);
  const rawDescription = pickFirstString(record, [
    'description',
    'desc',
    'detail',
    'details',
  ]);

  const title = normalizeBoundedText(
    rawTitle,
    `Follow-up task for ${event.name}`,
    'Task: ',
    TITLE_MIN_LENGTH,
    TITLE_MAX_LENGTH,
  );

  const description = normalizeBoundedText(
    rawDescription,
    `Complete the next planned step for ${event.name}`,
    'Complete: ',
    DESCRIPTION_MIN_LENGTH,
    DESCRIPTION_MAX_LENGTH,
  );

  const dueDate = normalizeDueDate(record, event);

  return {
    title,
    description,
    dueDate,
  };
}

import { formatDate } from '@/core/export/format';

import { SEX_LABELS } from './labels';
import type { Sheep } from './schema';
import type { SheepStatus } from './types';

/** Tone of the status badge in lists: active is the norm, pending needs attention. */
export const STATUS_BADGE_TONES: Record<SheepStatus, 'primary' | 'warning' | 'neutral'> = {
  active: 'primary',
  pending_review: 'warning',
  removed: 'neutral',
};

/** `Hembra · Merina`; null when neither is known. */
export function sexAndBreed(animal: Pick<Sheep, 'sex' | 'breed'>): string | null {
  const parts = [animal.sex === 'unknown' ? null : SEX_LABELS[animal.sex], animal.breed];
  const text = parts.filter(Boolean).join(' · ');
  return text || null;
}

/** `Última lectura: 04-12-2026` or `Sin lecturas`. */
export function lastReadText(lastReadAt: string | null): string {
  return lastReadAt ? `Última lectura: ${formatDate(lastReadAt)}` : 'Sin lecturas';
}

/** `1 nueva`, `3 nuevas`: Spanish count with singular and plural. */
export function countText(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Choices of the «Sin leer» filter, in months. */
export const NOT_READ_MONTHS = [1, 3, 6] as const;

/** `today` minus some months, as ISO; the day is clamped to the end of shorter months. */
export function monthsBefore(today: string, months: number): string {
  const [year, month, day] = today.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 - months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, lastDay));
  return target.toISOString().slice(0, 10);
}

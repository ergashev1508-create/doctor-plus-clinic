import { PRICES } from '../constants';
import type { ServicePrice } from '../types';

export interface ManagedService extends ServicePrice {
  visible: boolean;
  bookable: boolean;
  amount: number | null;
  durationMinutes: number;
  revision: number;
}

export function seedServices(): ManagedService[] {
  return PRICES.map(item => ({
    ...item,
    visible: true,
    doctorIds: item.doctorIds || [],
    bookable: item.bookable !== false,
    amount: /^\d+\s*сом$/.test(item.price) ? Number(item.price.replace(/\D/g, '')) : null,
    durationMinutes: Math.max(...(item.duration?.match(/\d+/g) || ['30']).map(Number)),
    revision: 1,
  }));
}

export function validateService(input: unknown, doctorIds: string[]): ManagedService {
  if (!input || typeof input !== 'object') throw new Error('Invalid service');
  const s = input as ManagedService;
  for (const key of ['name', 'category', 'department'] as const) {
    if (typeof s[key] !== 'string' || !s[key].trim() || s[key].length > 160) throw new Error(`${key}: required, maximum 160 characters`);
  }
  if (typeof s.visible !== 'boolean' || typeof s.bookable !== 'boolean') throw new Error('Visibility and online booking must be boolean');
  if (s.amount !== null && (typeof s.amount !== 'number' || !Number.isFinite(s.amount) || s.amount < 0 || s.amount > 10000000)) throw new Error('Invalid price');
  if (!Number.isInteger(s.durationMinutes) || s.durationMinutes < 5 || s.durationMinutes > 480) throw new Error('Duration must be 5-480 minutes');
  if (!Array.isArray(s.doctorIds) || s.doctorIds.some(id => typeof id !== 'string' || !doctorIds.includes(id))) throw new Error('Invalid doctor assignment');
  if (s.bookable && !s.doctorIds.length) throw new Error('Assign at least one doctor before enabling online booking');
  if (s.description !== undefined && (typeof s.description !== 'string' || s.description.length > 1200)) throw new Error('Description is too long');
  return {
    id: s.id, name: s.name.trim(), category: s.category.trim(), department: s.department.trim(),
    description: s.description?.trim() || '', doctorIds: [...new Set(s.doctorIds)],
    visible: s.visible, bookable: s.bookable, amount: s.amount,
    price: s.amount === null ? 'Уточняйте' : `${s.amount} сом`,
    durationMinutes: s.durationMinutes, duration: `${s.durationMinutes} мин`, revision: s.revision,
  };
}

export function overlaps(time: string, duration: number, otherTime: string, otherDuration: number) {
  const minutes = (value: string) => { const [h, m] = value.split(':').map(Number); return h * 60 + m; };
  return minutes(time) < minutes(otherTime) + otherDuration && minutes(otherTime) < minutes(time) + duration;
}

const OPEN_MINUTE = 8 * 60;
const CLOSE_MINUTE = 18 * 60;
const SLOT_MINUTES = 30;

export const BOOKING_TIMES = Array.from({ length: (CLOSE_MINUTE - OPEN_MINUTE) / SLOT_MINUTES }, (_, i) => {
  const minutes = OPEN_MINUTE + i * SLOT_MINUTES;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
});

export type BookingHours = { enabled: boolean; slots: string[] };
export type BookingHoursRule = BookingHours & { doctorId: string; day: string };
export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function weekdayForDate(date: string) {
  return WEEKDAYS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7];
}

export function resolveHours(rules: BookingHoursRule[], doctorId: string, day: string): BookingHours {
  const exact = rules.find(rule => rule.doctorId === doctorId && rule.day === day);
  const weekly = rules.find(rule => rule.doctorId === doctorId && rule.day === weekdayForDate(day));
  const rule = exact ?? weekly;
  return rule ? { enabled: rule.enabled, slots: rule.slots } : { enabled: true, slots: BOOKING_TIMES.filter(time => time >= '09:00' && time < '17:00') };
}

export function fitsBookingHours(hours: BookingHours, time: string, duration: number) {
  const start = BOOKING_TIMES.indexOf(time);
  const count = Math.ceil(duration / SLOT_MINUTES);
  return hours.enabled && start >= 0 && count > 0 && start + count <= BOOKING_TIMES.length &&
    BOOKING_TIMES.slice(start, start + count).every(slot => hours.slots.includes(slot));
}

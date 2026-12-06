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

// Preserve the clinic's existing booking windows until an administrator overrides them.
const weekdays = WEEKDAYS.slice(0, 5);
const throughSaturday = WEEKDAYS.slice(0, 6);
const defaults: Record<string, [string[], string, string]> = {
  'procedure-room': [throughSaturday, '08:00', '18:00'],
  'logoped-room': [['wed', 'fri'], '11:00', '16:30'],
  'tolkun-abdysultanovna-esenova': [throughSaturday, '13:00', '18:00'],
  'iliyasova-zarina-sovetbekovna': [throughSaturday, '09:00', '13:00'],
  'mansur-nigmat': [throughSaturday, '09:00', '16:00'],
  'moldosheva-gulzat-sharshebaevna': [['sat'], '10:00', '16:00'],
  'kabulova-gulbara-saparalievna': [weekdays, '09:00', '16:00'],
  'sultangazy-kyzy-nazgul': [throughSaturday, '08:00', '14:00'],
};

export function weekdayForDate(date: string) {
  return WEEKDAYS[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7];
}

export function resolveHours(rules: BookingHoursRule[], doctorId: string, day: string): BookingHours {
  const exact = rules.find(rule => rule.doctorId === doctorId && rule.day === day);
  const weekday = WEEKDAYS.includes(day) ? day : weekdayForDate(day);
  const weekly = rules.find(rule => rule.doctorId === doctorId && rule.day === weekday);
  const rule = exact ?? weekly;
  if (rule) return { enabled: rule.enabled, slots: rule.slots };
  const [days, start, end] = defaults[doctorId] ?? [throughSaturday, '09:00', '17:00'];
  return { enabled: days.includes(weekday), slots: BOOKING_TIMES.filter(time => time >= start && time < end) };
}

export function fitsBookingHours(hours: BookingHours, time: string, duration: number) {
  const start = BOOKING_TIMES.indexOf(time);
  const count = Math.ceil(duration / SLOT_MINUTES);
  return hours.enabled && start >= 0 && count > 0 && start + count <= BOOKING_TIMES.length &&
    BOOKING_TIMES.slice(start, start + count).every(slot => hours.slots.includes(slot));
}

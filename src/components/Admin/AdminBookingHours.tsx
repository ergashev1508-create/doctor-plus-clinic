import { useEffect, useState } from 'react';
import { CalendarDays, CalendarRange, ChevronDown, Save } from 'lucide-react';
import { api } from '../../lib/api';
import { BOOKING_TIMES, WEEKDAYS, type BookingHours } from '../../lib/booking-hours';

const DAY_LABELS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const field = 'mt-1.5 block min-h-11 w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900 focus:border-blue-500 focus:outline-2 focus:outline-blue-200';
const clinicDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bishkek', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function AdminBookingHours({ doctors }: { doctors: { id: string; name: string }[] }) {
  const [doctor, setDoctor] = useState('');
  const [mode, setMode] = useState<'weekly' | 'date'>('weekly');
  const [weekday, setWeekday] = useState(WEEKDAYS[0]);
  const [date, setDate] = useState(clinicDate);
  const doctorId = doctor || doctors[0]?.id || '';
  const day = mode === 'weekly' ? weekday : date;

  return <details className="group mb-8 border-b border-slate-200 pb-5">
    <summary className="flex cursor-pointer list-none items-center gap-2.5 py-2 text-base font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
      <CalendarRange size={18} className="shrink-0 text-[#1f6fb2]" aria-hidden="true" />
      Доступность онлайн-записи
      <ChevronDown size={18} className="ml-auto shrink-0 text-slate-500 transition-transform group-open:rotate-180" aria-hidden="true" />
    </summary>
    <div className="mt-4 grid items-end gap-4 sm:grid-cols-2">
      <label className="min-w-0 text-sm font-medium text-slate-600 sm:col-span-2">Специалист
        <select className={field} value={doctorId} onChange={e => setDoctor(e.target.value)}>
          {doctors.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
      </label>
      <div role="group" aria-label="Повторение" className="grid min-h-11 grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
        {([{ value: 'weekly', label: 'Каждую неделю', icon: CalendarRange }, { value: 'date', label: 'Одна дата', icon: CalendarDays }] as const).map(({ value, label, icon: Icon }) => (
          <button key={value} type="button" aria-pressed={mode === value} onClick={() => { if (value === 'date' && !date) setDate(clinicDate()); setMode(value); }} className={`flex min-w-0 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium ${mode === value ? 'bg-white text-[#175e96] shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}><Icon size={14} className="shrink-0" aria-hidden="true" />{label}</button>
        ))}
      </div>
      {mode === 'weekly' ? <label className="text-sm font-medium text-slate-600">День недели
        <select className={field} value={weekday} onChange={e => setWeekday(e.target.value)}>
          {WEEKDAYS.map((value, index) => <option key={value} value={value}>{DAY_LABELS[index]}</option>)}
        </select>
      </label> : <label className="min-w-0 text-sm font-medium text-slate-600">Дата исключения<input className={field} type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>}
    </div>
    {doctorId && day ? <DayEditor key={`${doctorId}:${day}`} doctorId={doctorId} day={day} exact={mode === 'date'} /> : <p className="mt-4 text-sm text-slate-500" role="status">{doctorId ? 'Выберите дату' : 'Нет специалистов'}</p>}
  </details>;
}

function DayEditor({ doctorId, day, exact }: { doctorId: string; day: string; exact: boolean }) {
  const [hours, setHours] = useState<BookingHours | null>(null);
  const [customized, setCustomized] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    api.getBookingHours(doctorId, day).then(result => {
      if (active) { setHours(result); setCustomized(result.customized); }
    }).catch(() => { if (active) { setError(true); setMessage('Не удалось загрузить график.'); } });
    return () => { active = false; };
  }, [doctorId, day]);

  const save = async (value: BookingHours | null) => {
    setPending(true); setMessage(''); setError(false);
    try {
      const result = await api.saveBookingHours(doctorId, day, value);
      setHours(result); setCustomized(result.customized); setDirty(false); setMessage('График сохранён');
    } catch (err) {
      setError(true); setMessage((err as Error).message || 'Не удалось сохранить график.');
    } finally { setPending(false); }
  };
  const update = (value: BookingHours) => { setHours(value); setDirty(true); setMessage(''); };

  return <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
    {hours ? <>
      <div className="flex flex-wrap items-center justify-between gap-3">
      <label className="flex w-fit cursor-pointer items-center gap-3 text-sm font-medium">
        <input type="checkbox" role="switch" aria-label="Онлайн-запись на весь день" className="peer sr-only" checked={hours.enabled} disabled={pending} onChange={e => update({ ...hours, enabled: e.target.checked })} />
        <span className="relative h-6 w-11 rounded-full bg-slate-300 after:absolute after:left-1 after:top-1 after:size-4 after:rounded-full after:bg-white peer-checked:bg-[#1f6fb2] peer-checked:after:translate-x-5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:opacity-50" aria-hidden="true" />
        {hours.enabled ? 'Запись открыта' : 'Запись закрыта'}
      </label>
      {exact && <span className="text-xs text-slate-500">{customized ? 'Исключение сохранено' : 'По недельному графику'}</span>}
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(66px,1fr))] gap-2" aria-label="Время записи" role="group">
        {BOOKING_TIMES.map(time => <button key={time} type="button" role="switch" aria-label={time} aria-checked={hours.slots.includes(time) && hours.enabled} disabled={!hours.enabled || pending}
          className={`min-h-10 rounded-lg border px-2 text-sm font-medium tabular-nums disabled:opacity-50 ${hours.enabled && hours.slots.includes(time) ? 'border-sky-200 bg-sky-50 text-[#175e96]' : 'border-slate-200 bg-white text-slate-500'}`}
          onClick={() => update({ ...hours, slots: hours.slots.includes(time) ? hours.slots.filter(slot => slot !== time) : [...hours.slots, time] })}>{time}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!dirty || pending} onClick={() => save(hours)} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-bold text-white disabled:opacity-50"><Save size={16} />Сохранить график</button>
        {customized && <button type="button" disabled={pending} onClick={() => save(null)} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold">{exact ? 'Вернуть недельный график' : 'Вернуть исходный график'}</button>}
      </div>
    </> : !error && <p role="status" className="text-sm text-slate-500">Загрузка графика…</p>}
    {message && <p role={error ? 'alert' : 'status'} className={error ? 'text-sm text-red-700' : 'text-sm text-green-700'}>{message}</p>}
  </div>;
}

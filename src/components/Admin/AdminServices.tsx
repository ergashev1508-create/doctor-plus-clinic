import React, { useEffect, useState } from 'react';
import { Plus, Pencil, X, Save } from 'lucide-react';
import './admin-services.css';
import { api } from '../../lib/api';
import type { ManagedService } from '../../lib/services';

export function AdminServices({ doctors }: { doctors: { id: string; name: string }[] }) {
  const [items, setItems] = useState<(ManagedService & { upcomingAppointments: number })[]>([]);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [edit, setEdit] = useState<ManagedService | null>(null);
  const load = async () => { const data = await api.getAdminServices(); setItems(data); setLoaded(true); };
  useEffect(() => { load().catch(e => setError(e.message)); }, []);
  const save = async (service: ManagedService) => {
    setPending(true); setError('');
    try { await api.saveService(service); await load(); setEdit(null); }
    catch (e) { setError((e as Error).message); }
    finally { setPending(false); }
  };
  const categories = [...new Set(items.map(s => s.category))];
  const filtered = items.filter(s => (!category || s.category === category) && s.name.toLowerCase().includes(search.toLowerCase()));
  const field = 'as-field';
  return <section className="admin-services">
    <div className="as-toolbar">
      <input aria-label="Поиск услуг" placeholder="Поиск услуг" className={field + ' max-w-xs'} value={search} onChange={e => setSearch(e.target.value)} />
      <select aria-label="Категория" className={field + ' max-w-xs'} value={category} onChange={e => setCategory(e.target.value)}><option value="">Все категории ({categories.length})</option>{categories.map(c => <option key={c} value={c}>{c} ({items.filter(s => s.category === c).length})</option>)}</select>
      <button className="as-primary" onClick={() => setEdit({ id: '', name: '', category: category || 'Консультации', department: '', price: '', amount: null, durationMinutes: 30, revision: 1, visible: false, bookable: false, doctorIds: [] })}><Plus size={18} />Добавить услугу</button>
    </div>
    <div className="as-summary"><h2>{category || 'Все услуги'} <span>{filtered.length}</span></h2>{(category || search) && <button className="as-reset" onClick={() => { setCategory(''); setSearch(''); }}>Сбросить фильтры</button>}</div>
    {error && <div role="alert" className="text-red-700">{error} <button onClick={() => load().catch(e => setError(e.message))}>Обновить</button></div>}
    {!loaded && !error && <p role="status">Загрузка…</p>}
    <div className="as-table-wrap"><table className="as-table"><thead><tr className="border-b"><th className="p-3">Услуга</th><th>На сайте</th><th>Онлайн-запись</th><th>Цена</th><th>Длительность</th><th>Будущие записи</th><th /></tr></thead><tbody>
      {filtered.map(s => <tr key={s.id} className="border-b">
        <td className="as-name"><strong>{s.name}</strong><div className="text-gray-500">{s.category}</div></td>
        <td data-label="На сайте"><input className="as-switch" type="checkbox" role="switch" aria-label={`${s.name}: на сайте`} checked={s.visible} disabled={pending} onChange={e => save({ ...s, visible: e.target.checked })} /></td>
        <td data-label="Онлайн-запись"><input className="as-switch" type="checkbox" role="switch" aria-label={`${s.name}: онлайн-запись`} checked={s.bookable} disabled={pending} onChange={e => save({ ...s, bookable: e.target.checked })} /></td>
        <td data-label="Цена">{s.price}</td><td data-label="Длительность">{s.durationMinutes} мин</td><td data-label="Будущие записи">{s.upcomingAppointments}</td>
        <td className="as-edit-cell"><button className="as-icon" title="Изменить услугу" aria-label={`Изменить ${s.name}`} onClick={() => setEdit(s)}><Pencil size={18} /></button></td>
      </tr>)}
    </tbody></table>{loaded && filtered.length === 0 && <p className="as-empty">Услуги не найдены</p>}</div>
    {edit && <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"><form role="dialog" aria-modal="true" aria-label="Редактирование услуги" className="bg-white rounded-lg p-6 w-full max-w-xl max-h-[90vh] overflow-y-auto space-y-4" onSubmit={e => { e.preventDefault(); save(edit); }}>
      <div className="flex justify-between"><h2 className="text-xl font-bold">{edit.id ? 'Изменить услугу' : 'Новая услуга'}</h2><button type="button" disabled={pending} aria-label="Закрыть" onClick={() => setEdit(null)}><X /></button></div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {(['name', 'category', 'department'] as const).map((key, i) => <label className="block" key={key}>{['Название', 'Категория', 'Направление'][i]}<input className={field} required maxLength={160} list={key === 'category' ? 'service-categories' : undefined} value={edit[key]} onChange={e => setEdit({ ...edit, [key]: e.target.value })} /></label>)}
      <datalist id="service-categories">{categories.map(c => <option key={c} value={c} />)}</datalist>
      <label className="block">Цена, сом<input className={field} type="number" min="0" max="10000000" placeholder="Уточняйте" value={edit.amount ?? ''} onChange={e => setEdit({ ...edit, amount: e.target.value === '' ? null : Number(e.target.value) })} /></label>
      <label className="block">Длительность, мин<input className={field} type="number" required min="5" max="480" value={edit.durationMinutes} onChange={e => setEdit({ ...edit, durationMinutes: Number(e.target.value) })} /></label>
      <label className="block">Описание<textarea className={field} maxLength={1200} value={edit.description || ''} onChange={e => setEdit({ ...edit, description: e.target.value })} /></label>
      <fieldset><legend className="font-bold">Специалисты</legend>{doctors.map(d => <label className="block py-1" key={d.id}><input type="checkbox" checked={edit.doctorIds?.includes(d.id) || false} onChange={e => setEdit({ ...edit, doctorIds: e.target.checked ? [...(edit.doctorIds || []), d.id] : edit.doctorIds?.filter(id => id !== d.id) })} /> {d.name}</label>)}</fieldset>
      <label className="block"><input type="checkbox" checked={edit.visible} onChange={e => setEdit({ ...edit, visible: e.target.checked })} /> На сайте</label>
      <label className="block"><input type="checkbox" checked={edit.bookable} onChange={e => setEdit({ ...edit, bookable: e.target.checked })} /> Онлайн-запись</label>
      <button disabled={pending} className="as-primary" type="submit"><Save size={18} />{pending ? 'Сохранение…' : 'Сохранить'}</button>
    </form></div>}
  </section>;
}

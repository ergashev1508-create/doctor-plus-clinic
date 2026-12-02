import React, { useEffect, useState } from 'react';
import { ArrowRight, ArrowLeft, Award, Clock3, MapPin, Menu, Phone, Plus, X, Star, MessageCircle, Map, Quote } from 'lucide-react';
import { CLINIC_INFO as clinic } from './constants';
import { api } from './lib/api';
import { useServices } from './lib/useServices';
import { BookingFlow } from './components/BookingFlow';
import './clinic-preview.css';

const mapUrl = 'https://2gis.kg/bishkek/search/' + encodeURIComponent(clinic.address);
const links = [['booking', 'Запись'], ['doctors', 'Врачи'], ['prices', 'Цены'], ['reviews', 'Отзывы'], ['contacts', 'Контакты']];

export default function ClinicPreview() {
  const { services: PRICES, error: catalogError } = useServices();
  const [DOCTORS, setDoctors] = useState<any[]>([]);
  const [bookingOpen, setBookingOpen] = useState(false);
  useEffect(() => { api.getDoctors().then(setDoctors).catch(() => setDoctors([])); }, []);
  const categories = [...new Set(PRICES.map(s => s.category))];
  const departments = [...new Set(PRICES.filter(s => s.bookable).map(s => s.department))];
  const [menu, setMenu] = useState(false);
  const [category, setCategory] = useState('');
  const [filter, setFilter] = useState('Все');
  const [department, setDepartment] = useState<string | null>(null);
  const prices = PRICES.filter(s => s.category === (category || categories[0]));
  return <div className="reference-clinic">
    {catalogError && <p role="alert">{catalogError}</p>}
    {bookingOpen && <div className="rc-booking-overlay" role="dialog" aria-modal="true" aria-label="Запись на прием"><div><button className="rc-booking-close" aria-label="Закрыть запись" onClick={() => setBookingOpen(false)}><X /></button><BookingFlow /></div></div>}
    <header><div className="rc-wrap rc-header"><a href="#home" className="rc-brand"><span><Plus strokeWidth={3} /></span><div>Доктор Плюс<small>МЕДЦЕНТР · БИШКЕК</small></div></a><nav className={menu ? 'open' : ''} aria-label="Основная навигация">{links.map(([id,label]) => <a key={id} href={`#${id}`} onClick={() => setMenu(false)}>{label}</a>)}</nav><div className="rc-phone"><a href={`tel:+${clinic.whatsapp}`}>{clinic.phone}</a><small>Пн–Сб 08:00–18:00</small></div><a className="rc-login" href="/admin/login">Войти</a><a className="rc-btn rc-header-cta" href="#booking">Записаться</a><button className="rc-menu" aria-label={menu ? 'Закрыть меню' : 'Открыть меню'} aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button></div></header>
    <main><section id="home" className="rc-hero"><div className="rc-wrap rc-hero-grid"><div><div className="rc-award"><Award size={17} />{clinic.awards[0]}</div><h1>Ваше<br />здоровье —<br /><em>наш<br />приоритет<span>.</span></em></h1><p className="rc-lead">Современная диагностика, опытные специалисты и удобная онлайн-запись в одном месте.</p><div className="rc-actions"><a className="rc-btn" href="#booking">Записаться на приём <ArrowRight size={18} /></a><a className="rc-link" href="#doctors">Наши специалисты</a></div><div className="rc-stats"><div><strong>{clinic.rating}</strong><small>средняя оценка</small></div><div><strong>{clinic.reviewsCount}+</strong><small>отзывов пациентов</small></div><div><strong>{PRICES.length}</strong><small>медицинских услуг</small></div></div></div><div className="rc-hero-media rc-reception"><img src="/clinic-reception.jpg" alt="Ресепшен медицинского центра Доктор Плюс" width={960} height={1280} fetchPriority="high" /></div></div></section>
    <section id="booking" className="rc-section"><div className="rc-wrap"><span className="rc-kicker">ОНЛАЙН-ЗАПИСЬ</span><h2>Записаться к врачу</h2><p className="rc-intro">Выберите направление и услугу, затем перейдите к выбору врача и свободного времени в онлайн-записи.</p><ol className="rc-steps">{['Направление','Услуга','Врач и время','Ваши контакты'].map((label,i) => <li key={label} className={i === (department ? 1 : 0) ? 'active' : ''} aria-current={i === (department ? 1 : 0) ? 'step' : undefined}><small>Шаг {i+1}{i === (department ? 1 : 0) ? ' · сейчас' : ''}</small><strong>{label}</strong></li>)}</ol>
    {department && <button className="rc-back" onClick={() => setDepartment(null)}><ArrowLeft size={16} /> Все направления</button>}<div className="rc-departments">{department ? PRICES.filter(s => s.department === department && s.bookable !== false).map(s => <a className="rc-department" key={s.id} href="#booking" onClick={e => { e.preventDefault(); setBookingOpen(true); }}><div><strong>{s.name}</strong><small>{s.price} · Выбрать время</small></div><ArrowRight size={17} /></a>) : departments.map(d => <button className="rc-department" key={d} onClick={() => setDepartment(d)}><div><strong>{d}</strong><small>Услуг: {PRICES.filter(s => s.department === d && s.bookable !== false).length}</small></div><ArrowRight size={17} /></button>)}</div><div className="rc-plasma"><div><span className="rc-kicker">СПЕЦИАЛИЗИРОВАННОЕ НАПРАВЛЕНИЕ</span><h3>Плазмаферез</h3><p>Консультация специалиста, подготовка и запись на процедуру.</p></div><a className="rc-btn rc-white" href="#booking" onClick={e => { e.preventDefault(); setBookingOpen(true); }}>Записаться <ArrowRight size={17} /></a></div></div></section>
    <section id="doctors" className="rc-section rc-blue">
      <div className="rc-wrap">
        <span className="rc-kicker">ВРАЧИ</span><h2>Наши специалисты</h2>
        <div className="rc-tabs" aria-label="Специализация врача">
          {['Все', ...new Set(DOCTORS.map(d => d.department))].map(d => <button key={d} className={filter === d ? 'active' : ''} aria-pressed={filter === d} onClick={() => setFilter(d)}>{d}</button>)}
        </div>
        <div className="rc-doctors">
          {DOCTORS.filter(d => filter === 'Все' || d.department === filter).map(d => <article key={d.id} className="rc-doctor">
            <div className="rc-doctor-head">
              {d.photoUrl ? <img src={d.photoUrl} alt={d.name} /> : <span className="rc-doctor-initials" aria-hidden="true">{d.name.split(' ').slice(0, 2).map(part => part[0]).join('')}</span>}
              <div><span className="rc-kicker">{d.department}</span><h3>{d.name}</h3><p>{d.specialty}</p></div>
            </div>
            <div className="rc-doctor-meta"><span><Clock3 size={15} />{d.schedule}</span>{d.reviewCount > 0 && d.rating > 0 && <span><Star size={14} fill="currentColor" />{d.rating}</span>}</div>
            <a className="rc-btn rc-outline" href="#booking" onClick={e => { e.preventDefault(); setBookingOpen(true); }}>Записаться</a>
          </article>)}
        </div>
      </div>
    </section>
    <section id="prices" className="rc-section"><div className="rc-wrap rc-price-layout"><div><span className="rc-kicker">ПРАЙС-ЛИСТ</span><h2>Цены на<br />услуги</h2><p>Выберите категорию, чтобы увидеть стоимость. Точную сумму по редким процедурам подскажет регистратура.</p><a className="rc-price-phone" href={`tel:+${clinic.whatsapp}`}><Phone size={17} />{clinic.phone}</a></div><div><div className="rc-tabs" aria-label="Категории цен">{categories.map(c => <button key={c} className={(category || categories[0]) === c ? 'active' : ''} aria-pressed={category === c} onClick={() => setCategory(c)}>{c} <span>{PRICES.filter(s => s.category === c).length}</span></button>)}</div><div className="rc-prices"><div className="rc-prices-heading"><h3>{category || categories[0]}</h3><small>Услуг: {prices.length}</small></div>{prices.map(s => <div className="rc-price-row" key={s.id}><div><h4>{s.name}</h4><p>{s.description}</p></div><div><strong>{s.price}</strong><small>{s.duration}</small></div></div>)}<div className="rc-prices-footer"><span>Выбрали услугу? Запишитесь онлайн.</span><a className="rc-link" href="#booking" onClick={e => { e.preventDefault(); setBookingOpen(true); }}>Записаться онлайн <ArrowRight size={14} /></a></div></div></div></div></section>
    <section id="reviews" className="rc-section rc-reviews"><div className="rc-wrap"><span className="rc-kicker">ОТЗЫВЫ</span><div className="rc-review-heading"><div><h2>Что говорят пациенты</h2><p>Нам важно мнение каждого пациента. Отзывы помогают улучшать сервис каждый день.</p></div><div className="rc-review-stats"><div><strong><Star size={23} fill="currentColor" />{clinic.rating}</strong><small>средняя оценка</small></div><div><strong>{clinic.reviewsCount}+</strong><small>отзывов пациентов</small></div></div></div><div className="rc-review-note"><Quote size={28} /><p>Читайте отзывы пациентов и делитесь своим опытом посещения клиники в 2GIS.</p><a className="rc-btn rc-white" href={clinic.reviewsUrl}>Оставить отзыв в 2ГИС <ArrowRight size={17} /></a></div></div></section>
    <section id="contacts" className="rc-section rc-blue"><div className="rc-wrap"><span className="rc-kicker">КАК НАС НАЙТИ</span><h2>Контакты</h2><div className="rc-contacts"><div className="rc-contact-card"><div><MapPin /><section><small>АДРЕС КЛИНИКИ</small><strong>ул. Махатмы Ганди, 201, Бишкек</strong></section></div><div><Phone /><section><small>ТЕЛЕФОН РЕГИСТРАТУРЫ</small><a href={`tel:+${clinic.whatsapp}`}>{clinic.phone}</a></section></div><div><Clock3 /><section><small>ГРАФИК РАБОТЫ</small><strong>{clinic.hours}</strong></section></div><div><MessageCircle /><section><small>WHATSAPP</small><a href={`https://wa.me/${clinic.whatsapp}`}>Написать в регистратуру</a></section></div><div className="rc-actions"><a className="rc-btn" href={mapUrl} target="_blank" rel="noreferrer">Открыть в 2GIS <ArrowRight size={16} /></a><a className="rc-btn rc-outline" href={`tel:+${clinic.whatsapp}`}>Позвонить</a></div></div><a className="rc-map" href={mapUrl} target="_blank" rel="noreferrer"><Map size={42} /><strong>Доктор Плюс · Бишкек</strong><span>ул. Махатмы Ганди, 201</span><span className="rc-map-link">Открыть карту и маршрут <ArrowRight size={18} /></span></a></div></div></section>
    </main><footer className="rc-wrap rc-footer"><strong>Медицинский центр «Доктор Плюс», Бишкек</strong><nav>{links.map(([id,label]) => <a key={id} href={`#${id}`}>{label}</a>)}</nav></footer>
  </div>;
}

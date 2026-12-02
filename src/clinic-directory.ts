import { DOCTORS } from './constants';

// Public directory entries restored from the clinic screenshots, not booking records.
const additionalDoctors = [
  { id: 'iliyasova-zarina', name: 'Илиясова Зарина Советовна', specialty: 'Гинеколог', department: 'Гинекология', schedule: 'Пн-Сб: 09:00 - 13:00' },
  { id: 'kabylova-saikal', name: 'Кабылова Сайкал', specialty: 'Логопед-дефектолог', department: 'Логопед-дефектолог', schedule: 'Ср, Пт: 11:00 - 16:30' },
  { id: 'mansur-nigmat', name: 'Мансур Нигмат', specialty: 'ЛОР-врач', department: 'ЛОР', schedule: 'Пн-Сб: 09:00 - 16:00' },
  { id: 'esenova-tolkun', name: 'Толкун Абдысултановна Эсенова', specialty: 'Гинеколог', department: 'Гинекология', schedule: 'Пн-Сб: 13:00 - 18:00' },
  { id: 'procedure-room', name: 'Процедурный кабинет', specialty: 'Медсестринские процедуры', department: 'Процедурный кабинет', schedule: 'Пн-Сб: 08:00 - 18:00' },
].map(doctor => ({ ...doctor, photoUrl: '', rating: null }));

export const CLINIC_DIRECTORY = [...DOCTORS, ...additionalDoctors];

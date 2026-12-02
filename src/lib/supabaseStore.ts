import {
  type AdminUserRecord,
  type BookingRecord,
  type ClinicStore,
  type DoctorRecord,
  type NotificationRecord,
  type PatientRecord,
  type ReviewRecord,
} from "./db.ts";
import { seedServices } from './services';

const supabaseUrl = process.env.SUPABASE_URL?.replace(/\/$/, "");
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

export const isSupabaseConfigured = () => Boolean(supabaseUrl && supabaseServiceKey);

type SupabaseRow = Record<string, unknown>;

async function supabaseRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (!isSupabaseConfigured()) {
    throw new Error("Supabase is not configured.");
  }

  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: supabaseServiceKey!,
      ...(!supabaseServiceKey!.startsWith('sb_secret_') ? {Authorization: `Bearer ${supabaseServiceKey}`} : {}),
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw Object.assign(new Error(detail.code === '40001' ? 'Clinic data changed; refresh and retry.' : 'Database request failed.'), {status: detail.code === '40001' ? 409 : 503});
  }

  if (response.status === 204) {
    return null as T;
  }

  return response.json() as Promise<T>;
}

const fromDoctorRow = (row: SupabaseRow): DoctorRecord => ({
  id: String(row.id || ""),
  name: String(row.name || ""),
  specialty: String(row.specialty || ""),
  department: String(row.department || ""),
  photoUrl: String(row.photo_url || ""),
  rating: Number(row.rating || 0),
  schedule: String(row.schedule || ""),
});

const toDoctorRow = (doctor: DoctorRecord) => ({
  id: doctor.id,
  name: doctor.name,
  specialty: doctor.specialty,
  department: doctor.department,
  photo_url: doctor.photoUrl,
  rating: doctor.rating,
  schedule: doctor.schedule,
});

const fromReviewRow = (row: SupabaseRow): ReviewRecord => ({
  id: String(row.id || ""),
  author: String(row.author || ""),
  rating: Number(row.rating || 0),
  text: String(row.text || ""),
  date: String(row.date || ""),
  source: String(row.source || ""),
  doctorId: row.doctor_id ? String(row.doctor_id) : null,
});

const toReviewRow = (review: ReviewRecord) => ({
  id: review.id,
  author: review.author,
  rating: review.rating,
  text: review.text,
  date: review.date,
  source: review.source,
  doctor_id: review.doctorId || null,
});

const fromBookingRow = (row: SupabaseRow): BookingRecord => ({
  serviceId: row.service_id == null ? undefined : String(row.service_id),
  durationMinutes: row.duration_minutes == null ? undefined : Number(row.duration_minutes),
  id: String(row.id || ""),
  doctorId: String(row.doctor_id || ""),
  patientFirstName: String(row.patient_first_name || ""),
  patientLastName: String(row.patient_last_name || ""),
  patientPhone: String(row.patient_phone || ""),
  appointmentDate: String(row.appointment_date || ""),
  appointmentTime: String(row.appointment_time || "").slice(0, 5),
  service: String(row.service || ""),
  price: Number(row.price || 0),
  notes: String(row.notes || ""),
  status: String(row.status || ""),
  createdAt: String(row.created_at || ""),
});

const toBookingRow = (booking: BookingRecord) => ({
  service_id: booking.serviceId ?? null,
  duration_minutes: booking.durationMinutes ?? null,
  id: booking.id,
  doctor_id: booking.doctorId,
  patient_first_name: booking.patientFirstName,
  patient_last_name: booking.patientLastName,
  patient_phone: booking.patientPhone,
  appointment_date: booking.appointmentDate,
  appointment_time: booking.appointmentTime,
  service: booking.service,
  price: booking.price,
  notes: booking.notes,
  status: booking.status,
  created_at: booking.createdAt,
});

const fromPatientRow = (row: SupabaseRow): PatientRecord => ({
  id: String(row.id || ""),
  firstName: String(row.first_name || ""),
  lastName: String(row.last_name || ""),
  phone: String(row.phone || ""),
  totalVisits: Number(row.total_visits || 0),
  lastVisitDate: row.last_visit_date ? String(row.last_visit_date) : null,
  totalPaid: Number(row.total_paid || 0),
  createdAt: String(row.created_at || ""),
});

const toPatientRow = (patient: PatientRecord) => ({
  id: patient.id,
  first_name: patient.firstName,
  last_name: patient.lastName,
  phone: patient.phone,
  total_visits: patient.totalVisits,
  last_visit_date: patient.lastVisitDate,
  total_paid: patient.totalPaid,
  created_at: patient.createdAt,
});

const fromNotificationRow = (row: SupabaseRow): NotificationRecord => ({
  id: String(row.id || ""),
  bookingId: String(row.booking_id || ""),
  message: String(row.message || ""),
  isRead: Boolean(row.is_read),
  createdAt: String(row.created_at || ""),
});

const toNotificationRow = (notification: NotificationRecord) => ({
  id: notification.id,
  booking_id: notification.bookingId,
  message: notification.message,
  is_read: notification.isRead,
  created_at: notification.createdAt,
});

const fromAdminUserRow = (row: SupabaseRow): AdminUserRecord => ({
  id: String(row.id || ""),
  username: String(row.username || ""),
  passwordHash: String(row.password_hash || ""),
  lastLogin: row.last_login ? String(row.last_login) : null,
});

const toAdminUserRow = (admin: AdminUserRecord) => ({
  id: admin.id,
  username: admin.username,
  password_hash: admin.passwordHash,
  last_login: admin.lastLogin,
});

type Snapshot = { revision: string } & Record<'doctors'|'reviews'|'bookings'|'patients'|'notifications'|'admin_users'|'settings', SupabaseRow[]>;
export async function loadClinic(full: boolean, slotDate: string | null) {
  const raw = await supabaseRequest<Snapshot>('rpc/clinic_snapshot', {
    method: 'POST', body: JSON.stringify({ full_access: full, slot_date: slotDate }),
  });
  const settings = Object.fromEntries(raw.settings.map(row => [String(row.key), String(row.value)]));
  const store: ClinicStore = {
    doctors: raw.doctors.map(fromDoctorRow), reviews: raw.reviews.map(fromReviewRow),
    bookings: raw.bookings.map(fromBookingRow), patients: raw.patients.map(fromPatientRow),
    notifications: raw.notifications.map(fromNotificationRow), adminUsers: raw.admin_users.map(fromAdminUserRow),
    services: settings['redesign.services'] ? JSON.parse(settings['redesign.services']) : seedServices(),
    bookingHours: settings['redesign.hours'] ? JSON.parse(settings['redesign.hours']) : [],
    settings: Object.fromEntries(Object.entries(settings).filter(([k]) => !k.startsWith('redesign.'))),
  };
  return { store, revision: raw.revision };
}

function rows(s: ClinicStore): Record<string, SupabaseRow[]> {
  return {
    doctors: s.doctors.map(toDoctorRow), admin_users: s.adminUsers.map(toAdminUserRow),
    patients: s.patients.map(toPatientRow), reviews: s.reviews.map(toReviewRow),
    bookings: s.bookings.map(toBookingRow), notifications: s.notifications.map(toNotificationRow),
    settings: Object.entries(s.settings).map(([key,value]) => ({key,value})),
  };
}

export async function saveClinic(before: ClinicStore, after: ClinicStore, revision: string) {
  const old = rows(before), next = rows(after);
  const writes = [], removes = [];
  for (const table of Object.keys(old)) {
    const key = table === 'settings' ? 'key' : 'id';
    const prev = new Map(old[table].map(row => [row[key],row]));
    for (const row of next[table]) {
      const existing = prev.get(row[key]);
      if (!existing) writes.push({table, action:'insert', row});
      else if (JSON.stringify(row) !== JSON.stringify(existing)) writes.push({table, action:'update', row});
      prev.delete(row[key]);
    }
    for (const id of prev.keys()) removes.unshift({table,action:'delete',id});
  }
  for (const [field,key] of [['services','redesign.services'],['bookingHours','redesign.hours']] as const) {
    if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) {
      writes.push({table:'settings',action:'config',row:{key,value:JSON.stringify(after[field])}});
    }
  }
  await supabaseRequest('rpc/clinic_apply',{method:'POST',body:JSON.stringify({expected_revision:revision, changes:[...writes,...removes]})});
}

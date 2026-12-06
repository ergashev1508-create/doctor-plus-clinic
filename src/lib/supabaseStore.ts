import {
  createSeedStore,
  normalizeStore,
  type AdminUserRecord,
  type BookingRecord,
  type ClinicStore,
  type DoctorRecord,
  type NotificationRecord,
  type PatientRecord,
  type ReviewRecord,
} from "./db.ts";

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
      Authorization: `Bearer ${supabaseServiceKey}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase error ${response.status}: ${message}`);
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


const CONFIG = 'booking_config_v1';

async function readRows(table: string) {
  const rows: SupabaseRow[] = [];
  for (;;) {
    const key = table === 'settings' ? 'key' : 'id';
    const page = await supabaseRequest<SupabaseRow[]>(table + '?select=*&order=' + key + '&limit=500&offset=' + rows.length);
    rows.push(...page);
    if (page.length < 500) return rows;
  }
}

export async function readSupabaseStore(): Promise<ClinicStore> {
  const [doctors, reviews, bookings, patients, notifications, adminUsers, settings] = await Promise.all(
    ['doctors', 'reviews', 'bookings', 'patients', 'notifications', 'admin_users', 'settings'].map(readRows)
  );
  // Keep compatibility with the deployed schema, including appointments made before service IDs existed.
  const values = Object.fromEntries(settings.map(row => [String(row.key), String(row.value)]));
  const config = JSON.parse(values[CONFIG] || '{}');
  return normalizeStore({
    doctors: doctors.map(fromDoctorRow),
    reviews: reviews.map(fromReviewRow),
    bookings: bookings.map(row => {
      const booking = fromBookingRow(row);
      const detail = config.appointments?.[booking.id];
      return detail ? { ...booking, serviceId: detail.serviceId, durationMinutes: detail.durationMinutes } : booking;
    }),
    patients: patients.map(fromPatientRow),
    notifications: notifications.map(fromNotificationRow),
    adminUsers: adminUsers.map(fromAdminUserRow),
    services: config.services,
    bookingHours: config.bookingHours,
    settings: values,
  });
}

function tables(store: ClinicStore) {
  const appointments = Object.fromEntries(store.bookings.filter(b => b.serviceId).map(b =>
    [b.id, { serviceId: b.serviceId, durationMinutes: b.durationMinutes }]
  ));
  const settings = { ...store.settings, [CONFIG]: JSON.stringify({
    services: store.services, bookingHours: store.bookingHours, appointments,
  }) };
  return {
    doctors: store.doctors.map(toDoctorRow),
    reviews: store.reviews.map(toReviewRow),
    patients: store.patients.map(toPatientRow),
    bookings: store.bookings.map(toBookingRow),
    notifications: store.notifications.map(toNotificationRow),
    admin_users: store.adminUsers.map(toAdminUserRow),
    settings: Object.entries(settings).map(([key, value]) => ({ key, value })),
  };
}

export async function writeSupabaseStore(store: ClinicStore, previous?: ClinicStore) {
  const before = previous && tables(previous);
  const after = tables(store);
  const removed: string[] = [];
  for (const table of Object.keys(after) as (keyof typeof after)[]) {
    const key = table === 'settings' ? 'key' : 'id';
    const id = (row: SupabaseRow) => String(row[key]);
    const old = new Map((before?.[table] || []).map(row => [id(row), JSON.stringify(row)] as const));
    const changed = after[table].filter(row => {
      const different = old.get(id(row)) !== JSON.stringify(row);
      old.delete(id(row));
      return different;
    });
    if (changed.length) {
      await supabaseRequest(table, {
        method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify(changed),
      });
    }
    for (const value of old.keys()) removed.push(table + '?' + key + '=eq.' + encodeURIComponent(value));
  }
  // Remove children before parents. Never clear a table on a normal save.
  for (const path of removed.reverse()) await supabaseRequest(path, { method: 'DELETE' });
}

export async function initSupabaseStore() {
  // A partially populated database must never be replaced with demo data.
  const [doctors, admins] = await Promise.all([readRows('doctors'), readRows('admin_users')]);
  if (!doctors.length && !admins.length) await writeSupabaseStore(createSeedStore());
}

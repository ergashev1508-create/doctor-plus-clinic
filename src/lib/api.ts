import type { ManagedService } from './services';
import type { BookingHours } from './booking-hours';
import type { Doctor } from '../types';
type RequestOptions = {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(path, {
    method: options.method || "GET",
    credentials: "same-origin",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.error) {
        message = data.error;
      }
    } catch {
      // Ignore JSON parsing failures and keep the default message.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

const savedPortraits = new Map([
  ['kabylov-zhyldyzbek-saparovich', '/doctors/kabylov-zhyldyzbek-saparovich.jpeg'],
  ['sultangazy-kyzy-nazgul', '/doctors/sultangazy-kyzy-nazgul.webp'],
  ['kabulova-gulbara-saparalievna', '/doctors/kabulova-gulbara-saparalievna.webp'],
  ['moldosheva-gulzat-sharshebaevna', '/doctors/moldosheva-gulzat-sharshebaevna.webp'],
]);

function withPortrait(doctor: Doctor) {
  const saved = savedPortraits.get(doctor.id);
  const legacy = doctor.photoUrl?.startsWith('https://odoctor.kg/') &&
    doctor.photoUrl.endsWith('/' + doctor.id + '.jpg');
  return saved && (!doctor.photoUrl || legacy) ? { ...doctor, photoUrl: saved } : doctor;
}

export const api = {
  getCatalog: async () => {
    const { doctors, services } = await request<{ doctors: Doctor[]; services: ManagedService[] }>('/api/catalog');
    return { doctors: doctors.map(withPortrait), services };
  },
  getServices: () => request<ManagedService[]>('/api/services'),
  getAdminServices: () => request<(ManagedService & { upcomingAppointments: number })[]>('/api/admin/services'),
  saveService: (service: ManagedService) => request<ManagedService>(service.id ? `/api/admin/services/${service.id}` : '/api/admin/services', { method: service.id ? 'PATCH' : 'POST', body: service }),
  getDoctors: async () => (await request<Doctor[]>("/api/doctors")).map(withPortrait),

  getReviews: async () => request<any[]>("/api/reviews"),

  submitReview: async (data: any) =>
    request<{ id: string }>("/api/reviews", {
      method: "POST",
      body: data,
    }),

  getBookingSlots: (doctorId: string, date: string, serviceId: string) => {
    const params = new URLSearchParams({ doctorId, date, serviceId });
    return request<{ slots: string[] }>(`/api/availability?${params}`);
  },
  getBookingHours: (doctorId: string, day: string) =>
    request<BookingHours & { customized: boolean }>(`/api/admin/booking-hours?${new URLSearchParams({ doctorId, day })}`),
  saveBookingHours: (doctorId: string, day: string, hours: BookingHours | null) =>
    request<BookingHours & { customized: boolean }>('/api/admin/booking-hours', { method: 'PATCH', body: { doctorId, day, ...(hours ?? { reset: true }) } }),

  createAppointment: async (data: any) =>
    request<{ id: string; status: string }>("/api/appointments", {
      method: "POST",
      body: data,
    }),

  login: async (credentials?: { username?: string; password?: string }) => {
    if (!credentials?.username || !credentials?.password) {
      throw new Error("Username and password are required.");
    }

    return request<{ success: boolean; user: { username?: string; email?: string }; isAdmin: boolean }>(
      "/api/auth/login",
      {
        method: "POST",
        body: credentials,
      }
    );
  },

  logout: async () => request<{ success: boolean }>("/api/auth/logout", { method: "POST" }),

  getMe: async () =>
    request<{ user: { username?: string | null; email?: string | null }; isAdmin: boolean } | null>(
      "/api/auth/me"
    ),

  getStats: async () => request<any>("/api/admin/stats"),

  getAppointments: async () => request<any[]>("/api/admin/appointments"),

  getLogs: async () => request<any[]>("/api/admin/logs"),

  getPatients: async () => request<any[]>("/api/admin/patients"),

  getRevenue: async () => request<any[]>("/api/admin/revenue"),

  markAllNotificationsRead: async () =>
    request<{ success: boolean }>("/api/admin/notifications/read-all", {
      method: "PATCH",
    }),

  updateAppointmentStatus: async (id: string, status: string) =>
    request<{ success: boolean }>(`/api/admin/appointments/${id}/status`, {
      method: "PATCH",
      body: { status },
    }),

  deleteAppointment: async (id: string) =>
    request<{ success: boolean }>(`/api/admin/appointments/${id}`, {
      method: "DELETE",
    }),

  changePassword: async (currentPassword: string, newPassword: string) =>
    request<{ success: boolean }>("/api/admin/password", {
      method: "POST",
      body: { currentPassword, newPassword },
    }),

  downloadBackup: async () => {
    const response = await fetch("/api/admin/backup", {
      credentials: "same-origin",
    });

    if (!response.ok) {
      let message = `Backup failed (${response.status})`;
      try {
        const data = await response.json();
        if (data?.error) {
          message = data.error;
        }
      } catch {
        // Ignore parsing errors.
      }
      throw new Error(message);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `clinic-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },

  seedData: async (onProgress?: (msg: string) => void) => {
    onProgress?.("Initializing local database...");
    const result = await request<{ success: boolean }>("/api/admin/seed", { method: "POST" });
    onProgress?.("Local database ready.");
    return result;
  },
};

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const directory = mkdtempSync(join(tmpdir(), 'booking-hours-'));
const file = join(directory, 'clinic.json');
const base = 'http://127.0.0.1:4186';
const processHandle = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
  env: { ...process.env, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', PORT: '4186', HOST: '127.0.0.1', NODE_ENV: 'production', CLINIC_DATA_PATH: file },
  stdio: 'ignore',
});
let cookie = '';
const request = (path, body, method = 'GET') => fetch(base + path, {
  method, body: body ? JSON.stringify(body) : undefined,
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
});

try {
  let ready = false;
  for (let i = 0; i < 40 && !ready; i++) {
    try { ready = (await request('/api/doctors')).ok; }
    catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
  assert.ok(ready, 'test server started');
  const doctorId = 'kabulova-gulbara-saparalievna';
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() + ((8 - monday.getUTCDay()) % 7 || 7));
  const date = monday.toISOString().slice(0, 10);
  const services = (await (await request('/api/services')).json()).filter(s => s.bookable && s.doctorIds?.includes(doctorId));
  assert.equal(services.length, 24);
  assert.equal(services.filter(s => s.category === 'УЗИ').length, 21);
  assert.deepEqual(services.filter(s => s.category !== 'УЗИ').map(s => [s.name, s.amount, s.durationMinutes]), [
    ['Первичный осмотр врача', 1000, 40], ['Вторичный осмотр врача', 800, 30], ['ЭКГ', 400, 15],
  ]);
  const service = services.find(s => s.durationMinutes <= 30);
  const anotherService = services.find(s => s.id !== service.id && s.durationMinutes <= 30);
  assert.ok(anotherService);
  const availability = async (id = service.id) => (await (await request(`/api/availability?${new URLSearchParams({ doctorId, date, serviceId: id })}`)).json()).slots;
  const edit = (day, value) => request('/api/admin/booking-hours', { doctorId, day, ...value }, 'PATCH');
  const booking = { doctorId, serviceId: service.id, date, time: '13:00', patientName: 'Demo', patientLastName: 'Patient', patientPhone: '996555000000' };
  assert.equal((await edit('mon', { enabled: false, slots: [] })).status, 401);
  const login = await request('/api/auth/login', { username: 'doctorplus_admin', password: 'admin2025' }, 'POST');
  assert.equal(login.status, 200);
  cookie = login.headers.get('set-cookie').split(';')[0];
  const catalog = async () => (await request('/api/catalog')).json();
  const schedule = async () => (await catalog()).doctors.find(d => d.id === doctorId).schedule;
  assert.equal(await schedule(), 'Пн–Пт: 09:00–16:00');
  const membraneId = 'efferent-membrane-plasma';
  const membrane = async () => (await catalog()).services.find(s => s.id === membraneId);
  const changeMembrane = async changes => {
    const current = (await (await request('/api/admin/services')).json()).find(s => s.id === membraneId);
    const response = await request('/api/admin/services/' + membraneId, { revision: current.revision, ...changes }, 'PATCH');
    assert.equal(response.status, 200);
  };
  await changeMembrane({ amount: 21500 });
  assert.equal((await membrane()).price, '21500 сом');
  assert.equal((await membrane()).duration, '90-120 мин');
  await changeMembrane({ durationMinutes: 95, bookable: false });
  assert.equal((await membrane()).duration, '95 мин');
  assert.equal((await membrane()).bookable, false);
  await changeMembrane({ visible: false });
  assert.equal(await membrane(), undefined);
  assert.equal((await request('/api/appointments', { ...booking, serviceRevision: service.revision - 1 }, 'POST')).status, 409);
  const attempts = await Promise.all([request('/api/appointments', booking, 'POST'), request('/api/appointments', booking, 'POST')]);
  assert.deepEqual(attempts.map(r => r.status).sort(), [201, 409]);
  const before = JSON.parse(readFileSync(file, 'utf8')).bookings;
  const slots = (await (await request(`/api/admin/booking-hours?doctorId=${doctorId}&day=mon`)).json()).slots;
  assert.ok((await availability()).includes('14:00'));
  assert.equal((await edit('mon', { enabled: true, slots: ['18:00'] })).status, 400);
  assert.equal((await edit('mon', { enabled: true, slots: slots.filter(slot => slot !== '14:00') })).status, 200);
  assert.equal(await schedule(), 'Пн: 09:00–14:00, 14:30–16:00; Вт–Пт: 09:00–16:00');
  for (const id of [service.id, anotherService.id]) {
    const available = await availability(id);
    assert.ok(!available.includes('14:00') && available.includes('14:30'));
    assert.equal((await request('/api/appointments', { ...booking, serviceId: id, time: '14:00' }, 'POST')).status, 409);
  }
  assert.equal((await edit('mon', { enabled: false, slots })).status, 200);
  assert.equal(await schedule(), 'Вт–Пт: 09:00–16:00');
  assert.deepEqual(await availability(), []);
  assert.equal((await edit(date, { enabled: true, slots: ['14:00'] })).status, 200);
  assert.deepEqual(await availability(), ['14:00']);
  assert.equal(await schedule(), 'Вт–Пт: 09:00–16:00');
  assert.equal((await edit(date, { reset: true })).status, 200);
  assert.deepEqual(await availability(), []);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).bookings, before);
  assert.equal((await edit('mon', { reset: true })).status, 200);
  assert.equal(await schedule(), 'Пн–Пт: 09:00–16:00');
  console.log('PASS: authentication, validation, per-slot and whole-day rules across services, date override and reset, booking enforcement, existing appointment preserved');
} finally {
  if (processHandle.exitCode === null) {
    const exited = once(processHandle, 'exit');
    processHandle.kill();
    await exited;
  }
  rmSync(directory, { recursive: true, force: true });
}

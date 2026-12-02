import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'clinic-test-'));
const file = join(dir, 'clinic.json');
const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], { env: { ...process.env, PORT: '4182', HOST: '127.0.0.1', NODE_ENV: 'production', CLINIC_DATA_PATH: file }, stdio: 'ignore' });
let cookie = '';
const call = (path, body, method = 'GET', auth = true) => fetch(`http://127.0.0.1:4182${path}`, { method, headers: { 'Content-Type': 'application/json', ...(auth ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
try {
  let ready = false;
  for (let i = 0; i < 60; i++) { try { if ((await call('/api/doctors')).ok) { ready = true; break; } } catch {} await new Promise(r => setTimeout(r, 500)); }
  assert.ok(ready, 'server started');
  const original = JSON.parse(readFileSync(file, 'utf8'));
  const docs = await (await call('/api/doctors')).json();
  assert.equal(docs.length, 9);
  assert.ok(docs.every(d => !/[ÐÑ�]/.test(d.name + d.department + d.schedule + d.specialty)));
  assert.equal((await call('/api/admin/services', undefined, 'GET', false)).status, 401);
  const login = await call('/api/auth/login', { username: 'doctorplus_admin', password: 'admin2025' }, 'POST');
  assert.equal(login.status, 200); cookie = login.headers.get('set-cookie').split(';')[0];
  const items = await (await call('/api/admin/services')).json();
  const service = items.find(s => s.bookable && s.doctorIds?.length);
  const disabled = await call(`/api/admin/services/${service.id}`, { ...service, bookable: false }, 'PATCH');
  assert.equal(disabled.status, 200);
  const saved = await disabled.json();
  assert.equal((await call(`/api/admin/services/${service.id}`, service, 'PATCH')).status, 409);
  const date = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const booking = { doctorId: service.doctorIds[0], serviceId: service.id, patientName: 'Test', patientLastName: 'Test', patientPhone: '996555000000', date, time: '10:00' };
  assert.equal((await call('/api/appointments', booking, 'POST')).status, 409);
  assert.equal((await (await call(`/api/availability?doctorId=${booking.doctorId}&serviceId=${service.id}&date=${date}&time=10:00`)).json()).available, false);
  assert.equal((await call(`/api/admin/services/${service.id}`, { ...saved, visible: false }, 'PATCH')).status, 200);
  assert.ok(!(await (await call('/api/services')).json()).some(s => s.id === service.id));
  const after = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(after.bookings, original.bookings);
  assert.equal(after.services.find(s => s.id === service.id).visible, false);
  console.log('PASS: nine doctors, encoding repair, auth, toggles, persistence, stale-edit rejection, disabled booking rejection, hidden catalog, existing bookings preserved');
} finally { child.kill(); }

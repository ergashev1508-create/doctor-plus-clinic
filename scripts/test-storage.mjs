import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://mock.invalid';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-only';
const tables = new Map();
const writes = [];
globalThis.fetch = async (url, options) => {
  const path = new URL(url);
  assert.equal(path.hostname, 'mock.invalid');
  const table = path.pathname.split('/').pop();
  const rows = tables.get(table) || new Map();
  tables.set(table, rows);
  const key = table === 'settings' ? 'key' : 'id';
  if (!options.method) return Response.json([...rows.values()].slice(Number(path.searchParams.get('offset'))));
  writes.push(table);
  if (options.method === 'DELETE') {
    assert.match(path.searchParams.get(key), /^eq\./);
    rows.delete(path.searchParams.get(key).slice(3));
  } else {
    assert.match(options.headers.Prefer, /merge-duplicates/);
    for (const row of JSON.parse(options.body)) rows.set(row[key], row);
  }
  return Response.json([]);
};

const { initStorage, readStorage, updateStorage } = await import('../src/lib/storage.ts');
await initStorage();
const doctorId = 'kabulova-gulbara-saparalievna';
const rule = { doctorId, day: 'mon', enabled: true, slots: ['10:00'] };
const service = (await readStorage()).services.find(s => s.doctorIds?.includes(doctorId));
await updateStorage(store => store.bookings.push({
  id: 'sample', doctorId, serviceId: service.id, service: service.name, durationMinutes: 40,
  appointmentDate: '2030-01-01', appointmentTime: '10:00', status: 'Новая',
  patientFirstName: 'Test', patientLastName: 'Only', patientPhone: '000', price: 0,
  notes: '', createdAt: new Date().toISOString(),
}));
const before = await readStorage();
writes.length = 0;
await updateStorage(store => {
  store.bookingHours.push(rule);
  store.services.find(s => s.id === service.id).bookable = false;
});
assert.deepEqual(writes, ['settings']);
await initStorage();
const after = await readStorage();
assert.deepEqual(after.bookingHours, [rule]);
assert.equal(after.services.find(s => s.id === service.id).bookable, false);
assert.deepEqual(after.bookings, before.bookings);
assert.equal(after.bookings[0].durationMinutes, 40);
assert.equal(after.bookings[0].serviceId, service.id);
assert.deepEqual(after.adminUsers, before.adminUsers);
console.log('PASS: Supabase mock preserved appointments and saved service and schedule changes independently');

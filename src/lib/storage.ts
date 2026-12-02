import { AsyncLocalStorage } from 'node:async_hooks';
import type { RequestHandler } from 'express';
import * as local from './db';
import { isSupabaseConfigured, loadClinic, saveClinic } from './supabaseStore';

const context = new AsyncLocalStorage<Awaited<ReturnType<typeof loadClinic>>>();
export async function initStorage() {
  if (isSupabaseConfigured()) {
    if ((process.env.SESSION_SECRET?.length ?? 0) < 32) throw new Error('Set a strong SESSION_SECRET before deploying.');
    const {store} = await loadClinic(true, null);
    if (!store.adminUsers.length || !store.doctors.length) throw new Error('Missing clinic records. Automatic seeding is disabled.');
    if (store.adminUsers.some(a => a.passwordHash === local.hashAdminPassword('admin2025')))
      throw new Error('Change the default administrator password before deploying.');
  } else {
    if (process.env.RENDER || process.env.SUPABASE_URL || process.env.SUPABASE_SERVICE_ROLE_KEY)
      throw new Error('Incomplete Supabase configuration. Refusing to use local storage.');
    local.initDb();
  }
}

export const withStorage: RequestHandler = async (req, res, next) => {
  if (!isSupabaseConfigured() || req.path === '/health') return next();
  if (req.path.startsWith('/admin/') && !(req.session as any)?.adminUserId)
    return void res.status(401).json({error:'Unauthorized'});
  const full = req.method !== 'GET' || req.path.startsWith('/admin/');
  const date = req.path === '/availability' && typeof req.query.date === 'string' && /^\d{4}-\d\d-\d\d$/.test(req.query.date) ? req.query.date : null;
  try { context.run(await loadClinic(full,date), next); }
  catch { res.status(503).json({error:'Clinic database unavailable.'}); }
};

function remoteContext() {
  const current = context.getStore();
  if (!current) throw new Error('Missing database request context.');
  return current;
}
export function readStore() {
  return isSupabaseConfigured() ? remoteContext().store : local.readStore();
}
export async function updateStore<T>(updater: (draft: local.ClinicStore) => T) {
  if (!isSupabaseConfigured()) return local.updateStore(updater);
  const current = remoteContext();
  const draft = structuredClone(current.store);
  const result = updater(draft);
  await saveClinic(current.store, draft, current.revision);
  return result;
}
export function verifyAdminCredentials(username: string, password: string) {
  return readStore().adminUsers.find(a => a.username === username && a.passwordHash === local.hashAdminPassword(password)) ?? null;
}
export { isSupabaseConfigured };

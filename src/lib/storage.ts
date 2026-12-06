import {
  hashAdminPassword,
  initDb,
  readStore,
  updateStore,
  verifyAdminCredentials,
  type AdminUserRecord,
  type ClinicStore,
} from "./db.ts";
import {
  initSupabaseStore,
  isSupabaseConfigured,
  readSupabaseStore,
  writeSupabaseStore,
} from "./supabaseStore.ts";

export async function initStorage() {
  if (isSupabaseConfigured()) {
    await initSupabaseStore();
    return;
  }

  initDb();
}

export async function readStorage(): Promise<ClinicStore> {
  if (isSupabaseConfigured()) {
    return readSupabaseStore();
  }

  return readStore();
}

let pendingWrite = Promise.resolve();

export async function updateStorage<T>(updater: (store: ClinicStore) => T): Promise<T> {
  if (isSupabaseConfigured()) {
    const write = pendingWrite.then(async () => {
      const store = await readSupabaseStore();
      const previous = structuredClone(store);
      const result = updater(store);
      await writeSupabaseStore(store, previous);
      return result;
    });
    pendingWrite = write.then(() => undefined, () => undefined);
    return write;
  }

  return updateStore(updater);
}

export async function verifyAdminCredentialsStorage(
  username: string,
  password: string
): Promise<AdminUserRecord | null> {
  if (!isSupabaseConfigured()) {
    return verifyAdminCredentials(username, password);
  }

  const store = await readSupabaseStore();
  const admin = store.adminUsers.find((item) => item.username === username);
  if (!admin) return null;
  return admin.passwordHash === hashAdminPassword(password) ? admin : null;
}

export { hashAdminPassword, isSupabaseConfigured };

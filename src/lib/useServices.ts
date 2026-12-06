import { useEffect, useState } from 'react';
import { api } from './api';
type Catalog = Awaited<ReturnType<typeof api.getCatalog>>;

export function useServices() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let request = 0;
    const refresh = async () => {
      const id = ++request;
      try {
        const result = await api.getCatalog();
        if (id === request) { setCatalog(result); setError(''); }
      } catch {
        if (id === request) setError('Не удалось обновить услуги и расписание. Попробуйте обновить страницу.');
      }
    };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => { request++; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  return { services: catalog?.services ?? [], doctors: catalog?.doctors ?? [], loading: !catalog && !error, error };
}

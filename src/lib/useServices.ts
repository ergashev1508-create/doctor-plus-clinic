import { useEffect, useState } from 'react';
import { api } from './api';
import type { ManagedService } from './services';

export function useServices() {
  const [services, setServices] = useState<ManagedService[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    const refresh = () => api.getServices().then(items => {
      if (active) { setServices(items); setError(''); }
    }).catch(() => {
      if (active) { setServices([]); setError('Не удалось загрузить услуги. Попробуйте обновить страницу.'); }
    });
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', refresh); };
  }, []);
  return { services, error };
}

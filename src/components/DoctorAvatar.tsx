import { useState } from 'react';

export function DoctorAvatar({ src, alt = '' }: { src?: string; alt?: string }) {
  const [failed, setFailed] = useState<string>();
  if (src?.trim() && src !== failed) {
    return <img src={src} alt={alt} onError={() => setFailed(src)} className="block h-full w-full object-cover" />;
  }
  return (
    <svg viewBox="0 0 80 80" aria-hidden="true" className="block h-full w-full rounded-full bg-slate-100 text-slate-400">
      <circle cx="40" cy="30" r="13" fill="currentColor" />
      <path d="M12 76c0-16 12-27 28-27s28 11 28 27v4H12z" fill="currentColor" />
    </svg>
  );
}

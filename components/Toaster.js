'use client';
import { useEffect, useState } from 'react';
import { subscribeToast } from '@/lib/toast';

export default function Toaster() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    return subscribeToast((t) => {
      setToasts((prev) => [...prev, t]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== t.id));
      }, 2600);
    });
  }, []);

  return (
    <div id="toast-root">
      {toasts.map((t) => (
        <div key={t.id} className={'toast' + (t.kind ? ' ' + t.kind : '')}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

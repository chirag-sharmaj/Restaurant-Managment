import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { getSocket } from '../lib/socket';

export function OfflineBanner({ onReconnect }: { onReconnect?: () => void }) {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [wsDisconnected, setWsDisconnected] = useState(false);

  useEffect(() => {
    const handleOnline = () => {
      setOffline(false);
      onReconnect?.();
    };
    const handleOffline = () => setOffline(true);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const sock = getSocket();
    const onDisconnect = () => setWsDisconnected(true);
    const onConnect = () => {
      setWsDisconnected(false);
      onReconnect?.();
    };

    sock.on('disconnect', onDisconnect);
    sock.on('connect', onConnect);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      sock.off('disconnect', onDisconnect);
      sock.off('connect', onConnect);
    };
  }, [onReconnect]);

  if (!offline && !wsDisconnected) return null;

  return (
    <div className="bg-amber-600 text-white px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 sticky top-0 z-50 shadow-sm">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        {offline
          ? 'You are offline. Orders and payments are paused until connection is restored.'
          : 'Reconnecting to live kitchen & table updates...'}
      </span>
    </div>
  );
}

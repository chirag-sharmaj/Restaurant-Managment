import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, Volume2, VolumeX, AlertCircle } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { getSocket } from '../lib/socket';
import {
  isNotificationSoundEnabled,
  playNotificationChime,
  setNotificationSoundEnabled,
} from '../lib/sound';

export interface NotificationItem {
  id: string;
  category: string;
  severity: string;
  title: string;
  message: string;
  tableCode?: string | null;
  orderId?: string | null;
  actionTab?: string | null;
  isRead: boolean;
  createdAt: string;
}

function relativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function NotificationCenter({
  staffToken,
  outletId,
  role,
  onNavigateTab,
}: {
  staffToken: string;
  outletId: string | null;
  role: string;
  onNavigateTab: (tab: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [soundOn, setSoundOn] = useState(isNotificationSoundEnabled);
  const [liveToast, setLiveToast] = useState<NotificationItem | null>(null);
  const [permState, setPermState] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );
  const panelRef = useRef<HTMLDivElement>(null);

  const fetchNotifications = useCallback(async () => {
    if (!outletId) return;
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications', {
        staffToken,
      });
      setNotifications(res.notifications);
      setUnreadCount(res.unreadCount);
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [outletId, staffToken]);

  useEffect(() => {
    if (!outletId) return;
    fetchNotifications();

    const sock = getSocket();
    sock.emit('join:role', { outletId, role });

    const onNew = (notif: NotificationItem) => {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === notif.id)) return prev;
        return [notif, ...prev].slice(0, 40);
      });
      setUnreadCount((c) => c + 1);
      setLiveToast(notif);
      setTimeout(() => setLiveToast((curr) => (curr?.id === notif.id ? null : curr)), 4500);
      playNotificationChime(notif.category);

      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(notif.title, { body: notif.message });
        } catch {
          // ignore
        }
      }
    };

    const onReconnect = () => {
      sock.emit('join:role', { outletId, role });
      fetchNotifications();
    };

    sock.on('notification.new', onNew);
    sock.on('connect', onReconnect);

    return () => {
      sock.off('notification.new', onNew);
      sock.off('connect', onReconnect);
    };
  }, [outletId, role, fetchNotifications]);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const markRead = async (n: NotificationItem) => {
    if (!n.isRead) {
      await apiFetch(`/api/notifications/${n.id}/read`, { method: 'PATCH', staffToken }).catch(() => {});
      setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      setUnreadCount((c) => Math.max(0, c - 1));
    }
    if (n.actionTab) {
      onNavigateTab(n.actionTab);
      setOpen(false);
    }
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'PATCH', staffToken }).catch(() => {});
    setNotifications((prev) => prev.map((x) => ({ ...x, isRead: true })));
    setUnreadCount(0);
  };

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    setNotificationSoundEnabled(next);
    if (next) playNotificationChime('ORDER');
  };

  const requestDesktopPerm = async () => {
    if (typeof Notification === 'undefined') return;
    const res = await Notification.requestPermission();
    setPermState(res);
  };

  return (
    <div className="relative" ref={panelRef}>
      {liveToast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-4 right-4 z-50 max-w-sm rounded-lg border p-3.5 shadow-lg text-xs ${
            liveToast.severity === 'URGENT'
              ? 'bg-amber-950 text-amber-50 border-amber-700'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          <div className="font-bold flex items-center gap-1.5">
            {liveToast.severity === 'URGENT' && <AlertCircle aria-hidden="true" className="w-3.5 h-3.5 text-amber-400" />}
            {liveToast.title}
          </div>
          <div className="opacity-90 mt-0.5">{liveToast.message}</div>
        </div>
      )}

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={toggleSound}
          aria-label={soundOn ? 'Mute notification sounds' : 'Unmute notification sounds'}
          title={soundOn ? 'Notification sounds on' : 'Notification sounds muted'}
          className="p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          {soundOn ? <Volume2 aria-hidden="true" className="w-4 h-4" /> : <VolumeX aria-hidden="true" className="w-4 h-4 text-slate-400" />}
        </button>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={`Notifications (${unreadCount} unread)`}
          aria-expanded={open}
          className="relative p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
        >
          <Bell aria-hidden="true" className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          )}
        </button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 sm:w-96 bg-white text-slate-900 rounded-lg shadow-xl border border-slate-200 z-50 overflow-hidden"
        >
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="font-bold text-xs text-slate-900">
              Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
            </div>
            <div className="flex items-center gap-2">
              {permState === 'default' && (
                <button
                  type="button"
                  onClick={requestDesktopPerm}
                  className="text-[11px] font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  Enable alerts
                </button>
              )}
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllRead}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <CheckCheck aria-hidden="true" className="w-3.5 h-3.5" />
                  Mark all read
                </button>
              )}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
            {loading && notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">Loading notifications…</div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No notifications yet. Live updates will appear here.
              </div>
            ) : (
              notifications.map((n) => (
                <button
                  type="button"
                  key={n.id}
                  onClick={() => markRead(n)}
                  className={`w-full text-left px-4 py-3 hover:bg-slate-50 transition flex items-start gap-2.5 cursor-pointer ${
                    !n.isRead ? 'bg-teal-50/50' : 'bg-white'
                  }`}
                >
                  <span
                    className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                      n.isRead
                        ? 'bg-slate-300'
                        : n.severity === 'URGENT' || n.severity === 'ERROR'
                        ? 'bg-rose-600'
                        : 'bg-teal-600'
                    }`}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-xs text-slate-900 truncate">{n.title}</span>
                      <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                        {relativeTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{n.message}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-[10px] font-semibold uppercase text-slate-500">{n.category}</span>
                      {n.tableCode && (
                        <span className="text-[10px] font-semibold text-teal-800">Table {n.tableCode}</span>
                      )}
                    </div>
                  </div>
                  {!n.isRead && <Check aria-hidden="true" className="w-3.5 h-3.5 text-teal-700 shrink-0 mt-1" />}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

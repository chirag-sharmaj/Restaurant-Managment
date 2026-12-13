import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  ShoppingBag,
  Bell,
  Plus,
  Minus,
  CheckCircle2,
  AlertTriangle,
  Star,
  CreditCard,
  Smartphone,
  ShieldCheck,
  X,
  Gamepad2,
} from 'lucide-react';
import { apiFetch, ApiError } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { applyDocumentBranding, resolveTheme } from '../../lib/branding';
import { OfflineBanner } from '../../components/OfflineBanner';
import { DietaryBadge } from '../../components/DietaryBadge';
import type { ReceiptData } from '../../components/ReceiptModal';
import { useCartStore } from '../../shared/cart/useCartStore';

function isWaitingGameEligible(orders: any[] = [], sessionStatus?: string): boolean {
  if (sessionStatus === 'CLOSED') return false;
  return orders.some((o) => ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status));
}

const WaitingGames = lazy(() =>
  import('../../components/WaitingGames').then((m) => ({ default: m.WaitingGames })),
);
const ReceiptModal = lazy(() =>
  import('../../components/ReceiptModal').then((m) => ({ default: m.ReceiptModal })),
);

interface Modifier {
  id: string;
  name: string;
  priceDelta: number;
}

interface MenuItem {
  id: string;
  name: string;
  description?: string;
  price: number;
  imageUrl?: string;
  dietary: string;
  isAvailable: boolean;
  lowStock: boolean;
  prepTimeMin: number;
  modifiers: Modifier[];
}

interface MenuCategory {
  id: string;
  name: string;
  items: MenuItem[];
}

interface CartEntry {
  key: string;
  menuItem: MenuItem;
  quantity: number;
  modifierIds: string[];
  modifierNames: string[];
  unitTotal: number;
  notes: string;
}

const ORDER_STEPS = ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY', 'SERVED'] as const;

export function CustomerQrPage({ footerDisclosure }: { footerDisclosure?: string } = {}) {
  const { token, slug } = useParams<{ token: string; slug?: string }>();

  const [qrInfo, setQrInfo] = useState<any>(null);
  const [qrError, setQrError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [sessionId, setSessionId] = useState<string | null>(() => localStorage.getItem(`df_sess_id_${token}`));
  const [sessionToken, setSessionToken] = useState<string | null>(() => localStorage.getItem(`df_sess_tok_${token}`));
  const [sessionData, setSessionData] = useState<any>(null);

  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [guestCount, setGuestCount] = useState(2);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [activeCatId, setActiveCatId] = useState<string>('ALL');
  const [dietFilter, setDietFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const cartScope = `${slug || qrInfo?.tenant?.slug || 'default'}:${sessionId || token || 'anon'}`;
  const {
    items: cart,
    totalCount: cartCount,
    subtotal: cartTotal,
    getItemQuantity: getItemCartQty,
    addItem,
    incrementItem,
    decrementItem,
    updateEntryQty: updateCartQty,
    clearCart,
  } = useCartStore(cartScope);
  const [cartOpen, setCartOpen] = useState(false);
  const [orderNotes, setOrderNotes] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [pendingIdempotencyKey, setPendingIdempotencyKey] = useState<string | null>(null);

  const [modItem, setModItem] = useState<MenuItem | null>(null);
  const [selectedMods, setSelectedMods] = useState<string[]>([]);
  const [itemNote, setItemNote] = useState('');

  const [tab, setTab] = useState<'MENU' | 'ORDERS' | 'BILL'>('MENU');
  const [gameOpen, setGameOpen] = useState(false);
  const [gameInviteSkipped, setGameInviteSkipped] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [billDetails, setBillDetails] = useState<any>(null);
  const [gatewayModal, setGatewayModal] = useState<{ providerRef: string; amount: number; method: string } | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedbackSent, setFeedbackSent] = useState(false);

  const theme = useMemo(() => resolveTheme(qrInfo?.tenant), [qrInfo]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (receipt) setReceipt(null);
      else if (cartOpen) setCartOpen(false);
      else if (modItem) setModItem(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [receipt, cartOpen, modItem]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  };

  const loadSessionAndBill = useCallback(async () => {
    if (!sessionId || !sessionToken) return;
    try {
      const [sRes, bRes] = await Promise.all([
        apiFetch<any>(`/api/sessions/${sessionId}`, { sessionToken }),
        apiFetch<any>(`/api/bills/session/${sessionId}`, { sessionToken }),
      ]);
      setSessionData(sRes.session);
      setBillDetails(bRes);
      if (sRes.session.feedback) setFeedbackSent(true);
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
        localStorage.removeItem(`df_sess_id_${token}`);
        localStorage.removeItem(`df_sess_tok_${token}`);
        setSessionId(null);
        setSessionToken(null);
      }
    }
  }, [sessionId, sessionToken, token]);

  useEffect(() => {
    async function init() {
      if (!token) return;
      setLoading(true);
      setQrError(null);
      try {
        const qs = slug ? `?slug=${encodeURIComponent(slug)}` : '';
        const info = await apiFetch<any>(`/api/sessions/qr/${token}${qs}`);
        setQrInfo(info);
        applyDocumentBranding(info.tenant, `Table ${info.table.code}`);
        const menuRes = await apiFetch<any>(`/api/menu/${info.outlet.id}`);
        setCategories(menuRes.categories);
      } catch (err: any) {
        document.title = 'Table QR Unavailable';
        setQrError(err.message || 'Invalid or disabled table QR code');
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [token, slug]);

  useEffect(() => {
    if (sessionId && sessionToken) {
      loadSessionAndBill();
      const sock = getSocket();
      sock.emit('join:session', sessionId);
      const refresh = () => loadSessionAndBill();
      const onOrderReady = (ord: any) => {
        loadSessionAndBill();
        if (ord?.status === 'READY') {
          showToast(`${ord.orderNumber || 'Your order'} is ready`);
        }
      };
      const onCustomerNotification = (notif: any) => {
        loadSessionAndBill();
        if (notif?.title) {
          showToast(`${notif.title}: ${notif.message}`);
        }
      };
      sock.on('order.created', refresh);
      sock.on('order.status_changed', onOrderReady);
      sock.on('notification.new', onCustomerNotification);
      sock.on('bill.updated', refresh);
      sock.on('payment.verified', refresh);
      sock.on('payment.failed', refresh);
      sock.on('session.closed', refresh);
      sock.on('service_request.updated', refresh);
      return () => {
        sock.off('order.created', refresh);
        sock.off('order.status_changed', onOrderReady);
        sock.off('notification.new', onCustomerNotification);
        sock.off('bill.updated', refresh);
        sock.off('payment.verified', refresh);
        sock.off('payment.failed', refresh);
        sock.off('session.closed', refresh);
        sock.off('service_request.updated', refresh);
      };
    }
  }, [sessionId, sessionToken, loadSessionAndBill]);

  const handleJoinSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError(null);
    setJoining(true);
    try {
      const res = await apiFetch<any>('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          qrToken: token,
          customerPhone,
          customerName: customerName || undefined,
          guestCount,
        }),
      });
      localStorage.setItem(`df_sess_id_${token}`, res.session.id);
      localStorage.setItem(`df_sess_tok_${token}`, res.session.sessionToken);
      setSessionId(res.session.id);
      setSessionToken(res.session.sessionToken);
    } catch (err: any) {
      setJoinError(err.message || 'Could not start dining session');
    } finally {
      setJoining(false);
    }
  };

  const addToCart = (item: MenuItem, modIds: string[] = [], note = '') => {
    addItem(item, modIds, note);
    showToast(`Added ${item.name}`);
  };

  const handleSubmitOrder = async () => {
    if (!sessionId || !sessionToken || cart.length === 0 || submittingOrder) return;
    setSubmittingOrder(true);
    const idemKey = pendingIdempotencyKey || `ord-${sessionId}-${Date.now()}`;
    setPendingIdempotencyKey(idemKey);

    try {
      await apiFetch('/api/orders', {
        method: 'POST',
        sessionToken,
        idempotencyKey: idemKey,
        body: JSON.stringify({
          sessionId,
          idempotencyKey: idemKey,
          notes: orderNotes || undefined,
          items: cart.map((c) => ({
            menuItemId: c.menuItemId,
            quantity: c.quantity,
            modifierIds: c.modifierIds,
            notes: c.notes || undefined,
          })),
        }),
      });
      clearCart();
      setOrderNotes('');
      setPendingIdempotencyKey(null);
      setCartOpen(false);
      setGameInviteSkipped(false);
      setGameOpen(false);
      setTab('ORDERS');
      await loadSessionAndBill();
      showToast('Order sent to kitchen');
    } catch (err: any) {
      showToast(err.message || 'Failed to place order');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleServiceRequest = async (type: string) => {
    if (!sessionId || !sessionToken) return;
    try {
      await apiFetch(`/api/sessions/${sessionId}/service-requests`, {
        method: 'POST',
        sessionToken,
        body: JSON.stringify({ type }),
      });
      await loadSessionAndBill();
      showToast(
        type === 'REQUEST_BILL'
          ? 'Bill request sent to your waiter and cashier.'
          : 'Waiter notified. Someone will assist you shortly.',
      );
    } catch (err: any) {
      showToast(err.message || 'Could not send request');
    }
  };

  const handleFinaliseAndPay = async (method: 'UPI' | 'CARD') => {
    if (!sessionId || !sessionToken || !billDetails) return;
    try {
      const fin = await apiFetch<any>(`/api/bills/session/${sessionId}/finalise`, {
        method: 'POST',
        sessionToken,
      });
      const pay = await apiFetch<any>(`/api/bills/${fin.bill.id}/payments`, {
        method: 'POST',
        sessionToken,
        idempotencyKey: `pay-${fin.bill.id}-${Date.now()}`,
        body: JSON.stringify({ method }),
      });
      setGatewayModal({
        providerRef: pay.payment.providerRef,
        amount: pay.bill.totalAmount,
        method,
      });
    } catch (err: any) {
      showToast(err.message || 'Unable to start payment');
    }
  };

  const handleSimulateGateway = async (status: 'PAID' | 'FAILED') => {
    if (!gatewayModal) return;
    try {
      await apiFetch('/api/webhooks/payment/sandbox-simulate', {
        method: 'POST',
        body: JSON.stringify({
          providerRef: gatewayModal.providerRef,
          status,
          failureReason: status === 'FAILED' ? 'Transaction declined by user' : undefined,
        }),
      });
      setGatewayModal(null);
      await loadSessionAndBill();
      showToast(status === 'PAID' ? 'Payment verified' : 'Payment failed — you can retry safely');
    } catch (err: any) {
      showToast(err.message || 'Gateway error');
    }
  };

  const handleViewReceipt = async () => {
    if (!billDetails?.bill?.id || !sessionToken) return;
    try {
      const res = await apiFetch<{ receipt: ReceiptData }>(`/api/bills/${billDetails.bill.id}/receipt`, {
        sessionToken,
      });
      setReceipt(res.receipt);
    } catch (err: any) {
      showToast(err.message || 'Receipt not available yet');
    }
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionId || !sessionToken) return;
    try {
      await apiFetch('/api/feedback', {
        method: 'POST',
        sessionToken,
        body: JSON.stringify({ sessionId, rating, comment }),
      });
      setFeedbackSent(true);
      showToast('Thank you for your feedback');
    } catch (err: any) {
      showToast(err.message || 'Failed to submit feedback');
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF7F2] p-4 sm:p-6">
        <div className="max-w-4xl mx-auto space-y-5 animate-pulse">
          <div className="h-20 bg-[#EFE8DC] rounded-lg" />
          <div className="h-10 bg-[#EFE8DC] rounded-md" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-28 bg-[#EFE8DC] rounded-md" />
            <div className="h-28 bg-[#EFE8DC] rounded-md" />
          </div>
        </div>
      </div>
    );
  }

  if (qrError || !qrInfo) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF7F2] p-6">
        <div className="bg-white rounded-lg border border-[#E4DDD1] p-8 max-w-md text-center space-y-3">
          <AlertTriangle className="w-9 h-9 text-amber-800 mx-auto" />
          <h1 className="font-editorial text-xl font-semibold text-stone-900">Table QR unavailable</h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            {qrError || 'Please scan a valid table QR code or ask your server for assistance.'}
          </p>
        </div>
      </div>
    );
  }

  // Step 1: Table Check-In
  if (!sessionId || !sessionToken) {
    return (
      <div className="min-h-screen flex flex-col justify-center p-4" style={{ backgroundColor: theme.surface }}>
        <OfflineBanner />
        <div className="df-enter max-w-md w-full mx-auto bg-white rounded-lg border border-[#E4DDD1] overflow-hidden">
          <div className="p-6 border-b border-[#E4DDD1]">
            <div className="flex items-center gap-3.5">
              {theme.logoUrl && (
                <img
                  src={theme.logoUrl}
                  alt={theme.name}
                  className="w-11 h-11 rounded-md object-cover border border-[#E4DDD1]"
                />
              )}
              <div>
                <h1 className="font-editorial text-2xl font-semibold tracking-tight" style={{ color: theme.primary }}>
                  {theme.name}
                </h1>
                <p className="text-xs text-stone-600">{qrInfo.outlet.name}</p>
              </div>
            </div>
            <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded bg-[#FAF7F2] border border-[#E4DDD1] text-xs font-semibold text-stone-800">
              Table {qrInfo.table.code} — {qrInfo.table.name}
            </div>
          </div>

          <form onSubmit={handleJoinSession} className="p-6 space-y-4">
            <div>
              <label htmlFor="guest-phone" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Mobile number
              </label>
              <input
                id="guest-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                required
                placeholder="+91 98765 43210"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-md border border-[#D8CFC0] text-sm bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="guest-name" className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Name (optional)
                </label>
                <input
                  id="guest-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  placeholder="Your name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-md border border-[#D8CFC0] text-sm bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800"
                />
              </div>
              <div>
                <label htmlFor="guest-count" className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Guests
                </label>
                <input
                  id="guest-count"
                  name="guestCount"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={20}
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-md border border-[#D8CFC0] text-sm bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800"
                />
              </div>
            </div>

            {joinError && (
              <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-2.5 rounded-md">
                {joinError}
              </div>
            )}

            <button
              type="submit"
              disabled={joining}
              className="df-btn w-full min-h-[44px] py-2.5 rounded-md text-white font-semibold text-sm cursor-pointer disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-stone-800"
              style={{ backgroundColor: theme.primary }}
            >
              {joining ? 'Opening table…' : `Confirm Table ${qrInfo.table.code} & Open Menu`}
            </button>

            <p className="text-[11px] text-stone-500 flex items-start gap-1.5 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-stone-600 shrink-0 mt-0.5" />
              Used only for order updates and your receipt; never shared with other diners.
            </p>
          </form>
        </div>
      </div>
    );
  }

  const isClosed = sessionData?.status === 'CLOSED';
  const ordersList = sessionData?.orders || [];
  const gamesEligible = isWaitingGameEligible(ordersList, sessionData?.status);

  const filteredCategories = categories
    .filter((c) => activeCatId === 'ALL' || c.id === activeCatId)
    .map((c) => ({
      ...c,
      items: c.items.filter((i) => {
        const matchDiet = dietFilter === 'ALL' || i.dietary === dietFilter;
        const matchSearch = !search || i.name.toLowerCase().includes(search.toLowerCase());
        return matchDiet && matchSearch;
      }),
    }))
    .filter((c) => c.items.length > 0);

  return (
    <div className="min-h-screen text-stone-900 pb-24" style={{ backgroundColor: theme.surface }}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-md focus:bg-stone-900 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to content
      </a>
      <OfflineBanner onReconnect={loadSessionAndBill} />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-14 left-1/2 -translate-x-1/2 z-50 bg-stone-900 text-white text-xs font-medium px-4 py-2 rounded-md shadow-md"
        >
          {toast}
        </div>
      )}

      {/* Hospitality Masthead */}
      <header className="bg-white border-b border-[#E4DDD1] sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {theme.logoUrl && (
              <img
                src={theme.logoUrl}
                alt={theme.name}
                className="w-9 h-9 rounded-md object-cover border border-[#E4DDD1] shrink-0"
              />
            )}
            <div className="min-w-0">
              <h1 className="font-editorial font-semibold text-lg sm:text-xl leading-tight truncate" style={{ color: theme.primary }}>
                {theme.name}
              </h1>
              <p className="text-xs text-stone-600 truncate">
                {qrInfo.outlet.name} — <span className="font-semibold text-stone-800">Table {qrInfo.table.code}</span>
              </p>
            </div>
          </div>

          {!isClosed && (() => {
            const activeCall = (sessionData?.serviceRequests || []).find(
              (r: any) => r.type === 'CALL_WAITER' && (r.status === 'OPEN' || r.status === 'ACKNOWLEDGED'),
            );
            return (
              <button
                type="button"
                disabled={Boolean(activeCall)}
                onClick={() => handleServiceRequest('CALL_WAITER')}
                title={activeCall ? 'Waiter has been notified' : 'Call Waiter to your table'}
                aria-label={activeCall ? 'Waiter notified' : 'Call Waiter to your table'}
                className="df-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-[#D8CFC0] bg-white hover:bg-[#FAF7F2] text-xs font-semibold text-stone-800 shrink-0 cursor-pointer disabled:opacity-75 disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800"
              >
                <Bell aria-hidden="true" className="w-3.5 h-3.5" style={{ color: theme.accent }} />
                <span>
                  {activeCall?.status === 'ACKNOWLEDGED'
                    ? 'Waiter on the way'
                    : activeCall
                    ? 'Waiter notified'
                    : 'Call Waiter'}
                </span>
              </button>
            );
          })()}
        </div>

        <nav aria-label="Dining navigation" className="max-w-4xl mx-auto px-4 sm:px-6 flex gap-6 border-t border-[#F0EAE0]">
          {[
            { id: 'MENU', label: 'Menu' },
            { id: 'ORDERS', label: `Orders (${ordersList.length})` },
            { id: 'BILL', label: 'Bill & Pay' },
          ].map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id as any);
                  if (t.id !== 'ORDERS') setGameOpen(false);
                }}
                className={`min-h-[44px] py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800 ${
                  active ? 'text-stone-900' : 'border-transparent text-stone-500 hover:text-stone-800'
                }`}
                style={active ? { borderColor: theme.primary, color: theme.primary } : undefined}
              >
                {t.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main id="main-content" className="max-w-4xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {isClosed && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 text-emerald-950 text-sm flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-semibold">Dining session completed</div>
              <div className="text-xs text-emerald-800">Ordering is closed. View your receipt or leave feedback below.</div>
            </div>
            <button
              type="button"
              onClick={handleViewReceipt}
              className="px-3.5 py-2 rounded-md text-white text-xs font-semibold shrink-0 cursor-pointer"
              style={{ backgroundColor: theme.primary }}
            >
              View receipt
            </button>
          </div>
        )}

        {/* MENU TAB (Editorial Printed Menu Layout) */}
        {tab === 'MENU' && (
          <>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="sr-only" htmlFor="menu-search">Search dishes</label>
              <input
                id="menu-search"
                type="search"
                autoComplete="off"
                placeholder="Search dishes…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 bg-white px-3.5 py-2.5 rounded-md border border-[#D8CFC0] text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800"
              />
              <label className="sr-only" htmlFor="diet-filter">Dietary preference</label>
              <select
                id="diet-filter"
                value={dietFilter}
                onChange={(e) => setDietFilter(e.target.value)}
                className="bg-white px-3 py-2.5 rounded-md border border-[#D8CFC0] text-xs font-semibold text-stone-700 focus:outline-none focus:ring-2 focus:ring-stone-800"
              >
                <option value="ALL">All dietary</option>
                <option value="VEG">Vegetarian</option>
                <option value="NON_VEG">Non-Vegetarian</option>
                <option value="VEGAN">Vegan</option>
              </select>
            </div>

            <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar" role="tablist" aria-label="Menu courses">
              <button
                type="button"
                onClick={() => setActiveCatId('ALL')}
                className={`min-h-[40px] px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800 ${
                  activeCatId === 'ALL'
                    ? 'text-white border-transparent'
                    : 'bg-white border-[#D8CFC0] text-stone-700 hover:bg-[#F3EDE2]'
                }`}
                style={activeCatId === 'ALL' ? { backgroundColor: theme.primary } : undefined}
              >
                All courses
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCatId(c.id)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-md text-xs font-semibold whitespace-nowrap border cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stone-800 ${
                    activeCatId === c.id
                      ? 'text-white border-transparent'
                      : 'bg-white border-[#D8CFC0] text-stone-700 hover:bg-[#F3EDE2]'
                  }`}
                  style={activeCatId === c.id ? { backgroundColor: theme.primary } : undefined}
                >
                  {c.name}
                </button>
              ))}
            </div>

            {filteredCategories.length === 0 ? (
              <div className="bg-white border border-[#E4DDD1] rounded-lg p-8 text-center text-sm text-stone-600">
                No dishes match your current filter.
              </div>
            ) : (
              <div className="space-y-9">
                {filteredCategories.map((cat) => (
                  <section key={cat.id} className="space-y-3">
                    <div className="flex items-baseline justify-between border-b-2 pb-2" style={{ borderColor: theme.primary }}>
                      <h2 className="font-editorial text-xl sm:text-2xl font-semibold text-stone-900">{cat.name}</h2>
                      <span className="text-xs text-stone-500">
                        {cat.items.length} {cat.items.length === 1 ? 'dish' : 'dishes'}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 divide-y divide-[#E4DDD1] md:divide-y-0">
                      {cat.items.map((item) => {
                        const qtyInCart = getItemCartQty(item.id);
                        return (
                          <article
                            key={item.id}
                            className={`py-4 md:border-b md:border-[#E4DDD1] flex gap-4 items-start ${
                              !item.isAvailable ? 'opacity-55' : ''
                            }`}
                          >
                            {item.imageUrl && (
                              <div className="df-photo-frame w-22 h-22 sm:w-24 sm:h-24 rounded-md shrink-0 bg-stone-100 border border-[#E4DDD1]">
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  width={96}
                                  height={96}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                            )}
                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                              <div>
                                <div className="flex items-baseline justify-between gap-2">
                                  <h3 className="font-editorial font-semibold text-stone-900 text-base leading-snug">
                                    {item.name}
                                  </h3>
                                  <span className="font-semibold text-stone-900 text-sm tabular-nums shrink-0">
                                    ₹{item.price}
                                  </span>
                                </div>
                                {item.description && (
                                  <p className="text-xs text-stone-600 line-clamp-2 mt-1 leading-relaxed">
                                    {item.description}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center justify-between gap-2 mt-3">
                                <div className="flex items-center gap-3">
                                  <DietaryBadge dietary={item.dietary} />
                                  <span className="text-[11px] text-stone-500">~{item.prepTimeMin} min</span>
                                </div>

                                {!item.isAvailable ? (
                                  <span className="text-xs font-semibold text-rose-700">Sold out</span>
                                ) : isClosed ? null : qtyInCart > 0 ? (
                                  <div className="flex items-center gap-2">
                                    {item.modifiers.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setModItem(item);
                                          setSelectedMods([]);
                                          setItemNote('');
                                        }}
                                        className="text-[11px] font-semibold underline underline-offset-2 text-stone-600 hover:text-stone-900 cursor-pointer"
                                      >
                                        + Option
                                      </button>
                                    )}
                                    <div className="inline-flex items-center gap-1.5 border border-[#D8CFC0] bg-white rounded-md px-1 py-0.5">
                                      <button
                                        type="button"
                                        aria-label={`Remove one ${item.name}`}
                                        onClick={() => decrementItem(item.id)}
                                        className="w-8 h-8 flex items-center justify-center rounded hover:bg-stone-100 cursor-pointer"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="text-xs font-bold tabular-nums w-5 text-center">
                                        {qtyInCart}
                                      </span>
                                      <button
                                        type="button"
                                        aria-label={`Add one more ${item.name}`}
                                        onClick={() => {
                                          incrementItem(item);
                                          showToast(`Added ${item.name}`);
                                        }}
                                        className="w-8 h-8 flex items-center justify-center rounded hover:bg-stone-100 cursor-pointer"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (item.modifiers.length > 0) {
                                        setModItem(item);
                                        setSelectedMods([]);
                                        setItemNote('');
                                      } else {
                                        addToCart(item);
                                      }
                                    }}
                                    className="df-btn px-4 py-2 rounded-md text-white text-xs font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-stone-800"
                                    style={{ backgroundColor: theme.primary }}
                                  >
                                    ADD
                                  </button>
                                )}
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
          </>
        )}

        {/* ORDERS & PLAY WHILE YOU WAIT TAB */}
        {tab === 'ORDERS' && (
          <div className="space-y-4">
            {gameOpen ? (
              <Suspense fallback={<div className="bg-white border border-[#E4DDD1] rounded-lg p-6 text-xs text-stone-500">Loading game…</div>}>
                <WaitingGames
                  orders={ordersList}
                  sessionStatus={sessionData?.status}
                  primaryColor={theme.primary}
                  accentColor={theme.accent}
                  onExit={() => setGameOpen(false)}
                  onGoToBill={() => {
                    setGameOpen(false);
                    setTab('BILL');
                  }}
                />
              </Suspense>
            ) : (
              <>
                {gamesEligible && !gameInviteSkipped && (
                  <div className="bg-white border border-[#E4DDD1] rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className="w-9 h-9 rounded-md flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: theme.accent }}
                      >
                        <Gamepad2 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-editorial font-semibold text-stone-900 text-base">Play while you wait</h3>
                        <p className="text-xs text-stone-600">
                          Enjoy a quick game of Tic-Tac-Toe while our kitchen prepares your dishes.
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setGameInviteSkipped(true)}
                        className="px-3.5 py-2 rounded-md border border-[#D8CFC0] text-xs font-semibold text-stone-700 hover:bg-[#FAF7F2] cursor-pointer"
                      >
                        Skip
                      </button>
                      <button
                        type="button"
                        onClick={() => setGameOpen(true)}
                        className="px-4 py-2 rounded-md text-white text-xs font-semibold cursor-pointer"
                        style={{ backgroundColor: theme.primary }}
                      >
                        Play
                      </button>
                    </div>
                  </div>
                )}

                {gamesEligible && gameInviteSkipped && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setGameOpen(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold underline underline-offset-2 cursor-pointer"
                      style={{ color: theme.primary }}
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      Reopen waiting games
                    </button>
                  </div>
                )}

                {ordersList.length === 0 ? (
                  <div className="bg-white rounded-lg p-8 text-center text-stone-600 text-sm border border-[#E4DDD1] space-y-3">
                    <p>No orders placed yet. Browse the menu to place your first order.</p>
                    <button
                      type="button"
                      onClick={() => setTab('MENU')}
                      className="px-4 py-2 rounded-md text-white text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: theme.primary }}
                    >
                      Browse menu
                    </button>
                  </div>
                ) : (
                  ordersList.map((ord: any) => {
                    const stepIndex = ORDER_STEPS.indexOf(ord.status);
                    const isTerminalError = ord.status === 'REJECTED' || ord.status === 'CANCELLED';

                    return (
                      <div key={ord.id} className="bg-white rounded-lg p-5 border border-[#E4DDD1] space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-sm text-stone-900">{ord.orderNumber}</span>
                            <span className="text-xs text-stone-500 ml-2">
                              {new Date(ord.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded text-xs font-semibold ${
                              ord.status === 'READY'
                                ? 'bg-emerald-100 text-emerald-900'
                                : ord.status === 'PREPARING'
                                ? 'bg-amber-100 text-amber-900'
                                : isTerminalError
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-[#FAF7F2] border border-[#E4DDD1] text-stone-800'
                            }`}
                          >
                            {ord.status.charAt(0) + ord.status.slice(1).toLowerCase()}
                          </span>
                        </div>

                        {!isTerminalError && stepIndex >= 0 && (
                          <div className="grid grid-cols-5 gap-1.5" aria-label="Order progress">
                            {ORDER_STEPS.map((st, idx) => {
                              const reached = idx <= stepIndex;
                              return (
                                <div key={st} className="space-y-1">
                                  <div
                                    className="h-1.5 rounded-xs"
                                    style={{ backgroundColor: reached ? theme.primary : '#E4DDD1' }}
                                  />
                                  <div
                                    className={`text-[11px] font-medium truncate ${
                                      reached ? 'text-stone-900' : 'text-stone-400'
                                    }`}
                                  >
                                    {st.charAt(0) + st.slice(1).toLowerCase()}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {ord.rejectReason && (
                          <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 px-3 py-2 rounded-md">
                            Reason: {ord.rejectReason}
                          </div>
                        )}

                        <div className="divide-y divide-[#F0EAE0]">
                          {ord.items.map((it: any) => (
                            <div key={it.id} className="py-2 flex items-center justify-between text-xs">
                              <div>
                                <span className="font-semibold text-stone-900">
                                  {it.quantity}x {it.itemName}
                                </span>
                                <span className="ml-2 text-[11px] text-stone-500">
                                  ({it.status.charAt(0) + it.status.slice(1).toLowerCase()})
                                </span>
                              </div>
                              <span className="text-stone-800 tabular-nums font-medium">
                                ₹{(it.unitPrice * it.quantity).toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </>
            )}
          </div>
        )}

        {/* BILL & PAY TAB */}
        {tab === 'BILL' && billDetails && (
          <div className="space-y-4">
            <div className="bg-white rounded-lg p-5 sm:p-6 border border-[#E4DDD1] space-y-4">
              <div className="flex items-center justify-between border-b border-[#E4DDD1] pb-3">
                <div>
                  <h2 className="font-editorial text-xl font-semibold text-stone-900">Table Check</h2>
                  <p className="text-xs text-stone-500">{billDetails.bill.billNumber}</p>
                </div>
                <span className="px-2.5 py-1 rounded text-xs font-semibold bg-[#FAF7F2] border border-[#E4DDD1] text-stone-800">
                  {billDetails.bill.status.charAt(0) + billDetails.bill.status.slice(1).toLowerCase()}
                </span>
              </div>

              {billDetails.lines.length === 0 ? (
                <p className="text-xs text-stone-500 py-4 text-center">No billable items yet.</p>
              ) : (
                <div className="divide-y divide-[#F0EAE0]">
                  {billDetails.lines.map((l: any) => (
                    <div key={l.orderItemId} className="py-2 flex justify-between text-xs">
                      <span className="font-medium text-stone-900">
                        {l.quantity}x {l.itemName}
                      </span>
                      <span className="tabular-nums font-medium">₹{l.lineTotal.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-[#E4DDD1] pt-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">₹{billDetails.bill.subtotal.toFixed(2)}</span>
                </div>
                {billDetails.bill.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Discount</span>
                    <span className="tabular-nums">-₹{billDetails.bill.discountAmount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-stone-600">
                  <span>GST ({billDetails.outlet.taxRatePct}%)</span>
                  <span className="tabular-nums">₹{billDetails.bill.taxAmount.toFixed(2)}</span>
                </div>
                {billDetails.bill.serviceCharge > 0 && (
                  <div className="flex justify-between text-stone-600">
                    <span>Service charge ({billDetails.outlet.serviceChargePct}%)</span>
                    <span className="tabular-nums">₹{billDetails.bill.serviceCharge.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-stone-900 pt-2 border-t border-[#E4DDD1]">
                  <span>Total payable</span>
                  <span className="tabular-nums">₹{billDetails.bill.totalAmount.toFixed(2)}</span>
                </div>
              </div>

              {billDetails.bill.status !== 'PAID' &&
                billDetails.bill.status !== 'CLOSED' &&
                billDetails.bill.totalAmount > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={() => handleFinaliseAndPay('UPI')}
                      className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-md text-white text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: theme.primary }}
                    >
                      <Smartphone className="w-4 h-4" />
                      Pay via UPI
                    </button>
                    <button
                      type="button"
                      onClick={() => handleFinaliseAndPay('CARD')}
                      className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-md bg-stone-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CreditCard className="w-4 h-4" />
                      Pay via Card
                    </button>
                    <button
                      type="button"
                      onClick={() => handleServiceRequest('REQUEST_BILL')}
                      className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 rounded-md border border-[#D8CFC0] bg-white text-stone-800 text-xs font-semibold hover:bg-[#FAF7F2] cursor-pointer"
                    >
                      Pay cash at counter
                    </button>
                  </div>
                )}

              {(billDetails.bill.status === 'PAID' || billDetails.bill.status === 'CLOSED') && (
                <button
                  type="button"
                  onClick={handleViewReceipt}
                  className="w-full min-h-[44px] py-2.5 rounded-md text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: theme.primary }}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  View &amp; download receipt
                </button>
              )}
            </div>

            {(billDetails.bill.status === 'PAID' || isClosed) && (
              <div className="bg-white rounded-lg p-5 border border-[#E4DDD1]">
                <h3 className="font-editorial font-semibold text-stone-900 text-base mb-2">
                  How was your experience at {theme.name}?
                </h3>
                {feedbackSent ? (
                  <p className="text-xs text-emerald-800 font-medium">Thank you. Your feedback has been recorded.</p>
                ) : (
                  <form onSubmit={handleFeedback} className="space-y-3">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <button
                          type="button"
                          key={s}
                          aria-label={`Rate ${s} out of 5 stars`}
                          onClick={() => setRating(s)}
                          className="p-1 cursor-pointer"
                        >
                          <Star
                            className={`w-6 h-6 ${s <= rating ? 'fill-amber-400 text-amber-400' : 'text-stone-300'}`}
                          />
                        </button>
                      ))}
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Share a note for our kitchen and service team (optional)"
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      className="w-full p-2.5 rounded-md border border-[#D8CFC0] text-xs focus:outline-none focus:ring-2 focus:ring-stone-800"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-md text-white text-xs font-semibold cursor-pointer"
                      style={{ backgroundColor: theme.primary }}
                    >
                      Save feedback
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}
        {footerDisclosure && (
          <p className="text-[11px] text-stone-500 text-center pt-2">{footerDisclosure}</p>
        )}
      </main>

      {/* Sticky Order Summary Bar */}
      {cartCount > 0 && !isClosed && (
        <div className="fixed bottom-4 left-4 right-4 max-w-4xl mx-auto z-40 df-sheet-enter pb-[env(safe-area-inset-bottom)]">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="df-btn w-full min-h-[48px] text-white rounded-md px-5 py-3 shadow-lg flex items-center justify-between cursor-pointer"
            style={{ backgroundColor: theme.primary }}
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="w-4 h-4" />
              <span className="text-sm font-semibold">
                {cartCount} {cartCount === 1 ? 'item' : 'items'} selected
              </span>
            </div>
            <div className="text-sm font-semibold tabular-nums">Review order — ₹{cartTotal.toFixed(2)}</div>
          </button>
        </div>
      )}

      {/* Modifier Sheet */}
      {modItem && (
        <div role="dialog" aria-modal="true" aria-label={modItem.name} className="fixed inset-0 z-50 bg-stone-950/50 flex items-end sm:items-center justify-center p-4">
          <div className="df-sheet-enter bg-white rounded-lg max-w-md w-full p-5 space-y-4 border border-[#E4DDD1]">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-editorial font-semibold text-lg text-stone-900">{modItem.name}</h3>
                <p className="text-xs text-stone-600 tabular-nums">₹{modItem.price}</p>
              </div>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setModItem(null)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-semibold text-stone-700">Preferences &amp; add-ons</div>
              {modItem.modifiers.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center justify-between p-2.5 rounded-md border border-[#E4DDD1] text-xs cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={selectedMods.includes(m.id)}
                      onChange={(e) =>
                        setSelectedMods((prev) =>
                          e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id),
                        )
                      }
                    />
                    <span>{m.name}</span>
                  </div>
                  <span className="text-stone-600 tabular-nums">
                    {m.priceDelta > 0 ? `+₹${m.priceDelta}` : 'Included'}
                  </span>
                </label>
              ))}
            </div>
            <input
              type="text"
              placeholder="Special note for kitchen (e.g. mild spice)"
              value={itemNote}
              onChange={(e) => setItemNote(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-[#D8CFC0] text-xs"
            />
            <button
              type="button"
              onClick={() => {
                addToCart(modItem, selectedMods, itemNote);
                setModItem(null);
              }}
              className="w-full min-h-[44px] py-2.5 rounded-md text-white text-xs font-semibold cursor-pointer"
              style={{ backgroundColor: theme.primary }}
            >
              Add to order
            </button>
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      {cartOpen && (
        <div role="dialog" aria-modal="true" aria-label="Your table order" className="fixed inset-0 z-50 bg-stone-950/50 flex items-end sm:items-center justify-center p-4">
          <div className="df-sheet-enter bg-white rounded-lg max-w-md w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto border border-[#E4DDD1]">
            <div className="flex justify-between items-center border-b border-[#E4DDD1] pb-3">
              <h3 className="font-editorial font-semibold text-lg text-stone-900">Your table order</h3>
              <button
                type="button"
                aria-label="Close cart"
                onClick={() => setCartOpen(false)}
                className="text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="divide-y divide-[#F0EAE0]">
              {cart.map((c) => (
                <div key={c.key} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-stone-900">{c.name}</div>
                    {c.modifierNames.length > 0 && (
                      <div className="text-[11px] text-stone-500">{c.modifierNames.join(', ')}</div>
                    )}
                    {c.notes && <div className="text-[11px] text-amber-800">Note: {c.notes}</div>}
                    <div className="text-xs text-stone-700 mt-0.5 tabular-nums">
                      ₹{(c.unitTotal * c.quantity).toFixed(2)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      aria-label={`Decrease quantity of ${c.name}`}
                      onClick={() => updateCartQty(c.key, -1)}
                      className="w-9 h-9 rounded-md border border-[#D8CFC0] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-bold w-4 text-center tabular-nums">{c.quantity}</span>
                    <button
                      type="button"
                      aria-label={`Increase quantity of ${c.name}`}
                      onClick={() => updateCartQty(c.key, 1)}
                      className="w-9 h-9 rounded-md border border-[#D8CFC0] flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <input
              type="text"
              placeholder="Kitchen notes for this order (optional)"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-md border border-[#D8CFC0] text-xs"
            />
            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={submittingOrder}
              className="w-full min-h-[44px] py-2.5 rounded-md text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: theme.primary }}
            >
              {submittingOrder ? 'Sending to kitchen…' : `Send to kitchen — ₹${cartTotal.toFixed(2)}`}
            </button>
          </div>
        </div>
      )}

      {/* Hosted Payment Gateway Sandbox Modal */}
      {gatewayModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-sm w-full p-6 space-y-4 text-center border border-[#E4DDD1]">
            <ShieldCheck className="w-9 h-9 mx-auto" style={{ color: theme.primary }} />
            <div>
              <div className="text-xs font-semibold text-stone-500">Payment verification (Sandbox)</div>
              <h3 className="text-xl font-bold text-stone-900 mt-1 tabular-nums">
                ₹{gatewayModal.amount.toFixed(2)}
              </h3>
              <p className="text-xs text-stone-500 mt-0.5">
                {gatewayModal.providerRef} ({gatewayModal.method})
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                type="button"
                onClick={() => handleSimulateGateway('FAILED')}
                className="py-2.5 rounded-md border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
              >
                Simulate failure
              </button>
              <button
                type="button"
                onClick={() => handleSimulateGateway('PAID')}
                className="py-2.5 rounded-md text-white text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: theme.primary }}
              >
                Verify &amp; pay
              </button>
            </div>
          </div>
        </div>
      )}

      {receipt && (
        <Suspense fallback={null}>
          <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
        </Suspense>
      )}
    </div>
  );
}

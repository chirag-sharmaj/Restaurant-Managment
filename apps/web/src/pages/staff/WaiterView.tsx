import { useState } from 'react';
import { Bell, CheckCircle2, PlusCircle, Utensils, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';

export function WaiterView({
  tables,
  orders,
  serviceRequests,
  menuCategories,
  staffToken,
  onRefresh,
}: {
  tables: any[];
  orders: any[];
  serviceRequests: any[];
  menuCategories: any[];
  staffToken: string;
  onRefresh: () => void;
}) {
  const [assistTable, setAssistTable] = useState<any | null>(null);
  const [assistPhone, setAssistPhone] = useState('+910000000000');
  const [assistCart, setAssistCart] = useState<Array<{ item: any; qty: number }>>([]);
  const [submitting, setSubmitting] = useState(false);

  const readyOrders = orders.filter((o) => o.status === 'READY');

  const markServed = async (orderId: string) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      staffToken,
      body: JSON.stringify({ status: 'SERVED' }),
    });
    onRefresh();
  };

  const resolveRequest = async (reqId: string, status: 'ACKNOWLEDGED' | 'RESOLVED') => {
    await apiFetch(`/api/sessions/service-requests/${reqId}`, {
      method: 'PATCH',
      staffToken,
      body: JSON.stringify({ status }),
    });
    onRefresh();
  };

  const handleAssistedOrder = async () => {
    if (!assistTable || assistCart.length === 0) return;
    setSubmitting(true);
    try {
      let sessionId = assistTable.sessions?.[0]?.id;
      if (!sessionId) {
        const sessRes = await apiFetch<any>('/api/sessions', {
          method: 'POST',
          staffToken,
          body: JSON.stringify({
            tableId: assistTable.id,
            customerPhone: assistPhone,
            openedByStaff: true,
          }),
        });
        sessionId = sessRes.session.id;
      }

      await apiFetch('/api/orders', {
        method: 'POST',
        staffToken,
        idempotencyKey: `assist-${sessionId}-${Date.now()}`,
        body: JSON.stringify({
          sessionId,
          items: assistCart.map((c) => ({ menuItemId: c.item.id, quantity: c.qty })),
        }),
      });

      setAssistTable(null);
      setAssistCart([]);
      onRefresh();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Ready to Serve & Service Requests */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Utensils className="w-4 h-4 text-emerald-600" />
            Ready for Pickup ({readyOrders.length})
          </h3>
          {readyOrders.length === 0 ? (
            <p className="text-xs text-slate-400">No ready orders right now.</p>
          ) : (
            <div className="space-y-2">
              {readyOrders.map((ord) => (
                <div key={ord.id} className="p-3 rounded-md bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {ord.session?.table?.code} • {ord.orderNumber}
                    </div>
                    <div className="text-xs text-slate-600">
                      {ord.items.map((i: any) => `${i.quantity}x ${i.itemName}`).join(', ')}
                    </div>
                  </div>
                  <button
                    onClick={() => markServed(ord.id)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                  >
                    Mark Served
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
          <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-600" />
            Customer Service Requests ({serviceRequests.length})
          </h3>
          {serviceRequests.length === 0 ? (
            <p className="text-xs text-slate-400">No open service requests.</p>
          ) : (
            <div className="space-y-2">
              {serviceRequests.map((sr) => (
                <div key={sr.id} className="p-3 rounded-md bg-amber-50 border border-amber-200 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      {sr.session?.table?.code} • {sr.type.replace('_', ' ')}
                    </div>
                    {sr.note && <div className="text-xs text-slate-600">{sr.note}</div>}
                  </div>
                  <button
                    onClick={() => resolveRequest(sr.id, 'RESOLVED')}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Resolve
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Tables Floor Grid */}
      <div>
        <h3 className="font-bold text-slate-900 text-sm mb-3">Tables & Assisted Ordering</h3>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {tables.map((t) => {
            const active = t.sessions?.length > 0;
            return (
              <div
                key={t.id}
                className={`rounded-lg p-3.5 border space-y-2 ${
                  active ? 'bg-teal-50/60 border-teal-300' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-slate-900">{t.code}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      active ? 'bg-teal-700 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {active ? 'OCCUPIED' : t.status}
                  </span>
                </div>
                <div className="text-xs text-slate-500">{t.name}</div>
                <button
                  onClick={() => {
                    setAssistTable(t);
                    setAssistCart([]);
                  }}
                  className="w-full py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <PlusCircle className="w-3 h-3" />
                  Assisted Order
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Assisted Order Modal */}
      {assistTable && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-lg w-full p-5 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900">Assisted Order — Table {assistTable.code}</h3>
              <button onClick={() => setAssistTable(null)} className="text-slate-400 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {!assistTable.sessions?.length && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Guest Phone (for receipt)</label>
                <input
                  type="tel"
                  value={assistPhone}
                  onChange={(e) => setAssistPhone(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs"
                />
              </div>
            )}
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {menuCategories.flatMap((c) => c.items).filter((i: any) => i.isAvailable).map((item: any) => {
                const inCart = assistCart.find((c) => c.item.id === item.id);
                return (
                  <div key={item.id} className="flex items-center justify-between p-2.5 rounded-md border border-slate-200 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <div className="text-slate-500">₹{item.price}</div>
                    </div>
                    <button
                      onClick={() =>
                        setAssistCart((prev) => {
                          const ex = prev.find((c) => c.item.id === item.id);
                          if (ex) return prev.map((c) => (c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c));
                          return [...prev, { item, qty: 1 }];
                        })
                      }
                      className="px-3 py-1 rounded-lg bg-slate-900 text-white font-semibold cursor-pointer"
                    >
                      + Add {inCart ? `(${inCart.qty})` : ''}
                    </button>
                  </div>
                );
              })}
            </div>
            <button
              disabled={assistCart.length === 0 || submitting}
              onClick={handleAssistedOrder}
              className="w-full py-2.5 rounded-md bg-teal-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : `Submit Assisted Order (${assistCart.reduce((s, c) => s + c.qty, 0)} items)`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

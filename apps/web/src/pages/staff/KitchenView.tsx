import { useState } from 'react';
import { Clock, Check, XCircle, ChefHat, Flame } from 'lucide-react';
import { apiFetch } from '../../lib/api';

export function KitchenView({
  orders,
  staffToken,
  onRefresh,
}: {
  orders: any[];
  staffToken: string;
  onRefresh: () => void;
}) {
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const kitchenOrders = orders.filter((o) => ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY'].includes(o.status));

  const updateOrderStatus = async (orderId: string, status: string, reason?: string) => {
    await apiFetch(`/api/orders/${orderId}/status`, {
      method: 'PATCH',
      staffToken,
      body: JSON.stringify({ status, reason }),
    });
    setRejectingId(null);
    setRejectReason('');
    onRefresh();
  };

  const updateItemStatus = async (orderId: string, itemId: string, status: string) => {
    await apiFetch(`/api/orders/${orderId}/items/${itemId}`, {
      method: 'PATCH',
      staffToken,
      body: JSON.stringify({ status }),
    });
    onRefresh();
  };

  const elapsedMinutes = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ChefHat className="w-5 h-5 text-teal-700" />
          <h2 className="text-lg font-bold text-slate-900">Kitchen Display System (KDS)</h2>
        </div>
        <span className="text-xs font-semibold px-3 py-1 rounded-full bg-slate-200 text-slate-800">
          {kitchenOrders.length} Active Tickets
        </span>
      </div>

      {kitchenOrders.length === 0 ? (
        <div className="bg-white rounded-lg border border-slate-200 p-12 text-center text-slate-500 text-sm">
          All caught up! No pending kitchen tickets.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {kitchenOrders.map((ord) => {
            const mins = elapsedMinutes(ord.createdAt);
            return (
              <div
                key={ord.id}
                className={`bg-white rounded-lg border-2 p-4 flex flex-col justify-between space-y-3 shadow-2xs ${
                  ord.status === 'SUBMITTED'
                    ? 'border-blue-400'
                    : ord.status === 'PREPARING'
                    ? 'border-amber-400'
                    : ord.status === 'READY'
                    ? 'border-emerald-400'
                    : 'border-slate-200'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-xs font-bold">
                        {ord.session?.table?.code || 'Table'}
                      </span>
                      <span className="ml-2 tabular-nums text-xs font-bold text-slate-600">{ord.orderNumber}</span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-bold ${
                        mins >= 15 ? 'text-rose-600' : 'text-slate-500'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      {mins}m
                    </span>
                  </div>

                  {ord.notes && (
                    <div className="text-xs bg-amber-50 text-amber-900 px-3 py-1.5 rounded-lg border border-amber-200">
                      Note: {ord.notes}
                    </div>
                  )}

                  <div className="divide-y divide-slate-100">
                    {ord.items.map((it: any) => (
                      <div key={it.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900">
                            {it.quantity}x {it.itemName}
                          </div>
                          {it.notes && <div className="text-[11px] text-amber-700">{it.notes}</div>}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {it.status === 'ACCEPTED' && (
                            <button
                              onClick={() => updateItemStatus(ord.id, it.id, 'PREPARING')}
                              className="px-2 py-1 rounded-md bg-amber-100 text-amber-800 text-[11px] font-bold cursor-pointer"
                            >
                              Prep
                            </button>
                          )}
                          {(it.status === 'PREPARING' || it.status === 'ACCEPTED') && (
                            <button
                              onClick={() => updateItemStatus(ord.id, it.id, 'READY')}
                              className="px-2 py-1 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold cursor-pointer"
                            >
                              Ready
                            </button>
                          )}
                          {it.status === 'READY' && (
                            <span className="text-[11px] font-bold text-emerald-700">READY</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {rejectingId === ord.id ? (
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      placeholder="Rejection reason (e.g. ingredient out)"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => setRejectingId(null)}
                        className="flex-1 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        disabled={!rejectReason.trim()}
                        onClick={() => updateOrderStatus(ord.id, 'REJECTED', rejectReason)}
                        className="flex-1 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Confirm Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2 pt-2 border-t border-slate-100">
                    {ord.status === 'SUBMITTED' && (
                      <>
                        <button
                          onClick={() => setRejectingId(ord.id)}
                          className="px-3 py-2 rounded-md border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                        <button
                          onClick={() => updateOrderStatus(ord.id, 'ACCEPTED')}
                          className="flex-1 py-2 rounded-md bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Accept Ticket
                        </button>
                      </>
                    )}
                    {ord.status === 'ACCEPTED' && (
                      <button
                        onClick={() => updateOrderStatus(ord.id, 'PREPARING')}
                        className="flex-1 py-2 rounded-md bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        Start Preparing
                      </button>
                    )}
                    {ord.status === 'PREPARING' && (
                      <button
                        onClick={() => updateOrderStatus(ord.id, 'READY')}
                        className="flex-1 py-2 rounded-md bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Mark All Ready
                      </button>
                    )}
                    {ord.status === 'READY' && (
                      <div className="flex-1 py-2 rounded-md bg-emerald-50 text-emerald-800 text-xs font-bold text-center">
                        Waiting for Waiter Pickup
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

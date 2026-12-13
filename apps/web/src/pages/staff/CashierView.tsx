import { useState } from 'react';
import { Banknote, CheckCircle2, Lock, Receipt, RotateCcw } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { ReceiptData, ReceiptModal } from '../../components/ReceiptModal';

export function CashierView({
  tables,
  staffToken,
  userRole,
  onRefresh,
}: {
  tables: any[];
  staffToken: string;
  userRole: string;
  onRefresh: () => void;
}) {
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [billDetails, setBillDetails] = useState<any>(null);
  const [discountAmt, setDiscountAmt] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const occupiedTables = tables.filter((t) => t.sessions?.length > 0);

  const loadBill = async (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setMsg(null);
    const res = await apiFetch<any>(`/api/bills/session/${sessionId}`, { staffToken });
    setBillDetails(res);
  };

  const handleApplyDiscount = async () => {
    if (!selectedSessionId || !discountAmt || !discountReason) return;
    await apiFetch(`/api/bills/session/${selectedSessionId}/discount`, {
      method: 'POST',
      staffToken,
      body: JSON.stringify({ amount: Number(discountAmt), reason: discountReason }),
    });
    setDiscountAmt('');
    setDiscountReason('');
    await loadBill(selectedSessionId);
    onRefresh();
  };

  const handleFinalise = async () => {
    if (!selectedSessionId) return;
    try {
      await apiFetch(`/api/bills/session/${selectedSessionId}/finalise`, {
        method: 'POST',
        staffToken,
      });
      await loadBill(selectedSessionId);
      onRefresh();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleVerifyCash = async () => {
    if (!billDetails?.bill?.id) return;
    try {
      const res = await apiFetch<any>(`/api/bills/${billDetails.bill.id}/payments`, {
        method: 'POST',
        staffToken,
        idempotencyKey: `cash-${billDetails.bill.id}-${Date.now()}`,
        body: JSON.stringify({ method: 'CASH' }),
      });
      setMsg(`Cash verified! Receipt ${res.receipt.receiptRef} issued.`);
      const rRes = await apiFetch<{ receipt: ReceiptData }>(`/api/bills/${billDetails.bill.id}/receipt`, {
        staffToken,
      });
      setReceipt(rRes.receipt);
      setBillDetails(null);
      setSelectedSessionId(null);
      onRefresh();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleResetSession = async (sessionId: string) => {
    try {
      await apiFetch(`/api/sessions/${sessionId}/reset`, {
        method: 'POST',
        staffToken,
        body: JSON.stringify({ reason: 'Table cleared by cashier' }),
      });
      setBillDetails(null);
      setSelectedSessionId(null);
      onRefresh();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
        <h3 className="font-bold text-slate-900 text-sm">Active Table Bills ({occupiedTables.length})</h3>
        {occupiedTables.length === 0 ? (
          <p className="text-xs text-slate-400">No active dining sessions.</p>
        ) : (
          <div className="space-y-2">
            {occupiedTables.map((t) => {
              const sess = t.sessions[0];
              const bill = sess.bill;
              return (
                <button
                  key={t.id}
                  onClick={() => loadBill(sess.id)}
                  className={`w-full text-left p-3 rounded-md border transition cursor-pointer ${
                    selectedSessionId === sess.id
                      ? 'border-teal-600 bg-teal-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-sm text-slate-900">{t.code} • {t.name}</span>
                    <span className="tabular-nums font-bold text-xs text-slate-900">
                      ₹{(bill?.totalAmount ?? 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center mt-1 text-[11px] text-slate-500">
                    <span>{bill?.billNumber || 'OPEN'}</span>
                    <span className="font-semibold">{bill?.status || 'OPEN'}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="lg:col-span-2 bg-white rounded-lg border border-slate-200 p-5">
        {msg && <div className="mb-4 text-xs bg-teal-50 text-teal-900 border border-teal-200 p-3 rounded-md">{msg}</div>}

        {!billDetails ? (
          <div className="text-center py-16 text-slate-400 text-sm">
            Select an active table on the left to inspect its bill, apply discounts, or verify cash payment.
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900">
                  Table {billDetails.table.code} — {billDetails.bill.billNumber}
                </h3>
                <p className="text-xs text-slate-500">Status: {billDetails.bill.status}</p>
              </div>
              <button
                onClick={() => handleResetSession(billDetails.bill.sessionId)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Table
              </button>
            </div>

            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {billDetails.lines.map((l: any) => (
                <div key={l.orderItemId} className="py-2 flex justify-between text-xs">
                  <span>
                    <span className="font-semibold">{l.quantity}x {l.itemName}</span>
                    <span className="text-slate-400 ml-2">({l.orderNumber})</span>
                  </span>
                  <span className="tabular-nums">₹{l.lineTotal.toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="bg-slate-50 rounded-md p-4 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="tabular-nums">₹{billDetails.bill.subtotal.toFixed(2)}</span>
              </div>
              {billDetails.bill.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount ({billDetails.bill.discountReason})</span>
                  <span className="tabular-nums">-₹{billDetails.bill.discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Tax ({billDetails.outlet.taxRatePct}%)</span>
                <span className="tabular-nums">₹{billDetails.bill.taxAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Service Charge ({billDetails.outlet.serviceChargePct}%)</span>
                <span className="tabular-nums">₹{billDetails.bill.serviceCharge.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Total</span>
                <span className="tabular-nums">₹{billDetails.bill.totalAmount.toFixed(2)}</span>
              </div>
            </div>

            {['OWNER', 'MANAGER'].includes(userRole) && billDetails.bill.status === 'OPEN' && (
              <div className="flex gap-2 items-center">
                <input
                  type="number"
                  placeholder="Discount ₹"
                  value={discountAmt}
                  onChange={(e) => setDiscountAmt(e.target.value)}
                  className="w-28 px-3 py-2 rounded-md border border-slate-300 text-xs"
                />
                <input
                  type="text"
                  placeholder="Approval reason"
                  value={discountReason}
                  onChange={(e) => setDiscountReason(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-md border border-slate-300 text-xs"
                />
                <button
                  onClick={handleApplyDiscount}
                  className="px-3.5 py-2 rounded-md bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  Apply Discount
                </button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              {billDetails.bill.status === 'OPEN' && (
                <button
                  onClick={handleFinalise}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-slate-900 text-white text-xs font-bold cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  Finalise & Lock Bill
                </button>
              )}
              {billDetails.bill.status !== 'PAID' && billDetails.bill.status !== 'CLOSED' && billDetails.bill.totalAmount > 0 && (
                <button
                  onClick={handleVerifyCash}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 cursor-pointer"
                >
                  <Banknote className="w-4 h-4" />
                  Verify Cash Received & Issue Receipt
                </button>
              )}
              {billDetails.bill.receipt && (
                <button
                  onClick={async () => {
                    const rRes = await apiFetch<{ receipt: ReceiptData }>(`/api/bills/${billDetails.bill.id}/receipt`, {
                      staffToken,
                    });
                    setReceipt(rRes.receipt);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-md bg-teal-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Receipt className="w-4 h-4" />
                  Print Receipt
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

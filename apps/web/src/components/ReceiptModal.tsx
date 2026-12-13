import { Printer, X, CheckCircle2 } from 'lucide-react';

export interface ReceiptData {
  receiptRef: string;
  billNumber: string;
  tableCode: string;
  subtotal: number;
  taxAmount: number;
  serviceCharge: number;
  discountAmount: number;
  totalAmount: number;
  totalPaid: number;
  paymentMethod: string;
  issuedAt: string;
  items: Array<{
    itemName: string;
    quantity: number;
    unitPrice: number;
    modifiersTotal: number;
    lineTotal: number;
  }>;
  outlet: {
    name: string;
    address: string;
    gstNumber?: string | null;
    phone?: string | null;
    tenantName: string;
  };
}

export function ReceiptModal({ receipt, onClose }: { receipt: ReceiptData; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200">
        <div className="no-print flex items-center justify-between px-5 py-3.5 bg-slate-50 border-b border-slate-200">
          <div className="flex items-center gap-2 text-emerald-700 font-semibold text-sm">
            <CheckCircle2 className="w-4 h-4" />
            Payment Receipt
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-6 text-sm text-slate-800 space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-4">
            <h3 className="text-lg font-bold text-slate-900">{receipt.outlet.tenantName}</h3>
            <p className="text-xs text-slate-500">{receipt.outlet.name}</p>
            <p className="text-xs text-slate-500">{receipt.outlet.address}</p>
            {receipt.outlet.gstNumber && (
              <p className="text-[11px] font-mono text-slate-500 mt-1">GSTIN: {receipt.outlet.gstNumber}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1 text-xs text-slate-600">
            <div>Receipt: <span className="font-mono font-semibold text-slate-900">{receipt.receiptRef}</span></div>
            <div className="text-right">Table: <span className="font-semibold text-slate-900">{receipt.tableCode}</span></div>
            <div>Bill: <span className="font-mono">{receipt.billNumber}</span></div>
            <div className="text-right">{new Date(receipt.issuedAt).toLocaleString()}</div>
          </div>

          <div className="border-t border-b border-dashed border-slate-300 py-3 space-y-2">
            {receipt.items.map((item, idx) => (
              <div key={idx} className="flex justify-between text-xs">
                <div>
                  <span className="font-medium text-slate-900">{item.quantity}x {item.itemName}</span>
                </div>
                <span className="font-mono">₹{item.lineTotal.toFixed(2)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span className="font-mono">₹{receipt.subtotal.toFixed(2)}</span>
            </div>
            {receipt.discountAmount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono">-₹{receipt.discountAmount.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600">
              <span>Taxes (GST)</span>
              <span className="font-mono">₹{receipt.taxAmount.toFixed(2)}</span>
            </div>
            {receipt.serviceCharge > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Service Charge</span>
                <span className="font-mono">₹{receipt.serviceCharge.toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
              <span>Total Paid ({receipt.paymentMethod})</span>
              <span className="font-mono">₹{receipt.totalPaid.toFixed(2)}</span>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-500 pt-2">
            Thank you for dining at {receipt.outlet.tenantName}
          </p>
        </div>
      </div>
    </div>
  );
}

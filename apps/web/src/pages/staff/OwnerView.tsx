import { useEffect, useState } from 'react';
import { Download, QrCode, Plus, Users, X } from 'lucide-react';
import { API_BASE, apiFetch } from '../../lib/api';
import { AnalyticsDashboard } from './AnalyticsDashboard';

export function OwnerView({
  outletId,
  tables,
  menuCategories,
  metrics,
  staffToken,
  onRefresh,
}: {
  outletId: string;
  tables: any[];
  menuCategories: any[];
  metrics: any;
  staffToken: string;
  onRefresh: () => void;
}) {
  const [subTab, setSubTab] = useState<'ANALYTICS' | 'MENU' | 'TABLES' | 'STAFF'>('ANALYTICS');
  const [staff, setStaff] = useState<any[]>([]);
  const [qrModal, setQrModal] = useState<any>(null);

  // Add menu item form
  const [newItemName, setNewItemName] = useState('');
  const [newItemPrice, setNewItemPrice] = useState('');
  const [newItemCat, setNewItemCat] = useState('');
  const [newItemDiet, setNewItemDiet] = useState('VEG');

  // Add staff form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState('WAITER');

  useEffect(() => {
    apiFetch<any>(`/api/outlets/${outletId}/staff`, { staffToken })
      .then((r) => setStaff(r.staff))
      .catch(() => {});
  }, [outletId, staffToken, subTab]);

  useEffect(() => {
    if (!newItemCat && menuCategories.length > 0) setNewItemCat(menuCategories[0].id);
  }, [menuCategories, newItemCat]);

  const toggleAvailability = async (item: any) => {
    await apiFetch(`/api/menu/${outletId}/items/${item.id}`, {
      method: 'PATCH',
      staffToken,
      body: JSON.stringify({ isAvailable: !item.isAvailable }),
    });
    onRefresh();
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/menu/${outletId}/items`, {
      method: 'POST',
      staffToken,
      body: JSON.stringify({
        categoryId: newItemCat,
        name: newItemName,
        price: Number(newItemPrice),
        dietary: newItemDiet,
      }),
    });
    setNewItemName('');
    setNewItemPrice('');
    onRefresh();
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/api/outlets/${outletId}/staff`, {
      method: 'POST',
      staffToken,
      body: JSON.stringify({ name: staffName, email: staffEmail, role: staffRole }),
    });
    setStaffName('');
    setStaffEmail('');
    const r = await apiFetch<any>(`/api/outlets/${outletId}/staff`, { staffToken });
    setStaff(r.staff);
  };

  const openQr = async (tableId: string) => {
    const baseUrl = window.location.origin.startsWith('http') ? window.location.origin : 'http://localhost:5173';
    const res = await apiFetch(`/api/outlets/${outletId}/tables/${tableId}/qr?baseUrl=${encodeURIComponent(baseUrl)}`, {
      staffToken,
    });
    setQrModal(res);
  };

  const exportCsv = async () => {
    const res = await fetch(`${API_BASE}/api/outlets/${outletId}/export.csv`, {
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shiivaaye-sales-bills.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 bg-white p-1 rounded-md border border-slate-200">
          {(['ANALYTICS', 'MENU', 'TABLES', 'STAFF'] as const).map((t) => (
            <button
              key={t}
              onClick={() => setSubTab(t)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                subTab === t ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <button
          onClick={exportCsv}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-white border border-slate-200 text-xs font-bold text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Export Bills CSV
        </button>
      </div>

      {subTab === 'ANALYTICS' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div className="bg-white rounded-lg p-3.5 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">Live Occupied Tables</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {metrics?.occupiedTablesCount ?? 0} / {tables.length}
              </span>
            </div>
            <div className="bg-white rounded-lg p-3.5 border border-slate-200 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-medium">Live Active Kitchen Orders</span>
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                {metrics?.activeOrdersCount ?? 0}
              </span>
            </div>
            <div className="bg-white rounded-lg p-3.5 border border-slate-200 flex items-center justify-between col-span-2 lg:col-span-1">
              <span className="text-xs text-slate-500 font-medium">Today's Paid Bills</span>
              <span className="text-sm font-bold text-[#1F6E6A] tabular-nums">
                {metrics?.paidBillsCount ?? 0} (₹{metrics?.todaySales ?? 0})
              </span>
            </div>
          </div>
          <AnalyticsDashboard outletId={outletId} staffToken={staffToken} />
        </div>
      )}

      {subTab === 'MENU' && (
        <div className="space-y-4">
          <form onSubmit={handleAddItem} className="bg-white rounded-lg p-4 border border-slate-200 flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-44">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Dish Name</label>
              <input
                required
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="e.g. Paneer Butter Masala"
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs"
              />
            </div>
            <div className="w-28">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Price (₹)</label>
              <input
                required
                type="number"
                value={newItemPrice}
                onChange={(e) => setNewItemPrice(e.target.value)}
                placeholder="380"
                className="w-full px-3 py-2 rounded-md border border-slate-300 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Category</label>
              <select
                value={newItemCat}
                onChange={(e) => setNewItemCat(e.target.value)}
                className="px-3 py-2 rounded-md border border-slate-300 text-xs"
              >
                {menuCategories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Diet</label>
              <select
                value={newItemDiet}
                onChange={(e) => setNewItemDiet(e.target.value)}
                className="px-3 py-2 rounded-md border border-slate-300 text-xs"
              >
                <option value="VEG">Veg</option>
                <option value="NON_VEG">Non-Veg</option>
                <option value="VEGAN">Vegan</option>
              </select>
            </div>
            <button type="submit" className="px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer">
              <Plus className="w-3.5 h-3.5" /> Add Dish
            </button>
          </form>

          <div className="bg-white rounded-lg border border-slate-200 divide-y divide-slate-100">
            {menuCategories.flatMap((c) => c.items).map((item: any) => (
              <div key={item.id} className="p-3.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-slate-900 text-sm">{item.name}</span>
                  <span className="ml-2 tabular-nums text-slate-600">₹{item.price}</span>
                </div>
                <button
                  onClick={() => toggleAvailability(item)}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    item.isAvailable ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'
                  }`}
                >
                  {item.isAvailable ? 'In Stock' : 'Out of Stock'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'TABLES' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {tables.map((t) => (
            <div key={t.id} className="bg-white rounded-lg p-4 border border-slate-200 space-y-2">
              <div className="font-bold text-slate-900">{t.code} — {t.name}</div>
              <div className="text-xs text-slate-500">Capacity: {t.capacity} seats</div>
              <button
                onClick={() => openQr(t.id)}
                className="w-full py-2 rounded-md bg-slate-900 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" /> View Table QR
              </button>
            </div>
          ))}
        </div>
      )}

      {subTab === 'STAFF' && (
        <div className="space-y-4">
          <form onSubmit={handleAddStaff} className="bg-white rounded-lg p-4 border border-slate-200 flex flex-wrap gap-2 items-end">
            <input
              required
              placeholder="Full Name"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="flex-1 min-w-40 px-3 py-2 rounded-md border border-slate-300 text-xs"
            />
            <input
              required
              type="email"
              placeholder="Work Email"
              value={staffEmail}
              onChange={(e) => setStaffEmail(e.target.value)}
              className="flex-1 min-w-44 px-3 py-2 rounded-md border border-slate-300 text-xs"
            />
            <select
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value)}
              className="px-3 py-2 rounded-md border border-slate-300 text-xs"
            >
              <option value="WAITER">Waiter</option>
              <option value="CHEF">Chef</option>
              <option value="CASHIER">Cashier</option>
              <option value="MANAGER">Manager</option>
            </select>
            <button type="submit" className="px-4 py-2 rounded-md bg-slate-900 text-white text-xs font-bold cursor-pointer">
              Add Staff (pw: Staff@123)
            </button>
          </form>

          <div className="bg-white rounded-lg border border-slate-200 divide-y divide-slate-100">
            {staff.map((u) => (
              <div key={u.id} className="p-3.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-900 flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-slate-400" /> {u.name}
                  </div>
                  <div className="text-slate-500">{u.email}</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 font-bold text-slate-700">{u.role}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg max-w-sm w-full p-6 text-center space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900">Table {qrModal.tableCode} QR</h3>
              <button onClick={() => setQrModal(null)} className="text-slate-400 cursor-pointer"><X className="w-5 h-5" /></button>
            </div>
            <img src={qrModal.qrDataUrl} alt="Table QR" className="mx-auto w-56 h-56 rounded-md border border-slate-200" />
            <p className="text-[11px] tabular-nums text-slate-500 break-all">{qrModal.url}</p>
            <button onClick={() => window.print()} className="w-full py-2.5 rounded-md bg-slate-900 text-white text-xs font-bold cursor-pointer">
              Print Table QR
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

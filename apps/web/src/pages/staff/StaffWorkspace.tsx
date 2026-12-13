import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChefHat, CreditCard, LayoutDashboard, LogOut, UtensilsCrossed, Users } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { getSocket } from '../../lib/socket';
import { OfflineBanner } from '../../components/OfflineBanner';
import { NotificationCenter } from '../../components/NotificationCenter';
import { AuthSession } from './StaffLoginPage';
import { KitchenView } from './KitchenView';
import { WaiterView } from './WaiterView';
import { CashierView } from './CashierView';
import { OwnerView } from './OwnerView';

export function StaffWorkspace({
  auth,
  initialTab,
  onLogout,
}: {
  auth: AuthSession;
  initialTab?: string;
  onLogout: () => void;
}) {
  const role = auth.user.role;
  const outletId = auth.user.outletId;

  const availableTabs = useMemo(() => {
    const tabs: Array<{ id: string; label: string; icon: any }> = [];
    if (['CHEF', 'MANAGER', 'OWNER'].includes(role)) tabs.push({ id: 'KITCHEN', label: 'Kitchen (KDS)', icon: ChefHat });
    if (['WAITER', 'MANAGER', 'OWNER'].includes(role)) tabs.push({ id: 'WAITER', label: 'Waiter & Tables', icon: Users });
    if (['CASHIER', 'MANAGER', 'OWNER'].includes(role)) tabs.push({ id: 'CASHIER', label: 'Cashier & Bills', icon: CreditCard });
    if (['OWNER', 'MANAGER'].includes(role)) tabs.push({ id: 'OWNER', label: 'Owner Analytics', icon: LayoutDashboard });
    return tabs;
  }, [role]);

  const resolvedInitial =
    initialTab && availableTabs.some((t) => t.id === initialTab)
      ? initialTab
      : availableTabs[0]?.id || 'KITCHEN';
  const [activeTab, setActiveTab] = useState(resolvedInitial);
  const [overview, setOverview] = useState<any>(null);
  const [menuCategories, setMenuCategories] = useState<any[]>([]);

  const loadOutletData = useCallback(async () => {
    if (!outletId) return;
    const [ov, menu] = await Promise.all([
      apiFetch<any>(`/api/outlets/${outletId}/overview`, { staffToken: auth.token }),
      apiFetch<any>(`/api/menu/${outletId}`),
    ]);
    setOverview(ov);
    setMenuCategories(menu.categories);
  }, [outletId, auth.token]);

  useEffect(() => {
    if (!outletId) return;
    loadOutletData();

    const sock = getSocket();
    sock.emit('join:outlet', outletId);

    const refresh = () => loadOutletData();
    sock.on('order.created', refresh);
    sock.on('order.status_changed', refresh);
    sock.on('table.updated', refresh);
    sock.on('bill.updated', refresh);
    sock.on('payment.verified', refresh);
    sock.on('service_request.created', refresh);
    sock.on('service_request.updated', refresh);
    sock.on('menu.updated', refresh);

    return () => {
      sock.emit('leave:outlet', outletId);
      sock.off('order.created', refresh);
      sock.off('order.status_changed', refresh);
      sock.off('table.updated', refresh);
      sock.off('bill.updated', refresh);
      sock.off('payment.verified', refresh);
      sock.off('service_request.created', refresh);
      sock.off('service_request.updated', refresh);
      sock.off('menu.updated', refresh);
    };
  }, [outletId, loadOutletData]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <OfflineBanner onReconnect={loadOutletData} />

      <header className="no-print bg-slate-900 text-white px-5 py-3 flex flex-wrap items-center justify-between gap-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-md bg-teal-700 flex items-center justify-center shrink-0">
            <UtensilsCrossed aria-hidden="true" className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-sm leading-tight">
              {auth.user.tenantName} {auth.user.outletName ? `— ${auth.user.outletName}` : ''}
            </div>
            <div className="text-[11px] text-slate-300">
              {auth.user.name} ({auth.user.role})
            </div>
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="flex items-center gap-1.5 flex-wrap">
          {availableTabs.map((t) => (
            <button
              type="button"
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`df-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-xs font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                activeTab === t.id ? 'bg-teal-700 text-white' : 'text-slate-300 hover:bg-slate-800'
              }`}
            >
              <t.icon aria-hidden="true" className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2.5">
          <NotificationCenter
            staffToken={auth.token}
            outletId={outletId}
            role={role}
            onNavigateTab={(tabId) => {
              if (availableTabs.some((t) => t.id === tabId)) setActiveTab(tabId);
            }}
          />
          <button
            type="button"
            onClick={onLogout}
            className="df-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <LogOut aria-hidden="true" className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6">
        {activeTab === 'KITCHEN' && (
          <KitchenView orders={overview?.activeOrders || []} staffToken={auth.token} onRefresh={loadOutletData} />
        )}
        {activeTab === 'WAITER' && (
          <WaiterView
            tables={overview?.tables || []}
            orders={overview?.activeOrders || []}
            serviceRequests={overview?.openServiceRequests || []}
            menuCategories={menuCategories}
            staffToken={auth.token}
            onRefresh={loadOutletData}
          />
        )}
        {activeTab === 'CASHIER' && (
          <CashierView
            tables={overview?.tables || []}
            staffToken={auth.token}
            userRole={role}
            onRefresh={loadOutletData}
          />
        )}
        {activeTab === 'OWNER' && outletId && (
          <OwnerView
            outletId={outletId}
            tables={overview?.tables || []}
            menuCategories={menuCategories}
            metrics={overview?.metrics}
            staffToken={auth.token}
            onRefresh={loadOutletData}
          />
        )}
      </main>
    </div>
  );
}

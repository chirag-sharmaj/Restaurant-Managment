import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { isElectronFile } from './lib/api';
import { resolveRestaurantModule } from './restaurants/registry';
import type { AuthSession } from './pages/staff/StaffLoginPage';

const ShiivaayeStorefrontPage = lazy(() =>
  import('./restaurants/shiivaaye-snack-hub/pages/ShiivaayeStorefrontPage').then((m) => ({
    default: m.ShiivaayeStorefrontPage,
  })),
);
const CustomerQrPage = lazy(() =>
  import('./pages/customer/CustomerQrPage').then((m) => ({ default: m.CustomerQrPage })),
);
const StaffLoginPage = lazy(() =>
  import('./pages/staff/StaffLoginPage').then((m) => ({ default: m.StaffLoginPage })),
);
const StaffWorkspace = lazy(() =>
  import('./pages/staff/StaffWorkspace').then((m) => ({ default: m.StaffWorkspace })),
);

function RouteFallback() {
  return (
    <div className="min-h-screen bg-[#FAF8F5] p-6">
      <div className="max-w-4xl mx-auto space-y-4 animate-pulse">
        <div className="h-16 bg-[#EAE4D9] rounded-lg" />
        <div className="h-48 bg-[#EAE4D9] rounded-lg" />
      </div>
    </div>
  );
}

function RestaurantStorefrontRouter() {
  const { slug } = useParams<{ slug: string }>();
  const { StorefrontPage } = resolveRestaurantModule(slug);
  return <StorefrontPage />;
}

function RestaurantQrRouter() {
  const { slug } = useParams<{ slug: string }>();
  const { QrPage } = resolveRestaurantModule(slug);
  return <QrPage />;
}

function readStoredAuth(): AuthSession | null {
  try {
    const raw = localStorage.getItem('df_staff_auth');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed?.user?.role === 'PLATFORM_ADMIN') {
      localStorage.removeItem('df_staff_auth');
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function LoginRoute() {
  const navigate = useNavigate();
  const [auth, setAuth] = useState<AuthSession | null>(readStoredAuth);

  if (auth) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = (session: AuthSession) => {
    localStorage.setItem('df_staff_auth', JSON.stringify(session));
    setAuth(session);
    navigate('/dashboard', { replace: true });
  };

  return <StaffLoginPage onLogin={handleLogin} />;
}

function ProtectedDashboardRoute({ initialTab }: { initialTab?: string }) {
  const navigate = useNavigate();
  const [auth, setAuth] = useState<AuthSession | null>(readStoredAuth);

  if (!auth) {
    return <Navigate to="/login" replace />;
  }

  const handleLogout = () => {
    localStorage.removeItem('df_staff_auth');
    setAuth(null);
    navigate('/login', { replace: true });
  };

  return <StaffWorkspace auth={auth} initialTab={initialTab} onLogout={handleLogout} />;
}

export function App() {
  const Router = isElectronFile ? HashRouter : BrowserRouter;

  return (
    <Router>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Default Homepage: Shiivaaye Snack Hub Storefront */}
          <Route path="/" element={isElectronFile ? <LoginRoute /> : <ShiivaayeStorefrontPage />} />

          {/* Backward-compatible Storefront & QR Ordering Routes */}
          <Route path="/r/:slug/q/:token" element={<RestaurantQrRouter />} />
          <Route path="/r/:slug" element={<RestaurantStorefrontRouter />} />
          <Route path="/q/:token" element={<CustomerQrPage />} />

          {/* Staff & Owner Authentication and Protected Dashboards */}
          <Route path="/login" element={<LoginRoute />} />
          <Route path="/dashboard" element={<ProtectedDashboardRoute />} />
          <Route path="/staff" element={<ProtectedDashboardRoute />} />
          <Route path="/owner" element={<ProtectedDashboardRoute initialTab="OWNER" />} />
          <Route path="/kitchen" element={<ProtectedDashboardRoute initialTab="KITCHEN" />} />
          <Route path="/waiter" element={<ProtectedDashboardRoute initialTab="WAITER" />} />
          <Route path="/cashier" element={<ProtectedDashboardRoute initialTab="CASHIER" />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Router>
  );
}

export default App;

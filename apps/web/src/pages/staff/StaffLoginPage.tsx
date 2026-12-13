import { useState } from 'react';
import { Lock, Mail, Eye, EyeOff, ArrowLeft, MapPin, Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../../lib/api';
import { SHIIVAAYE_CONFIG } from '../../restaurants/shiivaaye-snack-hub/config/restaurant.config';
import storefrontImg from '../../restaurants/shiivaaye-snack-hub/assets/storefront.webp';

export interface AuthSession {
  token: string;
  user: {
    userId: string;
    email: string;
    name: string;
    role: string;
    tenantId: string | null;
    outletId: string | null;
    tenantName: string;
    outletName: string | null;
  };
}

export function StaffLoginPage({ onLogin }: { onLogin: (auth: AuthSession) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your work email and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch<AuthSession>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      });
      onLogin(res);
    } catch (err: any) {
      setError(err.message || 'Invalid email or password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1F2421] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Editorial Brand Panel */}
      <aside className="lg:col-span-6 bg-[#1F6E6A] text-white p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-8">
        <div className="df-enter flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={SHIIVAAYE_CONFIG.logoUrl}
              alt={SHIIVAAYE_CONFIG.name}
              width={48}
              height={48}
              className="w-12 h-12 rounded-full border border-white/30 bg-[#FAF8F5] shrink-0"
            />
            <div>
              <div className="font-editorial text-xl sm:text-2xl font-bold tracking-tight">
                {SHIIVAAYE_CONFIG.name}
              </div>
              <div className="text-xs text-teal-100">{SHIIVAAYE_CONFIG.tagline}</div>
            </div>
          </div>
          <Link
            to="/"
            className="df-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/10 hover:bg-white/20 text-xs font-semibold text-white lg:hidden"
          >
            <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
            Storefront
          </Link>
        </div>

        <div className="df-enter-delay-1 space-y-5 my-auto max-w-lg">
          <div className="df-photo-frame aspect-[16/10] rounded-lg overflow-hidden border border-white/20 bg-black/20">
            <img
              src={storefrontImg}
              alt="Shiivaaye Snack Hub cafe storefront in Mansarovar, Jaipur"
              width={640}
              height={400}
              fetchPriority="high"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="space-y-2">
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold leading-tight">
              Operations &amp; Kitchen Management
            </h2>
            <p className="text-sm text-teal-100 leading-relaxed">
              Sign in with your assigned staff or owner account to manage live table orders, kitchen preparation, billing, and cafe analytics.
            </p>
          </div>
        </div>

        <div className="df-enter-delay-2 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-teal-100 border-t border-white/15 pt-4">
          <span className="inline-flex items-center gap-1.5">
            <MapPin aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
            {SHIIVAAYE_CONFIG.location}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />
            {SHIIVAAYE_CONFIG.hours}
          </span>
        </div>
      </aside>

      {/* Right Login Form Panel */}
      <main className="lg:col-span-6 flex flex-col justify-center p-6 sm:p-10 lg:p-16">
        <div className="df-enter max-w-md w-full mx-auto space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-editorial text-2xl sm:text-3xl font-bold text-[#1F2421]">
              Staff &amp; Owner Sign In
            </h1>
            <p className="text-sm text-stone-600">
              Authorized access for Shiivaaye Snack Hub team members.
            </p>
          </div>

          <form onSubmit={handleSubmit} noValidate className="bg-white border border-[#DFD8CC] rounded-lg p-6 space-y-4">
            <div>
              <label htmlFor="staff-email" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Work email
              </label>
              <div className="relative">
                <Mail aria-hidden="true" className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                <input
                  id="staff-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  spellCheck={false}
                  required
                  placeholder="name@shiivaaye.io"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-md border border-[#D8CFC0] text-sm bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E6A]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="staff-password" className="block text-xs font-semibold text-stone-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock aria-hidden="true" className="w-4 h-4 text-stone-400 absolute left-3.5 top-3" />
                <input
                  id="staff-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-11 py-2.5 rounded-md border border-[#D8CFC0] text-sm bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E6A]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 p-1.5 rounded text-stone-500 hover:text-stone-800 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F6E6A]"
                >
                  {showPassword ? <EyeOff aria-hidden="true" className="w-4 h-4" /> : <Eye aria-hidden="true" className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div role="alert" className="text-xs text-rose-800 bg-rose-50 border border-rose-200 p-3 rounded-md">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="df-btn w-full min-h-[44px] py-2.5 rounded-md bg-[#1F6E6A] text-white text-sm font-semibold hover:opacity-95 cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#1F6E6A]"
            >
              {loading ? 'Signing in…' : 'Sign in to dashboard'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs pt-1">
            <Link
              to="/"
              className="df-link inline-flex items-center gap-1.5 font-semibold text-stone-700 hover:text-[#1F6E6A]"
            >
              <ArrowLeft aria-hidden="true" className="w-3.5 h-3.5" />
              Back to Restaurant Website
            </Link>
            <span className="text-stone-500">Protected staff portal</span>
          </div>
        </div>
      </main>
    </div>
  );
}

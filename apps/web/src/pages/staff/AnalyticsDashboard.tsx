import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, Star, TrendingUp, Utensils } from 'lucide-react';
import { apiFetch } from '../../lib/api';

const CHART_COLORS = ['#1F6E6A', '#B8332A', '#E07A38', '#334155', '#0D9488', '#D97706', '#6366F1'];

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="h-44 flex items-center justify-center rounded-md bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
      {label}
    </div>
  );
}

function RevenueLineChart({ data }: { data: Array<{ date: string; revenue: number; orders: number }> }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  if (data.length === 0) return <EmptyChart label="No revenue recorded in this date range." />;

  const maxVal = Math.max(...data.map((d) => d.revenue), 1);
  const w = 520;
  const h = 160;
  const padX = 28;
  const padY = 18;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;

  const pts = data.map((d, i) => {
    const x = data.length === 1 ? padX + innerW / 2 : padX + (i / (data.length - 1)) * innerW;
    const y = padY + innerH - (d.revenue / maxVal) * innerH;
    return { x, y, ...d };
  });

  const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div className="space-y-2">
      <div className="relative">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-44 overflow-visible" role="img" aria-label="Revenue trend line chart">
          <line x1={padX} y1={padY + innerH} x2={w - padX} y2={padY + innerH} stroke="#E2E8F0" strokeWidth="1" />
          <line x1={padX} y1={padY} x2={w - padX} y2={padY} stroke="#F1F5F9" strokeWidth="1" strokeDasharray="3 3" />
          {pts.length > 1 && (
            <polyline fill="none" stroke="#1F6E6A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" points={polyline} />
          )}
          {pts.map((p, i) => (
            <g key={p.date}>
              <circle
                cx={p.x}
                cy={p.y}
                r={hoverIdx === i ? 5.5 : 4}
                fill={hoverIdx === i ? '#B8332A' : '#1F6E6A'}
                stroke="#FFFFFF"
                strokeWidth="1.5"
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          ))}
        </svg>
        {hoverIdx !== null && pts[hoverIdx] && (
          <div className="mt-1 text-xs bg-slate-900 text-white px-2.5 py-1 rounded inline-flex gap-3 tabular-nums">
            <span>{pts[hoverIdx].date}</span>
            <span>₹{pts[hoverIdx].revenue.toFixed(2)}</span>
            <span>{pts[hoverIdx].orders} orders</span>
          </div>
        )}
      </div>
      <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
        <span>{data[0]?.date}</span>
        <span>{data[data.length - 1]?.date}</span>
      </div>
    </div>
  );
}

function VerticalBarChart({
  data,
  valueKey,
  labelKey,
  color = '#1F6E6A',
  emptyLabel,
}: {
  data: Array<Record<string, any>>;
  valueKey: string;
  labelKey: string;
  color?: string;
  emptyLabel: string;
}) {
  if (data.length === 0 || data.every((d) => Number(d[valueKey]) === 0)) {
    return <EmptyChart label={emptyLabel} />;
  }
  const maxVal = Math.max(...data.map((d) => Number(d[valueKey])), 1);

  return (
    <div className="h-44 flex items-end gap-1.5 pt-4 pb-1 overflow-x-auto">
      {data.map((d, idx) => {
        const val = Number(d[valueKey]);
        const pct = Math.max(val > 0 ? 6 : 2, Math.round((val / maxVal) * 100));
        return (
          <div key={idx} className="flex-1 min-w-[20px] flex flex-col items-center gap-1 group" title={`${d[labelKey]}: ${val}`}>
            <span className="text-[10px] font-semibold text-slate-600 tabular-nums opacity-80 group-hover:opacity-100">
              {val > 0 ? val : ''}
            </span>
            <div className="w-full h-28 flex items-end bg-slate-100 rounded-xs overflow-hidden">
              <div
                className="w-full rounded-t-xs transition-all"
                style={{ height: `${pct}%`, backgroundColor: val > 0 ? color : '#E2E8F0' }}
              />
            </div>
            <span className="text-[10px] text-slate-500 truncate max-w-full tabular-nums">{d[labelKey]}</span>
          </div>
        );
      })}
    </div>
  );
}

function HorizontalBarList({
  data,
  valueKey,
  labelKey,
  formatVal,
  emptyLabel,
}: {
  data: Array<Record<string, any>>;
  valueKey: string;
  labelKey: string;
  formatVal: (d: Record<string, any>) => string;
  emptyLabel: string;
}) {
  if (data.length === 0) return <EmptyChart label={emptyLabel} />;
  const maxVal = Math.max(...data.map((d) => Number(d[valueKey])), 1);

  return (
    <div className="space-y-2.5">
      {data.map((d, i) => {
        const pct = Math.max(4, Math.round((Number(d[valueKey]) / maxVal) * 100));
        return (
          <div key={i} className="space-y-1">
            <div className="flex justify-between text-xs gap-2">
              <span className="font-semibold text-slate-800 truncate">{d[labelKey]}</span>
              <span className="text-slate-600 tabular-nums shrink-0">{formatVal(d)}</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DonutChart({
  segments,
  emptyLabel,
}: {
  segments: Array<{ label: string; value: number; formatted: string }>;
  emptyLabel: string;
}) {
  const total = segments.reduce((s, seg) => s + seg.value, 0);
  if (segments.length === 0 || total <= 0) return <EmptyChart label={emptyLabel} />;

  const radius = 42;
  const circ = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <svg viewBox="0 0 110 110" className="w-32 h-32 shrink-0" role="img" aria-label="Distribution donut chart">
        <circle cx="55" cy="55" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="14" />
        {segments.map((seg, i) => {
          const dash = (seg.value / total) * circ;
          const el = (
            <circle
              key={seg.label}
              cx="55"
              cy="55"
              r={radius}
              fill="none"
              stroke={CHART_COLORS[i % CHART_COLORS.length]}
              strokeWidth="14"
              strokeDasharray={`${dash} ${circ - dash}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 55 55)"
            />
          );
          offset += dash;
          return el;
        })}
      </svg>
      <div className="flex-1 w-full space-y-1.5">
        {segments.map((seg, i) => (
          <div key={seg.label} className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: CHART_COLORS[i % CHART_COLORS.length] }}
              />
              {seg.label}
            </span>
            <span className="font-semibold text-slate-900 tabular-nums">
              {seg.formatted} ({Math.round((seg.value / total) * 100)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AnalyticsDashboard({
  outletId,
  staffToken,
}: {
  outletId: string;
  staffToken: string;
}) {
  const [range, setRange] = useState<'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom'>('30d');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      if (range === 'custom' && customStart && customEnd) {
        params.set('start', customStart);
        params.set('end', customEnd);
      }
      const res = await apiFetch<any>(`/api/outlets/${outletId}/analytics?${params.toString()}`, { staffToken });
      setData(res);
    } finally {
      setLoading(false);
    }
  }, [outletId, staffToken, range, customStart, customEnd]);

  useEffect(() => {
    if (range === 'custom' && (!customStart || !customEnd)) return;
    loadAnalytics();
  }, [loadAnalytics, range, customStart, customEnd]);

  const kpis = data?.kpis || {
    grossSales: 0,
    collectedRevenue: 0,
    refundedAmount: 0,
    netRevenue: 0,
    totalOrders: 0,
    completedOrders: 0,
    pendingOrders: 0,
    cancelledOrders: 0,
    avgOrderValue: 0,
    avgPrepTimeMin: null,
    totalItemsSold: 0,
  };

  return (
    <div className="space-y-6">
      {/* Filter Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <Calendar aria-hidden="true" className="w-4 h-4 text-[#1F6E6A]" />
          <span>Reporting Window (IST / Asia/Kolkata)</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: '7d', label: 'Last 7 days' },
              { id: '30d', label: 'Last 30 days' },
              { id: 'month', label: 'This month' },
              { id: 'custom', label: 'Custom' },
            ] as const
          ).map((f) => (
            <button
              type="button"
              key={f.id}
              onClick={() => setRange(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                range === f.id ? 'bg-[#1F6E6A] text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="flex items-center gap-2 text-xs w-full sm:w-auto">
            <input
              type="date"
              aria-label="Start date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              aria-label="End date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-2.5 py-1.5 rounded-md border border-slate-300 text-xs"
            />
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white rounded-lg border border-slate-200" />
          ))}
        </div>
      ) : (
        <>
          {/* KPI Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Collected Revenue</div>
              <div className="text-xl font-bold text-[#1F6E6A] mt-1 tabular-nums">
                ₹{kpis.collectedRevenue.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                Net: ₹{kpis.netRevenue.toFixed(2)}
              </div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Gross Sales (Orders)</div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                ₹{kpis.grossSales.toFixed(2)}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 tabular-nums">
                AOV: ₹{kpis.avgOrderValue.toFixed(2)}
              </div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Orders Breakdown</div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpis.totalOrders}</div>
              <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                {kpis.completedOrders} served · {kpis.pendingOrders} active · {kpis.cancelledOrders} cancelled
              </div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Items Sold</div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">{kpis.totalItemsSold}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Excludes cancelled items</div>
            </div>
            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <div className="text-xs text-slate-500">Avg Kitchen Prep</div>
              <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums flex items-center gap-1.5">
                <Clock aria-hidden="true" className="w-4 h-4 text-[#B8332A]" />
                {kpis.avgPrepTimeMin !== null ? `${kpis.avgPrepTimeMin} min` : '—'}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Accepted → Ready</div>
            </div>
          </div>

          {/* Row 1: Revenue Trend & Order Volume */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <TrendingUp aria-hidden="true" className="w-4 h-4 text-[#1F6E6A]" />
                Revenue Trend
              </h3>
              <RevenueLineChart data={data?.revenueTrend || []} />
            </div>

            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Order Volume by Day</h3>
              <VerticalBarChart
                data={(data?.revenueTrend || []).map((d: any) => ({ ...d, shortDate: d.date.slice(5) }))}
                valueKey="orders"
                labelKey="shortDate"
                color="#B8332A"
                emptyLabel="No orders recorded in this date range."
              />
            </div>
          </div>

          {/* Row 2: Best-Selling Items & Revenue by Category */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Utensils aria-hidden="true" className="w-4 h-4 text-[#1F6E6A]" />
                Best-Selling Menu Items
              </h3>
              <HorizontalBarList
                data={data?.topItems || []}
                valueKey="quantity"
                labelKey="name"
                formatVal={(d) => `${d.quantity} sold · ₹${Number(d.revenue).toFixed(0)}`}
                emptyLabel="No items sold yet."
              />
            </div>

            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Revenue by Category</h3>
              <HorizontalBarList
                data={(data?.categoryRevenue || []).slice(0, 8)}
                valueKey="revenue"
                labelKey="name"
                formatVal={(d) => `₹${Number(d.revenue).toFixed(0)} (${d.quantity})`}
                emptyLabel="No category revenue recorded yet."
              />
            </div>
          </div>

          {/* Row 3: Payment Methods & Order Status Distribution */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Payment Method Distribution</h3>
              <DonutChart
                segments={(data?.paymentMethods || []).map((p: any) => ({
                  label: p.method,
                  value: p.amount,
                  formatted: `₹${p.amount.toFixed(0)}`,
                }))}
                emptyLabel="No completed payments in this date range."
              />
            </div>

            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Order Status Distribution</h3>
              <DonutChart
                segments={(data?.orderStatuses || []).map((s: any) => ({
                  label: s.status,
                  value: s.count,
                  formatted: `${s.count} orders`,
                }))}
                emptyLabel="No order status data yet."
              />
            </div>
          </div>

          {/* Row 4: Peak Hours & Table Performance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Peak Business Hours (IST)</h3>
              <VerticalBarChart
                data={(data?.peakHours || []).map((h: any) => ({ ...h, shortHr: `${h.hour}h` }))}
                valueKey="orders"
                labelKey="shortHr"
                color="#E07A38"
                emptyLabel="No hourly order activity yet."
              />
            </div>

            <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-3">
              <h3 className="font-bold text-sm text-slate-900">Table Performance</h3>
              {(data?.tablePerformance || []).length === 0 ? (
                <EmptyChart label="No table activity yet." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 font-semibold">Table</th>
                        <th className="py-2 font-semibold text-right">Orders</th>
                        <th className="py-2 font-semibold text-right">Gross Sales</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(data?.tablePerformance || []).map((t: any) => (
                        <tr key={t.tableCode}>
                          <td className="py-2 font-semibold text-slate-800">
                            {t.tableCode} — {t.tableName}
                          </td>
                          <td className="py-2 text-right tabular-nums">{t.orders}</td>
                          <td className="py-2 text-right tabular-nums font-semibold">₹{t.revenue.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Row 5: Customer Feedback Analytics */}
          <div className="bg-white rounded-lg p-5 border border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Star aria-hidden="true" className="w-4 h-4 fill-amber-400 text-amber-400" />
                Customer Feedback Analytics
              </h3>
              <span className="text-xs font-semibold text-slate-600 tabular-nums">
                Avg Rating: {data?.feedbackAnalytics?.avgRating ?? '—'} ({data?.feedbackAnalytics?.feedbackCount ?? 0} reviews)
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                {(data?.feedbackAnalytics?.distribution || []).map((row: any) => {
                  const total = data?.feedbackAnalytics?.feedbackCount || 1;
                  const pct = data?.feedbackAnalytics?.feedbackCount ? Math.round((row.count / total) * 100) : 0;
                  return (
                    <div key={row.rating} className="flex items-center gap-2 text-xs">
                      <span className="w-10 font-semibold text-slate-700 tabular-nums">{row.rating} ★</span>
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-amber-400 rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="w-8 text-right text-slate-500 tabular-nums">{row.count}</span>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2">
                {(data?.feedbackAnalytics?.recentFeedback || []).length === 0 ? (
                  <EmptyChart label="No customer feedback submitted in this date range." />
                ) : (
                  (data?.feedbackAnalytics?.recentFeedback || []).slice(0, 4).map((f: any) => (
                    <div key={f.id} className="p-3 rounded-md bg-slate-50 border border-slate-200 text-xs">
                      <div className="font-bold text-amber-600">{'★'.repeat(f.rating)}</div>
                      {f.comment && <p className="text-slate-700 mt-1">{f.comment}</p>}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Activity,
  ArrowRight,
  CalendarRange,
  Clock,
  Eye,
  Layers,
  LogOut,
  MousePointerClick,
  Receipt,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
  Users,
  Wallet
} from 'lucide-react';
import {
  clearDemoVisits,
  computeVisitMetrics,
  createDemoVisitEvents,
  ensureDemoVisits,
  formatDuration,
  formatPercent,
  readVisitEvents,
  resetVisitLog
} from '../../utils/visitAnalytics';

const RANGE_OPTIONS = [
  { days: 7, label: '7 hari' },
  { days: 14, label: '14 hari' },
  { days: 30, label: '30 hari' }
];

const StatCard = ({ icon: Icon, label, value, hint, tone = 'champagne' }) => {
  const tones = {
    champagne: 'from-champagne-500/15 to-gold-500/10 text-champagne-700',
    emerald: 'from-emerald-500/15 to-emerald-400/10 text-emerald-700',
    blue: 'from-blue-500/15 to-sky-400/10 text-blue-700',
    rose: 'from-rose-500/15 to-orange-400/10 text-rose-700'
  };
  return (
    <div className="bg-white rounded-3xl border border-ivory-300 shadow-soft p-4 md:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-charcoal-400">{label}</span>
        <span className={`w-8 h-8 rounded-xl bg-gradient-to-br flex items-center justify-center ${tones[tone] || tones.champagne}`}>
          <Icon className="w-4 h-4" />
        </span>
      </div>
      <div className="mt-2 font-display text-2xl font-extrabold text-charcoal-900 leading-none">{value}</div>
      {hint && <p className="mt-1.5 text-[10.5px] text-charcoal-400 leading-snug">{hint}</p>}
    </div>
  );
};

const BarSeries = ({ data }) => {
  const max = Math.max(1, ...data.map((d) => d.sessions));
  return (
    <div className="flex items-end gap-1.5 h-40 mt-4">
      {data.map((day) => {
        const height = Math.max(4, (day.sessions / max) * 100);
        return (
          <div key={day.key} className="flex-1 min-w-0 flex flex-col items-center justify-end gap-1 group">
            <span className="text-[9px] font-bold text-charcoal-400 opacity-0 group-hover:opacity-100 transition-opacity">
              {day.sessions}
            </span>
            <div
              className="w-full rounded-t-lg bg-gradient-to-t from-champagne-500 to-gold-400 group-hover:from-champagne-600 group-hover:to-gold-500 transition-all"
              style={{ height: `${height}%` }}
              title={`${day.label}: ${day.sessions} sesi · ${day.pageviews} page view`}
            />
            <span className="text-[8px] text-charcoal-400 whitespace-nowrap">{day.label.split(' ')[0]}</span>
          </div>
        );
      })}
    </div>
  );
};

export const AnalyticsModule = () => {
  const { transactions, appointments, isDemoMode } = useApp();
  const [rangeDays, setRangeDays] = useState(14);
  const [tick, setTick] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [demoEvents, setDemoEvents] = useState(() => createDemoVisitEvents());

  useEffect(() => {
    if (isDemoMode) {
      setDemoEvents(createDemoVisitEvents());
      return;
    }
    ensureDemoVisits({ days: 14 });
    setTick((value) => value + 1);
  }, [isDemoMode]);

  const visitEvents = isDemoMode ? demoEvents : readVisitEvents();
  const metrics = useMemo(
    () => computeVisitMetrics(visitEvents, { days: rangeDays }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rangeDays, tick, visitEvents]
  );

  const operational = useMemo(() => {
    const windowStart = Date.now() - (rangeDays - 1) * 24 * 60 * 60 * 1000;
    const inRange = (iso) => {
      const ts = new Date(iso).getTime();
      return Number.isFinite(ts) && ts >= windowStart;
    };
    const trx = (transactions || []).filter((t) => inRange(t.date));
    const revenue = trx.reduce((sum, t) => sum + (Number(t.total) || 0), 0);
    const visits = (appointments || []).filter((a) => inRange(a.date) || inRange(`${a.date}T${a.time || '00:00'}`));
    const completed = visits.filter((a) => a.status === 'completed').length;
    return {
      transactions: trx.length,
      revenue,
      avgBasket: trx.length ? revenue / trx.length : 0,
      bookings: visits.length,
      completed,
      bookingToTrx: visits.length ? (trx.length / visits.length) * 100 : 0
    };
  }, [transactions, appointments, rangeDays]);

  const topExit = metrics.tabStats.reduce((best, row) => (row.pageExitRate > (best?.pageExitRate || -1) ? row : best), null);

  const handleClearDemo = () => {
    if (isDemoMode) setDemoEvents([]);
    else {
      clearDemoVisits();
      setTick((value) => value + 1);
    }
  };

  const handleReset = () => {
    if (isDemoMode) setDemoEvents([]);
    else resetVisitLog();
    setConfirmReset(false);
    if (!isDemoMode) setTick((value) => value + 1);
  };

  return (
    <div className="space-y-5">
      {/* Header + range selector */}
      <div className="bg-gradient-to-br from-charcoal-950 via-charcoal-900 to-charcoal-800 rounded-3xl p-5 md:p-6 text-white relative overflow-hidden">
        <div className="absolute -right-10 -top-14 w-52 h-52 rounded-full bg-champagne-500/20 blur-2xl" />
        <div className="relative flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-champagne-300">
              <Activity className="w-3.5 h-3.5" /> Website Analytics
            </div>
            <h2 className="mt-1.5 font-display text-xl md:text-2xl font-extrabold">Engagement & Alur Pengunjung</h2>
            <p className="mt-1 text-[11.5px] text-white/60 max-w-xl">
              Rekaman navigasi menu pengguna (page view per sesi) untuk melihat durasi kunjungan, bounce rate,
              exit rate, konversi, dan jalur perpindahan menu.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1 bg-white/10 rounded-2xl p-1 border border-white/10">
              {RANGE_OPTIONS.map((option) => (
                <button
                  key={option.days}
                  onClick={() => setRangeDays(option.days)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition ${
                    rangeDays === option.days ? 'bg-white text-charcoal-900' : 'text-white/70 hover:text-white'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <span className="text-[10px] text-white/50">
              {metrics.totalPageviews.toLocaleString('id-ID')} page view tercatat
            </span>
          </div>
        </div>
      </div>

      {/* Demo notice */}
      {metrics.hasDemo && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3">
          <p className="text-[11px] text-amber-800 leading-snug">
            <span className="font-bold">Data contoh aktif.</span> {metrics.demoEvents.toLocaleString('id-ID')} page view
            berasal dari simulasi 14 hari pertama agar grafik bisa langsung dibaca. Kunjungan asli Anda tetap terekam
            sejak sekarang.
          </p>
          <button onClick={handleClearDemo} className="shrink-0 text-[11px] font-bold text-amber-800 hover:text-amber-900 underline">
            Hapus data contoh
          </button>
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
        <StatCard
          icon={Users}
          label="Total Sesi"
          value={metrics.totalSessions.toLocaleString('id-ID')}
          hint={`${metrics.avgPagesPerSession.toFixed(1)} halaman per sesi`}
        />
        <StatCard
          icon={Clock}
          tone="blue"
          label="Rata-rata Durasi"
          value={formatDuration(metrics.avgDuration)}
          hint="Durasi sesi dihitung sampai halaman terakhir dibuka"
        />
        <StatCard
          icon={LogOut}
          tone="rose"
          label="Bounce Rate"
          value={formatPercent(metrics.bounceRate)}
          hint="Sesi yang hanya membuka satu halaman"
        />
        <StatCard
          icon={Target}
          tone="emerald"
          label="Conversion Rate"
          value={formatPercent(metrics.conversionRate)}
          hint={`${metrics.conversionSessions} sesi mencapai kasir`}
        />
      </div>

      {/* Daily chart + funnel */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 bg-white rounded-3xl border border-ivory-300 shadow-soft p-4 md:p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-charcoal-900 flex items-center gap-2">
                <CalendarRange className="w-4 h-4 text-champagne-600" /> Sesi per Hari
              </h3>
              <p className="text-[10.5px] text-charcoal-400 mt-0.5">Rentang {rangeDays} hari terakhir</p>
            </div>
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-charcoal-400 font-bold">Engagement</div>
              <div className="text-sm font-extrabold text-emerald-600">{formatPercent(metrics.engagedRate)}</div>
            </div>
          </div>
          <BarSeries data={metrics.daily} />
        </div>

        <div className="bg-white rounded-3xl border border-ivory-300 shadow-soft p-4 md:p-5">
          <h3 className="font-display text-sm font-bold text-charcoal-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-champagne-600" /> Funnel Navigasi
          </h3>
          <p className="text-[10.5px] text-charcoal-400 mt-0.5">Berurutan: dashboard → price list → booking → kasir</p>
          <div className="mt-4 space-y-3">
            {metrics.funnel.map((step, index) => (
              <div key={step.tab}>
                <div className="flex items-center justify-between text-[11px] font-semibold text-charcoal-700">
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-ivory-200 text-[9px] font-bold flex items-center justify-center text-charcoal-500">
                      {index + 1}
                    </span>
                    {step.label}
                  </span>
                  <span className="text-charcoal-500">
                    {step.sessions} <span className="text-charcoal-300">·</span> {formatPercent(step.share, 0)}
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-ivory-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-champagne-500 to-gold-500 transition-all"
                    style={{ width: `${Math.min(100, step.share)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* User flow */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl border border-ivory-300 shadow-soft p-4 md:p-5">
          <h3 className="font-display text-sm font-bold text-charcoal-900 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-champagne-600" /> Alur Perpindahan Terpopuler
          </h3>
          <p className="text-[10.5px] text-charcoal-400 mt-0.5">Pasangan halaman yang paling sering dikunjungi berurutan</p>
          <div className="mt-3 space-y-2">
            {metrics.transitions.length === 0 && <p className="text-[11px] text-charcoal-400 py-6 text-center">Belum ada perpindahan antar halaman.</p>}
            {metrics.transitions.map((row) => (
              <div key={`${row.from}-${row.to}`} className="flex items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-1 rounded-lg bg-ivory-100 border border-ivory-200 text-charcoal-700 font-semibold truncate max-w-[42%]">
                    {row.fromLabel}
                  </span>
                  <ArrowRight className="w-3 h-3 text-champagne-500 shrink-0" />
                  <span className="px-2 py-1 rounded-lg bg-champagne-50 border border-champagne-200 text-champagne-700 font-semibold truncate max-w-[42%]">
                    {row.toLabel}
                  </span>
                </div>
                <div className="w-20 shrink-0">
                  <div className="h-1.5 rounded-full bg-ivory-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-champagne-500"
                      style={{ width: `${Math.min(100, (row.count / Math.max(1, metrics.transitions[0].count)) * 100)}%` }}
                    />
                  </div>
                </div>
                <span className="w-8 text-right text-[10.5px] font-bold text-charcoal-600">{row.count}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-3xl border border-ivory-300 shadow-soft p-4 md:p-5">
          <h3 className="font-display text-sm font-bold text-charcoal-900 flex items-center gap-2">
            <MousePointerClick className="w-4 h-4 text-champagne-600" /> Jalur Navigasi Teratas
          </h3>
          <p className="text-[10.5px] text-charcoal-400 mt-0.5">Urutan menu yang dibuka dalam satu sesi</p>
          <div className="mt-3 space-y-2.5">
            {metrics.topPaths.length === 0 && <p className="text-[11px] text-charcoal-400 py-6 text-center">Belum ada sesi tercatat.</p>}
            {metrics.topPaths.map((path) => (
              <div key={path.key} className="rounded-2xl border border-ivory-200 bg-ivory-50/60 px-3 py-2">
                <div className="flex flex-wrap items-center gap-1 text-[10px]">
                  {path.labels.map((label, index) => (
                    <React.Fragment key={`${path.key}-${label}-${index}`}>
                      {index > 0 && <ArrowRight className="w-2.5 h-2.5 text-charcoal-300" />}
                      <span className="font-semibold text-charcoal-600">{label}</span>
                    </React.Fragment>
                  ))}
                </div>
                <div className="mt-1 flex items-center justify-between text-[10px] text-charcoal-400">
                  <span>{path.count} sesi</span>
                  <span className="font-bold text-champagne-600">{formatPercent(path.share, 0)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Page table */}
      <div className="bg-white rounded-3xl border border-ivory-300 shadow-soft overflow-hidden">
        <div className="p-4 md:p-5 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-charcoal-900 flex items-center gap-2">
              <Eye className="w-4 h-4 text-champagne-600" /> Performa per Halaman
            </h3>
            <p className="text-[10.5px] text-charcoal-400 mt-0.5">
              Exit rate = sesi yang berakhir di halaman tersebut. Durasi per halaman dibatasi 5 menit agar tidak bias idle.
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-[10px] text-charcoal-400">
            <Sparkles className="w-3.5 h-3.5 text-gold-500" /> {metrics.tabStats.length} halaman aktif
          </div>
        </div>
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full text-left text-[11px] border-collapse">
            <thead className="bg-ivory-50 text-[9.5px] uppercase tracking-wider text-charcoal-400">
              <tr>
                <th className="px-4 py-2.5 font-bold">Halaman</th>
                <th className="px-4 py-2.5 font-bold text-right">Page View</th>
                <th className="px-4 py-2.5 font-bold text-right">Sesi</th>
                <th className="px-4 py-2.5 font-bold text-right">Rata-rata Waktu</th>
                <th className="px-4 py-2.5 font-bold text-right">Exit Rate</th>
                <th className="px-4 py-2.5 font-bold text-right">Porsi Trafik</th>
              </tr>
            </thead>
            <tbody>
              {metrics.tabStats.map((row) => (
                <tr key={row.tab} className="border-t border-ivory-200 hover:bg-ivory-50/60">
                  <td className="px-4 py-2.5 font-semibold text-charcoal-800">{row.label}</td>
                  <td className="px-4 py-2.5 text-right text-charcoal-600">{row.views}</td>
                  <td className="px-4 py-2.5 text-right text-charcoal-600">{row.sessions}</td>
                  <td className="px-4 py-2.5 text-right text-charcoal-600">{formatDuration(row.avgTime)}</td>
                  <td className="px-4 py-2.5 text-right">
                    <span className={`font-bold ${row.pageExitRate > 60 ? 'text-rose-600' : row.pageExitRate > 35 ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {formatPercent(row.pageExitRate)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right text-charcoal-600">{formatPercent(row.share)}</td>
                </tr>
              ))}
              {metrics.tabStats.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-charcoal-400">
                    Belum ada data kunjungan pada rentang ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {topExit && (
          <div className="px-4 md:px-5 py-3 border-t border-ivory-200 bg-ivory-50/50 text-[10.5px] text-charcoal-500">
            Exit rate tertinggi: <span className="font-bold text-charcoal-800">{topExit.label}</span> ({formatPercent(topExit.pageExitRate)})
            — pertimbangkan menambah ajakan lanjut ke langkah berikutnya di halaman tersebut.
          </div>
        )}
      </div>

      {/* Operational conversion */}
      <div className="bg-white rounded-3xl border border-ivory-300 shadow-soft p-4 md:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-charcoal-900 flex items-center gap-2">
              <Receipt className="w-4 h-4 text-champagne-600" /> Konversi Operasional ({rangeDays} hari)
            </h3>
            <p className="text-[10.5px] text-charcoal-400 mt-0.5">Data nyata dari transaksi kasir dan jadwal booking.</p>
          </div>
          <button
            onClick={() => (confirmReset ? handleReset() : setConfirmReset(true))}
            className={`inline-flex items-center gap-1.5 text-[10.5px] font-bold px-3 py-1.5 rounded-xl border transition ${
              confirmReset
                ? 'bg-rose-600 text-white border-rose-600'
                : 'text-charcoal-500 border-ivory-300 hover:text-rose-600 hover:border-rose-200'
            }`}
            title="Hapus seluruh riwayat kunjungan"
          >
            <RotateCcw className="w-3 h-3" />
            {confirmReset ? 'Klik lagi untuk hapus semua' : 'Reset riwayat kunjungan'}
          </button>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          <div className="rounded-2xl border border-ivory-200 bg-ivory-50/60 p-3">
            <div className="text-[9.5px] uppercase tracking-wider text-charcoal-400 font-bold">Transaksi</div>
            <div className="mt-1 text-lg font-extrabold text-charcoal-900">{operational.transactions}</div>
            <div className="text-[9.5px] text-charcoal-400">struk dibayar</div>
          </div>
          <div className="rounded-2xl border border-ivory-200 bg-ivory-50/60 p-3">
            <div className="text-[9.5px] uppercase tracking-wider text-charcoal-400 font-bold">Pendapatan</div>
            <div className="mt-1 text-lg font-extrabold text-charcoal-900">
              Rp {Math.round(operational.revenue).toLocaleString('id-ID')}
            </div>
            <div className="text-[9.5px] text-charcoal-400">total nilai transaksi</div>
          </div>
          <div className="rounded-2xl border border-ivory-200 bg-ivory-50/60 p-3">
            <div className="text-[9.5px] uppercase tracking-wider text-charcoal-400 font-bold">Rata-rata / Struk</div>
            <div className="mt-1 text-lg font-extrabold text-charcoal-900">
              Rp {Math.round(operational.avgBasket).toLocaleString('id-ID')}
            </div>
            <div className="text-[9.5px] text-charcoal-400 flex items-center gap-1"><Wallet className="w-2.5 h-2.5" /> basket size</div>
          </div>
          <div className="rounded-2xl border border-ivory-200 bg-ivory-50/60 p-3">
            <div className="text-[9.5px] uppercase tracking-wider text-charcoal-400 font-bold">Booking → Struk</div>
            <div className="mt-1 text-lg font-extrabold text-emerald-600">{formatPercent(operational.bookingToTrx)}</div>
            <div className="text-[9.5px] text-charcoal-400">
              {operational.completed} dari {operational.bookings} booking selesai
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

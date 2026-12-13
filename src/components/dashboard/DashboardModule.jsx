import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  DollarSign,
  Users,
  CalendarCheck,
  ShoppingBag,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ArrowUpRight,
  ArrowDownLeft,
  Sparkles,
  CheckCircle,
  CheckCircle2,
  Truck,
  BookOpen,
  ArrowRight,
  Star,
  Clock,
  Lightbulb,
  Zap,
  Cake,
  Package,
  Award,
  MapPin,
  ExternalLink,
  Coins,
  Receipt,
  PieChart,
  BarChart3,
  Calendar,
  Wallet,
  Percent
} from 'lucide-react';
import { HERO_IMAGE, PROMO_IMAGES, formatIDR } from '../../data/priceList';

export const DashboardModule = () => {
  const {
    transactions,
    customers,
    appointments,
    products,
    staff,
    setActiveTab,
    convertAppointmentToPOS,
    userRole,
    currentUser,
    salonProfile,
    financialRecords
  } = useApp();

  const toLocalDateKey = (date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };
  const todayStr = toLocalDateKey(new Date());

  const todayRevenue = transactions
    .filter(t => t.date.startsWith(todayStr))
    .reduce((acc, t) => acc + t.total, 0);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const weeklyRevenue = transactions
    .filter(t => new Date(t.date) >= sevenDaysAgo)
    .reduce((acc, t) => acc + t.total, 0);

  const currentMonthStr = todayStr.slice(0, 7);
  const monthlyRevenue = transactions
    .filter(t => t.date.startsWith(currentMonthStr))
    .reduce((acc, t) => acc + t.total, 0);

  const completedAppointments = appointments.filter(a => a.status === 'completed');
  const pendingAppointments = appointments.filter(a => a.status === 'pending');
  const todayAppointments = appointments.filter(a => a.date === todayStr);
  const lowStockProducts = products.filter(p => p.currentStock <= p.minStock);

  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const monthsShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const chartDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const dStr = toLocalDateKey(d);
    const dayTotal = transactions
      .filter(t => t.date.startsWith(dStr))
      .reduce((sum, t) => sum + t.total, 0);
    return { date: dStr, label: days[d.getDay()], dayNum: d.getDate(), total: dayTotal };
  });

  // ===== Prediksi & Rekomendasi (regresi linear sederhana 7 hari) =====
  const actualWeekly = chartDays.reduce((sum, d) => sum + d.total, 0);
  const series = chartDays.map(d => d.total);
  const nDays = series.length;
  const meanX = (nDays - 1) / 2;
  const meanY = series.reduce((a, b) => a + b, 0) / nDays;

  let regNum = 0;
  let regDen = 0;
  series.forEach((y, x) => {
    regNum += (x - meanX) * (y - meanY);
    regDen += (x - meanX) ** 2;
  });
  const slope = regDen === 0 ? 0 : regNum / regDen;
  const intercept = meanY - slope * meanX;

  // Baseline dari hari-hari yang benar-benar ada transaksi (30 hari terakhir)
  const activeDayTotals = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const dStr = d.toISOString().slice(0, 10);
    const total = transactions
      .filter(t => t.date.startsWith(dStr))
      .reduce((sum, t) => sum + t.total, 0);
    if (total > 0) activeDayTotals.push(total);
  }
  const baselineDaily = activeDayTotals.length
    ? Math.round(activeDayTotals.reduce((a, b) => a + b, 0) / activeDayTotals.length)
    : 0;
  const hasTrend = activeDayTotals.length >= 4;

  const forecastDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i + 1);
    return {
      date: toLocalDateKey(d),
      label: days[d.getDay()],
      dayNum: d.getDate(),
      total: hasTrend
        ? Math.max(0, Math.round(intercept + slope * (nDays + i)))
        : baselineDaily,
      isForecast: true
    };
  });

  const chartSeries = [...chartDays, ...forecastDays];
  // Skala batang mengikuti nilai tertinggi yang sebenarnya (+12% ruang), bukan angka tetap.
  const maxChartValue = Math.max(...chartSeries.map(d => d.total), 0);
  const maxChartRevenue = maxChartValue > 0 ? maxChartValue * 1.12 : 1;
  const maxForecast = Math.max(...forecastDays.map(d => d.total), 1);
  const predictedWeekly = forecastDays.reduce((sum, d) => sum + d.total, 0);
  const predictedDaily = Math.round(predictedWeekly / 7);
  const actualDailyAvg = Math.round(actualWeekly / 7);
  const growthPct = hasTrend && actualDailyAvg > 0
    ? ((predictedDaily - actualDailyAvg) / actualDailyAvg) * 100
    : 0;
  const avgDaily = Math.round((actualWeekly + predictedWeekly) / 14);
  const monthlyProjection = Math.round(predictedDaily * 30);
  const isGrowing = growthPct > 0.5;
  const isFlat = Math.abs(growthPct) <= 0.5;

  const peakDay = chartDays.reduce((a, b) => (b.total > a.total ? b : a), chartDays[0]);
  const slowDay = chartDays.reduce((a, b) => (b.total < a.total ? b : a), chartDays[0]);

  const birthdayThisMonth = customers.filter(c => {
    if (!c.birthday) return false;
    return new Date(c.birthday).getMonth() === new Date().getMonth();
  }).length;

  const topService = (() => {
    const map = {};
    transactions.forEach(t =>
      (t.items || []).forEach(i => {
        if (i.type !== 'service') return;
        map[i.name] = (map[i.name] || 0) + i.price * i.qty;
      })
    );
    const entries = Object.entries(map).sort((a, b) => b[1] - a[1]);
    return entries.length ? { name: entries[0][0], revenue: entries[0][1] } : null;
  })();

  const trendTitle = !hasTrend
    ? `Estimasi harian ${formatIDR(predictedDaily)}`
    : isGrowing
      ? `Tren naik ${Math.abs(growthPct).toFixed(1)}% pekan depan`
      : isFlat
        ? 'Tren stabil pekan depan'
        : `Tren turun ${Math.abs(growthPct).toFixed(1)}% pekan depan`;

  const recommendations = [
    {
      icon: !hasTrend ? Sparkles : isGrowing ? TrendingUp : isFlat ? Sparkles : TrendingDown,
      title: trendTitle,
      desc: !hasTrend
        ? 'Data transaksi masih sedikit, prediksi memakai rata-rata hari aktif 30 hari terakhir.'
        : isGrowing
          ? 'Siapkan staf dan stok bahan ekstra di jam sibuk untuk menangkap lonjakan permintaan.'
          : isFlat
            ? 'Omzet cenderung stabil. Dorong upsell produk retail agar nilai transaksi naik.'
            : 'Aktifkan promo bundling dan broadcast WhatsApp untuk menahan penurunan omzet.',
      tint: !hasTrend
        ? 'from-violet-500 to-blue-400'
        : isGrowing
          ? 'from-emerald-500 to-teal-400'
          : isFlat
            ? 'from-blue-500 to-violet-400'
            : 'from-rose-500 to-orange-400',
      tab: isGrowing ? 'booking' : 'pos',
      cta: isGrowing ? 'Atur Jadwal' : 'Buka Kasir'
    },
    {
      icon: CalendarCheck,
      title: `Hari terbaik: ${peakDay.label} (${formatIDR(peakDay.total)})`,
      desc: 'Alokasikan barber/stylist senior dan stok ekstra di hari ini untuk memaksimalkan omzet.',
      tint: 'from-champagne-500 to-pink-400',
      tab: 'booking',
      cta: 'Lihat Jadwal'
    },
    {
      icon: Zap,
      title: `Genjot hari ${slowDay.label} (${formatIDR(slowDay.total)})`,
      desc: 'Omzet terendah pekan ini. Jadwalkan promo happy hour atau diskon treatment di hari tersebut.',
      tint: 'from-violet-500 to-blue-400',
      tab: 'pricelist',
      cta: 'Atur Promo'
    }
  ];

  if (lowStockProducts.length > 0) {
    recommendations.push({
      icon: Package,
      title: `${lowStockProducts.length} bahan/produk menipis`,
      desc: 'Buat purchase order sekarang agar layanan tidak terhenti saat permintaan naik.',
      tint: 'from-amber-500 to-orange-400',
      tab: 'procurement',
      cta: 'Buat PO'
    });
  }

  if (birthdayThisMonth > 0) {
    recommendations.push({
      icon: Cake,
      title: `${birthdayThisMonth} pelanggan ulang tahun bulan ini`,
      desc: 'Kirim promo diskon ulang tahun untuk mendorong kunjungan ulang pelanggan.',
      tint: 'from-pink-500 to-champagne-400',
      tab: 'crm',
      cta: 'Buka CRM'
    });
  }

  if (topService) {
    recommendations.push({
      icon: Award,
      title: `Layanan terlaris: ${topService.name}`,
      desc: `Menyumbang ${formatIDR(topService.revenue)} omzet. Buat paket bundling untuk menaikkan nilai transaksi.`,
      tint: 'from-blue-500 to-cyan-400',
      tab: 'pricelist',
      cta: 'Lihat Price List'
    });
  }


  // ===== Tracking Laba Rugi Tiap Bulan (Monthly P&L Tracking) =====
  const [selectedPnLMonth, setSelectedPnLMonth] = useState(() => {
    return toLocalDateKey(new Date()).slice(0, 7); // e.g. '2026-11'
  });

  const monthNames = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];

  const monthlyPnLData = useMemo(() => {
    const monthMap = {};

    (financialRecords || []).forEach(record => {
      if (!record.date) return;
      const monthKey = record.date.slice(0, 7); // 'YYYY-MM'
      if (!monthMap[monthKey]) {
        const [yearStr, mStr] = monthKey.split('-');
        const mIndex = parseInt(mStr, 10) - 1;
        monthMap[monthKey] = {
          monthKey,
          label: `${monthNames[mIndex] || mStr} ${yearStr}`,
          shortLabel: `${(monthNames[mIndex] || mStr).slice(0, 3)} '${yearStr.slice(-2)}`,
          year: yearStr,
          monthNumber: mIndex + 1,
          income: 0,
          expense: 0,
          categories: {},
          recordsCount: 0
        };
      }

      const amt = Number(record.amount) || 0;
      if (record.type === 'income') {
        monthMap[monthKey].income += amt;
      } else if (record.type === 'expense') {
        monthMap[monthKey].expense += amt;
        const cat = record.category || 'Lainnya';
        monthMap[monthKey].categories[cat] = (monthMap[monthKey].categories[cat] || 0) + amt;
      }
      monthMap[monthKey].recordsCount += 1;
    });

    const sortedKeys = Object.keys(monthMap).sort();
    return sortedKeys.map((key, idx) => {
      const item = monthMap[key];
      const netProfit = item.income - item.expense;
      const margin = item.income > 0 ? (netProfit / item.income) * 100 : 0;
      const expenseRatio = item.income > 0 ? (item.expense / item.income) * 100 : 0;
      
      let momGrowth = 0;
      if (idx > 0) {
        const prevMonth = monthMap[sortedKeys[idx - 1]];
        if (prevMonth && prevMonth.income > 0) {
          momGrowth = ((item.income - prevMonth.income) / prevMonth.income) * 100;
        }
      }

      return {
        ...item,
        netProfit,
        margin,
        expenseRatio,
        momGrowth
      };
    });
  }, [financialRecords]);

  // Bulan aktif yang dipilih
  const activeMonthData = useMemo(() => {
    if (!monthlyPnLData.length) return null;
    return monthlyPnLData.find(m => m.monthKey === selectedPnLMonth) || monthlyPnLData[monthlyPnLData.length - 1];
  }, [monthlyPnLData, selectedPnLMonth]);

  // Max value untuk perbandingan bar bulanan
  const maxMonthlyVal = useMemo(() => {
    if (!monthlyPnLData.length) return 1000000;
    return Math.max(...monthlyPnLData.map(m => Math.max(m.income, m.expense, Math.abs(m.netProfit))), 1000000);
  }, [monthlyPnLData]);

  const todayLabel = new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

  const kpis = [
    {
      label: 'Pendapatan Hari Ini',
      value: formatIDR(todayRevenue),
      sub: `Bulan ini ${formatIDR(monthlyRevenue)}`,
      icon: DollarSign,
      tint: 'from-champagne-500 to-pink-400',
      soft: 'bg-champagne-50 text-champagne-700',
      trend: '+12,4%',
    },
    {
      label: 'Total Pelanggan',
      value: `${customers.length} orang`,
      sub: `${customers.filter(c => c.tier === 'Gold').length} Gold · ${customers.filter(c => c.tier === 'Silver').length} Silver`,
      icon: Users,
      tint: 'from-blue-500 to-cyan-400',
      soft: 'bg-blue-50 text-blue-700',
      trend: '+6,1%',
    },
    {
      label: 'Janji Temu Hari Ini',
      value: `${todayAppointments.length} janji`,
      sub: `${completedAppointments.length} selesai · ${pendingAppointments.length} menunggu`,
      icon: CalendarCheck,
      tint: 'from-gold-500 to-champagne-400',
      soft: 'bg-violet-50 text-violet-700',
      trend: 'aktif',
    },
    {
      label: 'Status Inventaris',
      value: lowStockProducts.length > 0 ? `${lowStockProducts.length} menipis` : 'Aman',
      sub: `${products.length} SKU produk & bahan`,
      icon: AlertTriangle,
      tint: lowStockProducts.length > 0 ? 'from-rose-500 to-orange-400' : 'from-emerald-500 to-teal-400',
      soft: lowStockProducts.length > 0 ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-600',
      trend: 'real-time',
    },
  ];

  const quickActions = [
    { id: 'pos', label: 'Transaksi', desc: 'Kasir Tunai & QRIS', icon: ShoppingBag, tint: 'from-champagne-500 to-pink-400' },
    { id: 'booking', label: 'Booking', desc: 'Jadwal & reservasi', icon: CalendarCheck, tint: 'from-gold-500 to-violet-400' },
    { id: 'pricelist', label: 'Price List', desc: 'Buku menu layanan', icon: BookOpen, tint: 'from-blue-500 to-cyan-400' },
    { id: 'crm', label: 'Pelanggan', desc: 'CRM & riwayat', icon: Users, tint: 'from-violet-500 to-champagne-400' },
  ];

  const promos = [
    { img: PROMO_IMAGES.hairSpa, tag: 'Hair Spa', title: 'Creambath + Massage', desc: 'Relaksasi 60 menit dengan vitamin rambut', price: 100000, tone: 'from-champagne-600/85' },
    { img: PROMO_IMAGES.coloring, tag: 'Coloring', title: 'Semir Warna Baru', desc: 'Konsultasi warna gratis oleh colorist', price: 250000, tone: 'from-gold-600/85' },
    { img: PROMO_IMAGES.barber, tag: 'Barber', title: 'Fade & Hot Towel', desc: 'Gentlemen grooming lengkap', price: 85000, tone: 'from-blue-700/85' },
  ];

  // Alur integrasi lintas modul (disaring sesuai hak akses)
  const integrationSteps = [
    { id: 'pos', label: 'POS / ERP', roles: ['owner', 'admin'] },
    { id: 'crm', label: 'CRM & Poin', roles: ['owner', 'admin'] },
    { id: 'inventory', label: 'Stok FIFO', roles: ['owner', 'admin'] },
    { id: 'scm', label: 'Gudang SCM', roles: ['owner', 'admin'] },
    { id: 'finance', label: 'Keuangan', roles: ['owner'] }
  ].filter(step => step.roles.includes(userRole));

  return (
    <div className="space-y-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[2rem] shadow-luxury">
        <img src={HERO_IMAGE} alt="PU Salon" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-charcoal-950/90 via-charcoal-900/70 to-champagne-800/35" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_10%,rgba(236,76,135,.35),transparent_45%),radial-gradient(circle_at_30%_100%,rgba(79,140,255,.28),transparent_45%)]" />

        <div className="relative z-10 p-7 md:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 text-white max-w-xl">
            <span className="chip bg-white/15 border border-white/20 text-champagne-100 backdrop-blur">
              <Sparkles className="w-3.5 h-3.5" /> {todayLabel} · {salonProfile.tagline}
            </span>
            <h2 className="font-display text-2xl md:text-3xl xl:text-4xl font-extrabold leading-tight">
              Selamat Datang di <span className="bg-gradient-to-r from-champagne-200 via-gold-300 to-blue-200 bg-clip-text text-transparent">{salonProfile.name || 'PU Salon'}</span> ✨
            </h2>
            <p className="text-xs md:text-sm text-white/75 leading-relaxed max-w-lg">
              Semua kebutuhan operasional kasir, reservasi jadwal, stok gudang, dan pemantauan laba rugi bulanan dalam satu sistem terpadu.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0 relative z-10">
            <button onClick={() => setActiveTab('booking')} className="btn-brand px-5 py-3 whitespace-nowrap">
              <CalendarCheck className="w-4 h-4" /> Jadwal Hari Ini
            </button>
            {userRole !== 'staff' && (
              <button onClick={() => setActiveTab('pos')} className="btn-ghost bg-white/10 text-white border-white/25 hover:bg-white/20 hover:text-white px-5 py-3 whitespace-nowrap">
                <ShoppingBag className="w-4 h-4" /> Buka Kasir
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Lokasi salon */}
      <section className="surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-champagne-50 text-champagne-700 flex items-center justify-center shrink-0">
            <MapPin className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-charcoal-900">Lokasi PU Salon &amp; Barbershop · Semarang</div>
            <p className="text-[11px] text-charcoal-500 mt-0.5">{salonProfile.address}</p>
            <p className="text-[10px] text-charcoal-400 mt-0.5">{salonProfile.operatingHours?.monday?.label} · {salonProfile.operatingHours?.regular?.label}</p>
          </div>
        </div>
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(salonProfile.address)}`} target="_blank" rel="noopener noreferrer" className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-charcoal-900 text-white text-[10px] font-bold hover:bg-charcoal-700">
          Buka Google Maps <ExternalLink className="w-3 h-3" />
        </a>
      </section>

      {/* KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className="surface p-5 hover:shadow-luxury transition-shadow duration-300 group">
            <div className="flex items-start justify-between">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-charcoal-400">{k.label}</span>
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${k.soft} group-hover:scale-105 transition-transform`}>
                <k.icon className="w-5 h-5" />
              </div>
            </div>
            <div className="mt-3 font-display text-2xl font-extrabold text-charcoal-900 leading-none">{k.value}</div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10px] text-charcoal-500 truncate">{k.sub}</span>
              <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                <TrendingUp className="w-3 h-3" /> {k.trend}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {quickActions.map(a => (
          <button
            key={a.id}
            onClick={() => setActiveTab(a.id)}
            className="surface p-4 flex items-center gap-3 text-left hover:-translate-y-0.5 hover:shadow-luxury transition-all duration-300 group"
          >
            <div className={`w-11 h-11 rounded-2xl bg-gradient-to-tr ${a.tint} text-white flex items-center justify-center shadow-glow-pink/40 shrink-0`}>
              <a.icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-charcoal-800 group-hover:text-champagne-700 transition-colors truncate">{a.label}</div>
              <div className="text-[10px] text-charcoal-400 truncate">{a.desc}</div>
            </div>
            <ArrowRight className="w-4 h-4 text-charcoal-300 ml-auto shrink-0 group-hover:text-champagne-500 group-hover:translate-x-0.5 transition" />
          </button>
        ))}
      </div>

      {/* Alur Integrasi Otomatis: POS/ERP -> CRM -> Stok -> SCM -> Keuangan */}
      <div className="surface p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 shrink-0 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Zap className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-charcoal-900">Alur Integrasi Otomatis</div>
            <div className="text-[10px] text-charcoal-500">
              Satu transaksi kasir langsung memperbarui poin CRM, stok gudang, dan pembukuan.
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {integrationSteps.map((step, idx) => (
            <React.Fragment key={step.id}>
              {idx > 0 && <ArrowRight className="w-3 h-3 text-charcoal-300 shrink-0" />}
              <button
                onClick={() => setActiveTab(step.id)}
                className="px-2.5 py-1.5 rounded-xl bg-white/80 hover:bg-champagne-50 border border-ivory-200 hover:border-champagne-300 text-[10px] font-bold text-charcoal-700 transition-colors"
              >
                {step.label}
              </button>
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* ===== TRACKING LABA RUGI TIAP BULAN ===== */}
      <section className="surface p-6 space-y-6 border border-ivory-300/80 shadow-luxury">
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-ivory-200">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-champagne-500 via-gold-500 to-amber-500 text-white flex items-center justify-center shadow-glow-pink/40 shrink-0">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-lg md:text-xl font-extrabold text-charcoal-900">
                  Tracking Laba Rugi Tiap Bulan
                </h3>
                <span className="chip bg-champagne-50 text-champagne-800 border border-champagne-200 font-bold">
                  <Coins className="w-3.5 h-3.5 text-champagne-600" /> Executive P&amp;L
                </span>
                {activeMonthData && (
                  <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">
                    Periode: {activeMonthData.label}
                  </span>
                )}
              </div>
              <p className="text-xs text-charcoal-500 mt-1">
                Pantau real-time omzet pemasukan, realisasi beban operasional, dan laba bersih bulanan untuk keputusan bisnis salon.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Month Selector Dropdown / Pills */}
            <div className="relative">
              <select
                value={selectedPnLMonth}
                onChange={(e) => setSelectedPnLMonth(e.target.value)}
                className="input-field text-xs font-bold py-2 px-3 pr-8 rounded-xl bg-ivory-50 border-ivory-200 cursor-pointer"
              >
                {monthlyPnLData.map(m => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.label} {m.monthKey === currentMonthStr ? '(Bulan Ini)' : ''}
                  </option>
                ))}
              </select>
            </div>

            {userRole === 'owner' && (
              <button
                onClick={() => setActiveTab('finance')}
                className="btn-brand text-xs px-3.5 py-2 whitespace-nowrap shadow-sm hover:shadow transition"
              >
                <Receipt className="w-3.5 h-3.5" /> Pembukuan Detail
              </button>
            )}
          </div>
        </div>

        {/* 4 Primary Highlight Cards for Active Month */}
        {activeMonthData && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* 1. Total Pemasukan */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-50/60 to-white border border-emerald-200/80 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                  Total Pemasukan (Omzet)
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <ArrowUpRight className="w-4 h-4" />
                </div>
              </div>
              <div className="font-display text-xl md:text-2xl font-extrabold text-charcoal-900 mt-2">
                {formatIDR(activeMonthData.income)}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-charcoal-500">{activeMonthData.recordsCount} transaksi / jurnal</span>
                {activeMonthData.momGrowth !== 0 && (
                  <span className={`chip text-[10px] py-0.5 px-2 ${activeMonthData.momGrowth >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                    {activeMonthData.momGrowth >= 0 ? '+' : ''}{activeMonthData.momGrowth.toFixed(1)}% MoM
                  </span>
                )}
              </div>
            </div>

            {/* 2. Total Pengeluaran */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-rose-50/60 to-white border border-rose-200/80 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-800">
                  Total Beban Pengeluaran
                </span>
                <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center">
                  <ArrowDownLeft className="w-4 h-4" />
                </div>
              </div>
              <div className="font-display text-xl md:text-2xl font-extrabold text-charcoal-900 mt-2">
                {formatIDR(activeMonthData.expense)}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-charcoal-500">Rasio beban:</span>
                <span className="font-bold text-rose-700">
                  {activeMonthData.expenseRatio.toFixed(1)}% dari omzet
                </span>
              </div>
            </div>

            {/* 3. Laba Bersih */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-champagne-50/80 via-white to-gold-50/40 border border-champagne-300 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-[11px] md:text-xs font-extrabold uppercase tracking-wide text-champagne-900">
                  Laba Bersih (Net Profit)
                </span>
                <div className="w-8 h-8 rounded-xl bg-champagne-100 text-champagne-700 flex items-center justify-center">
                  <Coins className="w-4 h-4" />
                </div>
              </div>
              <div className={`font-display text-xl md:text-2xl font-extrabold mt-2 ${activeMonthData.netProfit >= 0 ? 'text-charcoal-900' : 'text-rose-600'}`}>
                {activeMonthData.netProfit >= 0 ? '+' : ''}{formatIDR(activeMonthData.netProfit)}
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-charcoal-500">Hasil Keuangan:</span>
                <span className={`chip text-[10px] py-0.5 px-2 font-bold ${activeMonthData.netProfit >= 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-700'}`}>
                  {activeMonthData.netProfit >= 0 ? '✓ Untung Bersih' : '⚠ Defisit'}
                </span>
              </div>
            </div>

            {/* 4. Margin Laba Bersih */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-50/60 to-white border border-violet-200/80 shadow-soft">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-wider text-violet-800">
                  Margin Laba (Profit Margin)
                </span>
                <div className="w-8 h-8 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
                  <Percent className="w-4 h-4" />
                </div>
              </div>
              <div className="font-display text-xl md:text-2xl font-extrabold text-charcoal-900 mt-2">
                {activeMonthData.margin.toFixed(1)}%
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px]">
                <span className="text-charcoal-500">Evaluasi Efisiensi:</span>
                <span className="font-bold text-violet-700">
                  {activeMonthData.margin >= 50 ? 'Sangat Sehat' : activeMonthData.margin >= 25 ? 'Sehat' : 'Perlu Evaluasi'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Multi-Month Visual Bar Chart Comparison */}
        <div className="p-5 rounded-2xl bg-ivory-50/70 border border-ivory-200">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div>
              <h4 className="font-display text-sm font-bold text-charcoal-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-champagne-600" />
                Grafik Perbandingan Finansial Antar Bulan
              </h4>
              <p className="text-[11px] text-charcoal-500 mt-0.5">
                Klik pada kartu bulan untuk melihat rincian keuangan periode tersebut.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-charcoal-700">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Pemasukan
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Pengeluaran
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-gold-500" /> Laba Bersih
              </span>
            </div>
          </div>

          {/* Bar Chart Container */}
          <div className="h-56 flex items-end gap-3 sm:gap-6 pt-4 pb-2 px-2 border-b border-ivory-200 overflow-x-auto scroll-thin">
            {monthlyPnLData.map(m => {
              const isSelected = m.monthKey === selectedPnLMonth;
              const incomeHeight = maxMonthlyVal > 0 ? Math.max(8, (m.income / maxMonthlyVal) * 100) : 8;
              const expenseHeight = maxMonthlyVal > 0 ? Math.max(8, (m.expense / maxMonthlyVal) * 100) : 8;
              const profitHeight = maxMonthlyVal > 0 ? Math.max(8, (Math.max(0, m.netProfit) / maxMonthlyVal) * 100) : 8;

              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => setSelectedPnLMonth(m.monthKey)}
                  className={`flex-1 min-w-[70px] sm:min-w-[90px] h-full flex flex-col items-center justify-end group transition-all rounded-xl p-1.5 ${
                    isSelected ? 'bg-champagne-100/60 ring-2 ring-champagne-400 shadow-sm' : 'hover:bg-ivory-100/60'
                  }`}
                >
                  {/* Tooltip on hover */}
                  <div className="mb-2 opacity-0 group-hover:opacity-100 transition-opacity bg-charcoal-900 text-white text-[9px] font-bold py-1 px-2 rounded-lg pointer-events-none whitespace-nowrap shadow-lg z-20">
                    Laba: {formatIDR(m.netProfit)} ({m.margin.toFixed(0)}%)
                  </div>

                  {/* 3 Comparative Bars Side-by-Side */}
                  <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-36">
                    {/* Income */}
                    <div className="w-1/3 flex flex-col items-center h-full justify-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all group-hover:brightness-110"
                        style={{ height: `${incomeHeight}%` }}
                        title={`Pemasukan: ${formatIDR(m.income)}`}
                      />
                    </div>
                    {/* Expense */}
                    <div className="w-1/3 flex flex-col items-center h-full justify-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-rose-600 to-rose-400 transition-all group-hover:brightness-110"
                        style={{ height: `${expenseHeight}%` }}
                        title={`Pengeluaran: ${formatIDR(m.expense)}`}
                      />
                    </div>
                    {/* Net Profit */}
                    <div className="w-1/3 flex flex-col items-center h-full justify-end">
                      <div
                        className="w-full rounded-t-md bg-gradient-to-t from-gold-600 to-champagne-400 transition-all group-hover:brightness-110"
                        style={{ height: `${profitHeight}%` }}
                        title={`Laba Bersih: ${formatIDR(m.netProfit)}`}
                      />
                    </div>
                  </div>

                  <span className={`text-[10px] font-bold mt-2 truncate ${isSelected ? 'text-champagne-800' : 'text-charcoal-600'}`}>
                    {m.shortLabel}
                  </span>
                  <span className="text-[9px] text-charcoal-400 font-medium">
                    {m.monthKey === currentMonthStr ? 'Bulan Ini' : ''}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Split Grid: Monthly Table & Category Expense Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Table (2 cols) */}
          <div className="lg:col-span-2 overflow-x-auto scroll-thin">
            <div className="text-xs font-bold text-charcoal-800 mb-2.5 flex items-center justify-between">
              <span>Rekapitulasi Laba Rugi Tiap Periode</span>
              <span className="text-[10px] text-charcoal-400 font-normal">Diperbarui real-time</span>
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-ivory-200 text-[11px] font-extrabold uppercase tracking-wider text-charcoal-600">
                  <th className="py-2.5 px-3">Periode</th>
                  <th className="py-2.5 px-3 text-right">Pemasukan</th>
                  <th className="py-2.5 px-3 text-right">Pengeluaran</th>
                  <th className="py-2.5 px-3 text-right">Laba Bersih</th>
                  <th className="py-2.5 px-3 text-center">Margin</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {monthlyPnLData.slice().reverse().map(m => {
                  const isSelected = m.monthKey === selectedPnLMonth;
                  return (
                    <tr
                      key={m.monthKey}
                      onClick={() => setSelectedPnLMonth(m.monthKey)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-champagne-50/80 font-semibold' : 'hover:bg-ivory-50/60'
                      }`}
                    >
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-charcoal-900">{m.label}</span>
                          {m.monthKey === currentMonthStr && (
                            <span className="chip bg-blue-50 text-blue-700 text-[8px] py-0 px-1.5">Kini</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-emerald-700">
                        {formatIDR(m.income)}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-rose-600">
                        {formatIDR(m.expense)}
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-charcoal-900">
                        {m.netProfit >= 0 ? '+' : ''}{formatIDR(m.netProfit)}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <div className="w-12 h-1.5 bg-ivory-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-champagne-500 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, m.margin))}%` }}
                            />
                          </div>
                          <span className="text-[10px] text-charcoal-600">{m.margin.toFixed(0)}%</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span className={`chip text-[9px] py-0.5 px-2 ${m.netProfit >= 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-600 border border-rose-200'}`}>
                          {m.netProfit >= 0 ? 'Untung' : 'Rugi'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Expense Breakdown by Category for Selected Month (1 col) */}
          <div className="p-4 rounded-2xl bg-ivory-50/60 border border-ivory-200 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <h5 className="font-display text-xs font-bold text-charcoal-900 flex items-center gap-1.5">
                  <PieChart className="w-3.5 h-3.5 text-champagne-600" />
                  Alokasi Beban: {activeMonthData ? activeMonthData.shortLabel : ''}
                </h5>
                <span className="text-[10px] text-charcoal-500">
                  Total: {formatIDR(activeMonthData ? activeMonthData.expense : 0)}
                </span>
              </div>

              {activeMonthData && Object.keys(activeMonthData.categories).length > 0 ? (
                <div className="space-y-3">
                  {Object.entries(activeMonthData.categories).map(([catName, catAmount]) => {
                    const pct = activeMonthData.expense > 0 ? (catAmount / activeMonthData.expense) * 100 : 0;
                    return (
                      <div key={catName} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-medium text-charcoal-700 truncate max-w-[150px]">{catName}</span>
                          <span className="font-bold text-charcoal-900">{formatIDR(catAmount)}</span>
                        </div>
                        <div className="w-full h-1.5 bg-ivory-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-rose-400 to-amber-500 rounded-full"
                            style={{ width: `${Math.min(100, Math.max(3, pct))}%` }}
                          />
                        </div>
                        <div className="text-[9px] text-charcoal-400 text-right">{pct.toFixed(1)}% dari total beban</div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-charcoal-400">
                  Tidak ada catatan pengeluaran pada bulan ini.
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-emerald-50/80 border border-emerald-200 px-3.5 py-2.5">
              <span className="text-xs font-extrabold text-charcoal-700">
                Laba Bersih {activeMonthData ? activeMonthData.shortLabel : ''}:
              </span>
              <span className="font-display font-extrabold text-emerald-800 text-sm">
                {activeMonthData ? formatIDR(activeMonthData.netProfit) : 'Rp 0'}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Chart + schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 space-y-5">
          <div className="surface p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-6">
              <div>
                <h3 className="font-display text-base font-bold text-charcoal-900 flex items-center gap-2">
                  Tren &amp; Prediksi Pendapatan
                  <span className="chip bg-violet-50 text-violet-700 border border-violet-200">
                    <Sparkles className="w-3 h-3" /> Insight
                  </span>
                </h3>
                <p className="text-[11px] text-charcoal-400 mt-0.5">7 hari terakhir (aktual) + 7 hari ke depan (prediksi)</p>
              </div>
              <div className="text-right">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-charcoal-400">Aktual 7 hari</div>
                <div className="font-display text-sm font-bold gradient-text">{formatIDR(actualWeekly)}</div>
                <div className="text-[10px] text-charcoal-400 mt-0.5">Prediksi pekan depan {formatIDR(predictedWeekly)}</div>
              </div>
            </div>

            <div className="h-60 flex items-end gap-1.5 border-b border-ivory-200 px-1 pb-1">
              {chartSeries.map((item, idx) => {
                const heightPercent = item.total > 0
                  ? Math.min(100, Math.max(4, (item.total / maxChartRevenue) * 100))
                  : 0;
                const isToday = idx === 6;
                const isForecast = !!item.isForecast;
                const isFirstForecast = idx === 7;
                return (
                  <div
                    key={`${item.date}-${idx}`}
                    className={`flex-1 h-full flex flex-col items-center gap-1.5 group relative ${isFirstForecast ? 'ml-1.5 pl-1.5 border-l border-dashed border-violet-300' : ''}`}
                  >
                    <div className="absolute -top-9 opacity-0 group-hover:opacity-100 transition-opacity bg-charcoal-900 text-white text-[10px] font-bold py-1 px-2 rounded-lg pointer-events-none whitespace-nowrap shadow-lg z-20">
                      {isForecast ? 'Prediksi · ' : ''}{formatIDR(item.total)}
                    </div>
                    <div className={`w-full flex-1 min-h-0 flex items-end rounded-t-xl overflow-hidden ${isForecast ? 'bg-violet-50' : 'bg-ivory-100'}`}>
                      <div
                        className={`w-full rounded-t-xl transition-all duration-500 group-hover:brightness-110 ${
                          isToday
                            ? 'bg-gradient-to-t from-champagne-500 to-gold-400 shadow-glow-pink'
                            : isForecast
                              ? 'bg-gradient-to-t from-violet-400/55 to-blue-300/45'
                              : 'bg-gradient-to-t from-violet-400/80 to-blue-300/70'
                        }`}
                        style={{ height: `${heightPercent}%` }}
                      />
                    </div>
                    <span className={`text-[9px] font-semibold ${isToday ? 'text-champagne-700' : isForecast ? 'text-violet-500' : 'text-charcoal-400'}`}>
                      {item.label}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-charcoal-400 pt-3">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-champagne-500 to-gold-400" /> Hari ini</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-gradient-to-tr from-violet-400 to-blue-300" /> Hari sebelumnya</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-violet-200 border border-dashed border-violet-400" /> Prediksi</span>
            </div>

          </div>

          {/* Prediksi & Rekomendasi — dua panel terpisah namun berdampingan */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
            {/* Panel 1: Prediksi */}
            <div className="surface p-6">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-charcoal-900 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-xl bg-gradient-to-tr from-violet-500 to-blue-400 text-white flex items-center justify-center shadow-glow-violet">
                      <BarChart3 className="w-4 h-4" />
                    </span>
                    Prediksi
                  </h3>
                  <p className="text-[11px] text-charcoal-400 mt-1">
                    Estimasi omzet 7 hari ke depan dari tren saat ini.
                  </p>
                </div>
                <span className={`chip shrink-0 border ${isFlat ? 'bg-violet-50 text-violet-700 border-violet-200' : isGrowing ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-rose-50 text-rose-600 border-rose-200'}`}>
                  {isFlat ? <Sparkles className="w-3.5 h-3.5" /> : isGrowing ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
                  {isFlat ? 'Stabil' : `${growthPct >= 0 ? '+' : ''}${growthPct.toFixed(1)}%`}
                </span>
              </div>

              <div className="rounded-2xl border border-ivory-300/80 overflow-hidden">
                <div className="grid grid-cols-[1fr_auto] gap-3 px-4 py-2 bg-ivory-100/70 text-[9px] font-bold uppercase tracking-wider text-charcoal-400">
                  <span>Metrik</span>
                  <span className="text-right">Nilai</span>
                </div>
                <div className="divide-y divide-ivory-200 text-xs">
                  <div className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 items-center">
                    <span className="text-charcoal-600">Prediksi 7 Hari</span>
                    <span className="font-display font-bold text-charcoal-900">{formatIDR(predictedWeekly)}</span>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 items-center">
                    <span className="text-charcoal-600">Rata-rata Harian</span>
                    <span className="font-display font-bold text-charcoal-900">{formatIDR(avgDaily)}</span>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-3 px-4 py-3 items-center bg-gradient-to-r from-violet-50/70 to-blue-50/50">
                    <span className="font-semibold text-charcoal-700">Proyeksi 30 Hari</span>
                    <span className="font-display font-extrabold gradient-text">{formatIDR(monthlyProjection)}</span>
                  </div>
                </div>
              </div>

              {/* Rincian prediksi per hari */}
              <div className="mt-3 rounded-2xl border border-ivory-300/80 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 bg-gradient-to-r from-violet-50 to-blue-50/60">
                  <span className="text-[9px] font-bold uppercase tracking-wider text-violet-700">Rincian Prediksi 7 Hari</span>
                  <span className="text-[9px] font-bold uppercase tracking-wider text-charcoal-400">Estimasi</span>
                </div>
                <div className="divide-y divide-ivory-200">
                  {forecastDays.map((d) => {
                    const dt = new Date(`${d.date}T00:00:00`);
                    const dateLabel = `${d.label}, ${dt.getDate()} ${monthsShort[dt.getMonth()]}`;
                    const barPct = Math.min(100, Math.max(4, (d.total / maxForecast) * 100));
                    return (
                      <div key={d.date} className="px-4 py-2">
                        <div className="flex items-center justify-between gap-3 text-[11px]">
                          <span className="text-charcoal-500 font-medium">{dateLabel}</span>
                          <span className="font-display font-bold text-charcoal-900">{formatIDR(d.total)}</span>
                        </div>
                        <div className="mt-1 h-1.5 rounded-full bg-ivory-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-violet-400 to-blue-400 transition-all duration-500"
                            style={{ width: `${barPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between px-4 py-2.5 border-t border-ivory-200 bg-gradient-to-r from-violet-50/70 to-blue-50/50">
                  <span className="text-[11px] font-bold text-charcoal-700">Total 7 Hari</span>
                  <span className="font-display font-extrabold gradient-text">{formatIDR(predictedWeekly)}</span>
                </div>
              </div>

              <p className="text-[10px] text-charcoal-400 mt-3 leading-relaxed">
                {!hasTrend
                  ? 'Data transaksi masih sedikit — prediksi memakai rata-rata hari aktif 30 hari terakhir.'
                  : 'Dihitung otomatis dari tren 7 hari terakhir menggunakan regresi linear sederhana.'}
              </p>
            </div>

            {/* Panel 2: Rekomendasi */}
            <div className="surface p-6">
              <div className="flex items-start justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-display text-base font-bold text-charcoal-900 flex items-center gap-2">
                    <span className="w-7 h-7 rounded-xl bg-gradient-to-tr from-champagne-500 to-gold-400 text-charcoal-900 flex items-center justify-center shadow-glow-pink">
                      <Lightbulb className="w-4 h-4" />
                    </span>
                    Rekomendasi
                  </h3>
                  <p className="text-[11px] text-charcoal-400 mt-1">
                    Langkah yang bisa dilakukan berdasarkan kondisi saat ini.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-ivory-300/80 overflow-hidden divide-y divide-ivory-200">
                {recommendations.slice(0, 4).map((rec, i) => {
                  const Icon = rec.icon;
                  return (
                    <div key={i} className="px-4 py-3 flex items-start gap-3 hover:bg-ivory-50/70 transition-colors">
                      <div className={`w-8 h-8 rounded-xl bg-gradient-to-tr ${rec.tint} text-white flex items-center justify-center shrink-0`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] font-bold text-charcoal-900 leading-snug">{rec.title}</div>
                        <p className="text-[10px] text-charcoal-500 leading-relaxed mt-0.5">{rec.desc}</p>
                        <button
                          onClick={() => setActiveTab(rec.tab)}
                          className="mt-1.5 text-[10px] font-bold text-champagne-700 hover:text-champagne-800 inline-flex items-center gap-1"
                        >
                          {rec.cta} <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Recent transactions */}
          <div className="surface p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-charcoal-900">Transaksi Terkini</h3>
                <p className="text-[11px] text-charcoal-400 mt-0.5">Pembayaran Tunai & QRIS yang selesai</p>
              </div>
              {userRole !== 'staff' && (
                <button onClick={() => setActiveTab('pos')} className="text-[11px] font-bold text-champagne-700 hover:text-champagne-800 flex items-center gap-1">
                  Kasir <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="divide-y divide-ivory-200">
              {transactions.slice(0, 4).map(trx => (
                <div key={trx.id} className="py-3 flex items-center justify-between gap-3 hover:bg-ivory-50/70 px-2 rounded-xl transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-[9px] shrink-0 ${
                      trx.paymentMethod === 'qris' ? 'bg-violet-100 text-violet-700' : 'bg-emerald-100 text-emerald-700'
                    }`}>
                      {trx.paymentMethod.toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-charcoal-900 flex items-center gap-2 truncate">
                        {trx.customerName}
                        <span className="text-[9px] text-charcoal-400 font-normal">#{trx.invoiceNo}</span>
                      </div>
                      <div className="text-[10px] text-charcoal-500 truncate">
                        {trx.items.map(i => i.name).join(', ')}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-charcoal-900">{formatIDR(trx.total)}</div>
                    <span className="inline-block px-2 py-0.5 rounded-full text-[8px] font-bold bg-emerald-50 text-emerald-700">Lunas</span>
                  </div>
                </div>
              ))}
              {transactions.length === 0 && (
                <div className="py-8 text-center text-xs text-charcoal-400">Belum ada transaksi.</div>
              )}
            </div>
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-5">
          <div className="surface p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="font-display text-base font-bold text-charcoal-900">Jadwal Hari Ini</h3>
                <p className="text-[11px] text-charcoal-400 mt-0.5">{todayAppointments.length} janji temu</p>
              </div>
              <button onClick={() => setActiveTab('booking')} className="text-[11px] font-bold text-champagne-700">Semua</button>
            </div>

            <div className="space-y-2.5 max-h-[330px] overflow-y-auto scroll-thin pr-1">
              {todayAppointments.length === 0 ? (
                <div className="text-center py-8 text-xs text-charcoal-400">
                  <Clock className="w-6 h-6 mx-auto mb-2 text-charcoal-300" />
                  Tidak ada janji temu hari ini.
                </div>
              ) : (
                todayAppointments.map(apt => (
                  <div key={apt.id} className="p-3 rounded-2xl bg-ivory-50/80 border border-ivory-200 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-charcoal-900">{apt.startTime} — {apt.endTime}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[8px] font-bold uppercase ${
                        apt.status === 'completed' ? 'bg-emerald-100 text-emerald-700'
                          : apt.status === 'in_progress' ? 'bg-blue-100 text-blue-700 animate-pulse'
                            : apt.status === 'confirmed' ? 'bg-violet-100 text-violet-700' : 'bg-amber-100 text-amber-700'
                      }`}>
                        {apt.status.replace('_', ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] font-semibold text-charcoal-800">{apt.customerName}</div>
                    <div className="text-[10px] text-charcoal-500 truncate">
                      {apt.serviceNames.join(', ')} · {apt.staffName}
                    </div>
                    {userRole !== 'staff' && apt.status !== 'completed' && (
                      <button
                        onClick={() => convertAppointmentToPOS(apt)}
                        className="w-full mt-1 py-1.5 rounded-xl bg-gradient-to-r from-champagne-500 to-gold-500 text-white font-bold text-[10px] hover:opacity-90 transition flex items-center justify-center gap-1.5"
                      >
                        <ShoppingBag className="w-3 h-3" /> Proses ke Kasir
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Staff */}
          <div className="surface p-6">
            <h3 className="font-display text-base font-bold text-charcoal-900 mb-4">Performa Staf</h3>
            <div className="space-y-2.5">
              {staff.map(s => (
                <div key={s.id} className="flex items-center justify-between p-2.5 rounded-2xl bg-ivory-50 border border-ivory-200/80">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img src={s.avatar} alt={s.name} className="w-9 h-9 rounded-xl object-cover ring-2 ring-champagne-200" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-charcoal-900 truncate">{s.name}</div>
                      <div className="text-[9px] text-charcoal-400 truncate">{s.role}</div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] font-bold text-champagne-700">{s.todayServed} selesai</div>
                    <div className="text-[9px] text-emerald-600 font-semibold flex items-center gap-0.5 justify-end">
                      <Star className="w-2.5 h-2.5 fill-emerald-500" /> {s.rating}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Promo gallery */}
      <div className="surface p-6">
        <div className="flex items-end justify-between gap-3 mb-4">
          <div>
            <span className="chip bg-champagne-50 text-champagne-700 border border-champagne-200">
              <Sparkles className="w-3.5 h-3.5" /> Menu Favorit
            </span>
            <h3 className="font-display text-lg font-bold text-charcoal-900 mt-2">Layanan Paling Dicari</h3>
            <p className="text-[11px] text-charcoal-500">Tampilkan ke pelanggan untuk meningkatkan engagement & repeat order.</p>
          </div>
          <button onClick={() => setActiveTab('pricelist')} className="btn-ghost shrink-0">
            <BookOpen className="w-4 h-4" /> Price List
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {promos.map(p => (
            <button
              key={p.title}
              onClick={() => setActiveTab('pricelist')}
              className="relative overflow-hidden rounded-3xl text-left group h-44"
            >
              <img src={p.img} alt={p.title} loading="lazy" className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" />
              <div className={`absolute inset-0 bg-gradient-to-t ${p.tone} via-charcoal-900/30 to-transparent`} />
              <div className="absolute inset-0 p-4 flex flex-col justify-end text-white">
                <span className="chip bg-white/20 border border-white/25 text-white self-start mb-1.5">{p.tag}</span>
                <div className="font-display text-sm font-bold leading-tight">{p.title}</div>
                <div className="text-[10px] text-white/75">{p.desc}</div>
                <div className="mt-1.5 text-xs font-bold text-champagne-200">Mulai {formatIDR(p.price)}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Low stock */}
      {lowStockProducts.length > 0 && (
        <div className="rounded-3xl bg-amber-50/80 border border-amber-200 p-5 shadow-soft">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-amber-900 font-display font-bold text-sm">
              <AlertTriangle className="w-4 h-4 text-amber-600" /> Peringatan Stok Menipis
            </div>
            <span className="chip bg-amber-200 text-amber-900">{lowStockProducts.length} item</span>
          </div>
          <p className="text-[11px] text-amber-800 mb-3">Stok di bawah batas minimum — buat pesanan ke pemasok agar operasional tetap lancar.</p>
          <div className="grid sm:grid-cols-2 gap-2">
            {lowStockProducts.map(prod => (
              <div key={prod.id} className="flex items-center justify-between bg-white/85 p-2.5 rounded-xl text-xs border border-amber-100">
                <span className="font-medium text-charcoal-800 truncate">{prod.name}</span>
                <span className="font-bold text-rose-600 text-[10px] shrink-0">sisa {prod.currentStock} {prod.unit}</span>
              </div>
            ))}
          </div>
          <button onClick={() => setActiveTab('procurement')} className="mt-3 btn-brand">
            <Truck className="w-3.5 h-3.5" /> Buat Purchase Order
          </button>
        </div>
      )}
    </div>
  );
};

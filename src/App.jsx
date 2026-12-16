import React, { useEffect, useRef, useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { AuthModule } from './components/auth/AuthModule';
import { DashboardModule } from './components/dashboard/DashboardModule';
import { BookingModule } from './components/booking/BookingModule';
import { PriceListModule } from './components/pricelist/PriceListModule';
import { POSModule } from './components/pos/POSModule';
import { InventoryModule } from './components/inventory/InventoryModule';
import { CRMModule } from './components/crm/CRMModule';
import { FinanceModule } from './components/finance/FinanceModule';
import { ProcurementModule } from './components/procurement/ProcurementModule';
import { SCMModule } from './components/scm/SCMModule';
import { UserManagementModule } from './components/users/UserManagementModule';
import { PayrollModule } from './components/payroll/PayrollModule';
import { AnalyticsModule } from './components/analytics/AnalyticsModule';
import { CommandPalette } from './components/layout/CommandPalette';
import { ReceiptModal } from './components/common/ReceiptModal';
import { LoadingScreen } from './components/common/LoadingScreen';
import { canRoleAccessTab } from './utils/authSecurity';
import { recordVisit } from './utils/visitAnalytics';
import { CheckCircle2, AlertCircle, Info, ShieldAlert, Eye, BookOpen, CalendarDays, Users, ArrowRight } from 'lucide-react';

const formatDemoCurrency = (amount) => new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0
}).format(amount);

const DemoDashboard = () => {
  const { transactions, appointments, customers, services, setActiveTab } = useApp();
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const todayRevenue = transactions
    .filter((transaction) => transaction.date.startsWith(today))
    .reduce((sum, transaction) => sum + transaction.total, 0);
  const stats = [
    { label: 'Transaksi simulasi', value: transactions.length, icon: BookOpen },
    { label: 'Booking hari ini', value: appointments.length, icon: CalendarDays },
    { label: 'Pelanggan contoh', value: customers.length, icon: Users },
    { label: 'Omzet hari ini (simulasi)', value: formatDemoCurrency(todayRevenue), icon: Eye }
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-br from-charcoal-900 to-charcoal-700 p-7 md:p-9 text-white">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-champagne-200">Demo sistem salon</span>
        <h2 className="mt-2 font-display text-2xl md:text-3xl font-bold">Jelajahi alur PU Salon</h2>
        <p className="mt-2 max-w-2xl text-sm text-white/70">
          Tampilan ini memakai data fiktif dan hanya-baca. Tidak terhubung ke data operasional atau menyimpan perubahan.
        </p>
        <button
          onClick={() => setActiveTab('pricelist')}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-bold text-charcoal-900"
        >
          Lihat Price List <ArrowRight className="h-4 w-4" />
        </button>
      </section>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-ivory-300 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between text-charcoal-500">
              <span className="text-xs font-medium">{label}</span>
              <Icon className="h-4 w-4 text-champagne-600" />
            </div>
            <div className="mt-3 text-xl font-bold text-charcoal-900">{value}</div>
          </div>
        ))}
      </div>
      <section className="rounded-2xl border border-ivory-300 bg-white p-5">
        <h3 className="font-display font-bold text-charcoal-900">Fitur yang dapat dilihat</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {['Dashboard', 'Booking (contoh)', 'Inventaris (contoh)', 'Transaksi (contoh)', 'Price List'].map((feature) => (
            <span key={feature} className="rounded-full bg-ivory-100 px-3 py-1.5 text-xs text-charcoal-600">{feature}</span>
          ))}
        </div>
      </section>
    </div>
  );
};

const DemoPriceList = () => {
  const { services } = useApp();
  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-r from-champagne-700 to-champagne-500 p-7 text-white">
        <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/75">Katalog simulasi</span>
        <h2 className="mt-2 font-display text-3xl font-bold">Price List Demo</h2>
        <p className="mt-2 text-sm text-white/80">Nama layanan dan harga berikut hanya contoh untuk presentasi.</p>
      </section>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {services.map((service) => (
          <article key={service.id} className="rounded-2xl border border-ivory-300 bg-white p-5 shadow-sm">
            <span className="text-[10px] font-bold uppercase tracking-wider text-champagne-700">{service.category}</span>
            <h3 className="mt-2 font-display text-lg font-bold text-charcoal-900">{service.name}</h3>
            <p className="mt-2 min-h-10 text-xs leading-relaxed text-charcoal-500">{service.description}</p>
            <div className="mt-4 flex items-center justify-between border-t border-ivory-200 pt-4">
              <span className="text-xs text-charcoal-500">{service.duration} menit</span>
              <span className="font-bold text-charcoal-900">{formatDemoCurrency(service.price)}</span>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

const SPLASH_HOLD = 1000; // splash tampil ±1 detik
const SPLASH_FADE = 200;  // fade ke dashboard

const AppContent = () => {
  const { activeTab, setActiveTab, toast, isAuthenticated, userRole, isDemoMode } = useApp();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [splash, setSplash] = useState({ show: false, fading: false });
  const wasAuthenticated = useRef(isAuthenticated);

  // Tampilkan splash hanya sekali saat status login berubah false -> true
  useEffect(() => {
    if (!wasAuthenticated.current && isAuthenticated) {
      const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const hold = reduceMotion ? 120 : SPLASH_HOLD;

      setSplash({ show: true, fading: false });
      const fadeTimer = setTimeout(() => setSplash({ show: true, fading: true }), hold);
      const hideTimer = setTimeout(() => setSplash({ show: false, fading: false }), hold + SPLASH_FADE);
      wasAuthenticated.current = isAuthenticated;

      return () => {
        clearTimeout(fadeTimer);
        clearTimeout(hideTimer);
      };
    }

    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated]);

  // Rekam kunjungan halaman untuk modul Analitik Website
  useEffect(() => {
    if (!isAuthenticated || isDemoMode) return;
    recordVisit(activeTab);
  }, [isAuthenticated, activeTab, isDemoMode]);

  // Pintasan papan perintah (Ctrl/Cmd + K)
  useEffect(() => {
    if (!isAuthenticated || isDemoMode) return;
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthenticated, isDemoMode]);

  if (!isAuthenticated) {
    return (
      <>
        <AuthModule />
        <Toast toast={toast} />
      </>
    );
  }

  const renderModule = () => {
    if (!canRoleAccessTab(userRole, activeTab)) {
      return (
        <div className="bg-white rounded-3xl border border-rose-200 p-8 text-center max-w-md mx-auto mt-10 shadow-soft space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="font-display text-lg font-bold text-charcoal-900">Akses Dibatasi</h2>
          <p className="text-xs text-charcoal-500">
            Akun dengan peran <span className="font-bold uppercase">{userRole}</span> tidak memiliki izin untuk membuka menu ini.
          </p>
          <button
            onClick={() => setActiveTab('dashboard')}
            className="btn-brand px-5 py-2.5 text-xs mx-auto"
          >
            Kembali ke Dashboard
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'dashboard':
        return isDemoMode ? <DemoDashboard /> : <DashboardModule />;
      case 'booking':
        return <BookingModule />;
      case 'pricelist':
        return isDemoMode ? <DemoPriceList /> : <PriceListModule />;
      case 'pos':
        return <POSModule />;
      case 'inventory':
        return <InventoryModule />;
      case 'scm':
        return <SCMModule />;
      case 'crm':
        return <CRMModule />;
      case 'finance':
        return <FinanceModule />;
      case 'payroll':
        return <PayrollModule />;
      case 'analytics':
        return <AnalyticsModule />;
      case 'procurement':
        return <ProcurementModule />;
      case 'users':
        return <UserManagementModule />;
      default:
        return <DashboardModule />;
    }
  };

  return (
    <div className="flex h-screen min-h-screen overflow-hidden font-sans">
      <Sidebar mobileOpen={mobileMenu} onClose={() => setMobileMenu(false)} />

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <Header onOpenMenu={() => setMobileMenu(true)} onOpenSearch={() => setPaletteOpen(true)} />
        {isDemoMode && (
          <div className="shrink-0 flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-[11px] font-medium text-amber-900 md:px-8">
            <Eye className="h-4 w-4 shrink-0" />
            Mode demo publik · data contoh fiktif · akses baca-saja
          </div>
        )}
        <main className="flex-1 overflow-y-auto scroll-thin">
          <div className="max-w-7xl mx-auto p-4 md:p-7">
            <div key={activeTab} className="animate-fadeUp">
              {renderModule()}
            </div>
          </div>
        </main>
      </div>

      <ReceiptModal />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <Toast toast={toast} />
      {splash.show && <LoadingScreen fading={splash.fading} />}
    </div>
  );
};

const Toast = ({ toast }) => {
  if (!toast) return null;
  const styles = {
    success: { wrap: 'bg-charcoal-900/95 border-emerald-400/30', icon: <CheckCircle2 className="w-5 h-5 text-emerald-400" /> },
    error: { wrap: 'bg-charcoal-900/95 border-rose-400/40', icon: <AlertCircle className="w-5 h-5 text-rose-400" /> },
    info: { wrap: 'bg-charcoal-900/95 border-blue-400/30', icon: <Info className="w-5 h-5 text-blue-400" /> },
  }[toast.type] || { wrap: 'bg-charcoal-900/95 border-white/10', icon: <Info className="w-5 h-5 text-white/70" /> };

  return (
    <div className="fixed bottom-5 right-5 z-[60] animate-in fade-in slide-in-from-bottom-5">
      <div className={`p-4 rounded-2xl shadow-luxury border flex items-start gap-3 max-w-sm backdrop-blur ${styles.wrap}`}>
        <div className="shrink-0 mt-0.5">{styles.icon}</div>
        <div className="flex-1 text-xs">
          <div className="font-bold text-white">{toast.title}</div>
          <div className="text-white/60 mt-0.5 leading-snug">{toast.message}</div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  );
}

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
import { CheckCircle2, AlertCircle, Info, ShieldAlert } from 'lucide-react';

const SPLASH_HOLD = 1000; // splash tampil ±1 detik
const SPLASH_FADE = 200;  // fade ke dashboard

const AppContent = () => {
  const { activeTab, setActiveTab, toast, isAuthenticated, userRole } = useApp();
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
    if (!isAuthenticated) return;
    recordVisit(activeTab);
  }, [isAuthenticated, activeTab]);

  // Pintasan papan perintah (Ctrl/Cmd + K)
  useEffect(() => {
    if (!isAuthenticated) return;
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthenticated]);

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
        return <DashboardModule />;
      case 'booking':
        return <BookingModule />;
      case 'pricelist':
        return <PriceListModule />;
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

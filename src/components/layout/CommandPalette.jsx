import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { canRoleAccessTab } from '../../utils/authSecurity';
import {
  Activity,
  ArrowRight,
  BookOpen,
  Box,
  CalendarDays,
  Coins,
  CornerDownLeft,
  LayoutDashboard,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Truck,
  User,
  Users,
  Wallet,
  Warehouse,
  Scissors,
  X
} from 'lucide-react';

const MENU_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, keywords: 'ringkasan utama home' },
  { id: 'analytics', label: 'Analitik Website', icon: Activity, keywords: 'statistik kunjungan bounce exit konversi alur' },
  { id: 'finance', label: 'Laporan Keuangan', icon: Coins, keywords: 'laba rugi cashflow pendapatan' },
  { id: 'payroll', label: 'Komisi & Gaji Staf', icon: Wallet, keywords: 'payroll komisi gaji' },
  { id: 'booking', label: 'Booking & Jadwal', icon: CalendarDays, keywords: 'reservasi jadwal antrean' },
  { id: 'pricelist', label: 'Layanan & Price List', icon: BookOpen, keywords: 'menu harga layanan buku' },
  { id: 'pos', label: 'Transaksi (Kasir)', icon: ShoppingBag, keywords: 'kasir pembayaran qris struk' },
  { id: 'crm', label: 'Pelanggan', icon: Users, keywords: 'customer member loyalty' },
  { id: 'inventory', label: 'Produk & Stok', icon: Package, keywords: 'stok produk gudang fifo' },
  { id: 'procurement', label: 'Pemasok & PO', icon: Truck, keywords: 'supplier purchase order pengadaan' },
  { id: 'scm', label: 'Gudang (SCM)', icon: Warehouse, keywords: 'warehouse transfer opname' },
  { id: 'users', label: 'Akun & Staf', icon: ShieldCheck, keywords: 'user hak akses rbac staf' }
];

const QUICK_ACTIONS = [
  { id: 'quick-booking', label: 'Buat Booking Baru', tab: 'booking', icon: CalendarDays, keywords: 'tambah reservasi baru' },
  { id: 'quick-pos', label: 'Mulai Transaksi Kasir', tab: 'pos', icon: ShoppingBag, keywords: 'pesanan baru bayar' },
  { id: 'quick-service', label: 'Tambah Layanan Baru', tab: 'pricelist', icon: Scissors, keywords: 'layanan price list baru' },
  { id: 'quick-customer', label: 'Daftarkan Pelanggan', tab: 'crm', icon: User, keywords: 'customer baru member' }
];

const normalize = (value) => String(value || '').toLowerCase();

export const CommandPalette = ({ open, onClose }) => {
  const { setActiveTab, userRole, customers, services, products } = useApp();
  const [query, setQuery] = useState('');
  const [highlight, setHighlight] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setHighlight(0);
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  const results = useMemo(() => {
    const q = normalize(query).trim();
    const match = (haystack) => !q || normalize(haystack).includes(q);

    const menu = MENU_ITEMS
      .filter((item) => canRoleAccessTab(userRole, item.id))
      .filter((item) => match(`${item.label} ${item.keywords}`))
      .slice(0, q ? 6 : 8)
      .map((item) => ({ key: `menu-${item.id}`, group: 'Menu', label: item.label, hint: 'Buka halaman', tab: item.id, icon: item.icon }));

    const actions = QUICK_ACTIONS
      .filter((item) => canRoleAccessTab(userRole, item.tab))
      .filter((item) => match(`${item.label} ${item.keywords}`))
      .slice(0, 4)
      .map((item) => ({ key: item.id, group: 'Aksi Cepat', label: item.label, hint: 'Jalankan', tab: item.tab, icon: item.icon }));

    const customerHits = q
      ? (customers || [])
          .filter((c) => match(`${c.name} ${c.phone || ''} ${c.email || ''}`))
          .slice(0, 4)
          .map((c) => ({
            key: `cst-${c.id}`,
            group: 'Pelanggan',
            label: c.name,
            hint: `${c.phone || 'tanpa nomor'} · ${c.tier || 'Standard'}`,
            tab: 'crm',
            icon: User
          }))
      : [];

    const serviceHits = q
      ? (services || [])
          .filter((s) => match(`${s.name} ${s.code || ''} ${s.category || ''}`))
          .slice(0, 4)
          .map((s) => ({
            key: `srv-${s.id}`,
            group: 'Layanan',
            label: s.name,
            hint: `${s.category || 'Layanan'} · Rp ${Number(s.price || 0).toLocaleString('id-ID')}`,
            tab: 'pricelist',
            icon: Scissors
          }))
      : [];

    const productHits = q
      ? (products || [])
          .filter((p) => match(`${p.name} ${p.sku || ''} ${p.category || ''}`))
          .slice(0, 3)
          .map((p) => ({
            key: `prd-${p.id}`,
            group: 'Produk',
            label: p.name,
            hint: `stok ${p.currentStock ?? 0} ${p.unit || ''}`.trim(),
            tab: 'inventory',
            icon: Box
          }))
      : [];

    return [...menu, ...actions, ...customerHits, ...serviceHits, ...productHits];
  }, [query, userRole, customers, services, products]);

  useEffect(() => {
    setHighlight((current) => Math.min(current, Math.max(0, results.length - 1)));
  }, [results.length]);

  const pick = (item) => {
    if (!item) return;
    setActiveTab(item.tab);
    onClose?.();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose?.();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlight((current) => (results.length ? (current + 1) % results.length : 0));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlight((current) => (results.length ? (current - 1 + results.length) % results.length : 0));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      pick(results[highlight]);
    }
  };

  useEffect(() => {
    if (!open) return;
    const node = listRef.current?.querySelector(`[data-index="${highlight}"]`);
    node?.scrollIntoView({ block: 'nearest' });
  }, [highlight, open]);

  if (!open) return null;

  let lastGroup = null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center px-4 pt-[12vh] pb-6 bg-charcoal-950/45 backdrop-blur-sm"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Pencarian cepat"
    >
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-luxury border border-ivory-300 overflow-hidden animate-fadeUp">
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-ivory-200">
          <Search className="w-4 h-4 text-champagne-600 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => { setQuery(event.target.value); setHighlight(0); }}
            onKeyDown={handleKeyDown}
            placeholder="Cari menu, pelanggan, layanan, atau produk…"
            className="flex-1 bg-transparent text-sm text-charcoal-800 placeholder:text-charcoal-400 outline-none"
          />
          <button onClick={onClose} className="p-1.5 rounded-lg text-charcoal-400 hover:bg-ivory-100" aria-label="Tutup">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div ref={listRef} className="max-h-[56vh] overflow-y-auto scroll-thin p-2">
          {results.length === 0 && (
            <div className="py-10 text-center text-xs text-charcoal-400">
              Tidak ada hasil untuk "{query}".
            </div>
          )}

          {results.map((item, index) => {
            const Icon = item.icon || ArrowRight;
            const showGroup = item.group !== lastGroup;
            lastGroup = item.group;
            const isActive = index === highlight;
            return (
              <React.Fragment key={item.key}>
                {showGroup && (
                  <div className="px-2.5 pt-2.5 pb-1 text-[9px] font-extrabold uppercase tracking-[0.18em] text-charcoal-400">
                    {item.group}
                  </div>
                )}
                <button
                  type="button"
                  data-index={index}
                  onMouseEnter={() => setHighlight(index)}
                  onClick={() => pick(item)}
                  className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-xl text-left transition ${
                    isActive ? 'bg-champagne-50 border border-champagne-200' : 'border border-transparent hover:bg-ivory-50'
                  }`}
                >
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                    isActive ? 'bg-white text-champagne-600 shadow-sm' : 'bg-ivory-100 text-charcoal-400'
                  }`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-semibold text-charcoal-800 truncate">{item.label}</span>
                    <span className="block text-[10px] text-charcoal-400 truncate">{item.hint}</span>
                  </span>
                  {isActive && <CornerDownLeft className="w-3.5 h-3.5 text-champagne-500 shrink-0" />}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-ivory-200 bg-ivory-50/70 text-[10px] text-charcoal-400">
          <span className="flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 bg-white border border-ivory-300 rounded font-bold">↑</kbd>
            <kbd className="px-1.5 py-0.5 bg-white border border-ivory-300 rounded font-bold">↓</kbd>
            pilih
            <kbd className="ml-2 px-1.5 py-0.5 bg-white border border-ivory-300 rounded font-bold">Enter</kbd>
            buka
          </span>
          <span className="flex items-center gap-1.5">
            <kbd className="px-1.5 py-0.5 bg-white border border-ivory-300 rounded font-bold">Esc</kbd>
            tutup
          </span>
        </div>
      </div>
    </div>
  );
};

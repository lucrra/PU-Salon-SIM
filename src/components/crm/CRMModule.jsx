import React, { useEffect, useState } from 'react';
import { useApp } from '../../context/AppContext';
import { getCustomerPoints, getTierProgress } from '../../utils/loyalty';
import {
  Users,
  Search,
  Plus,
  Cake,
  Calendar,
  Phone,
  MapPin,
  Award,
  Crown,
  Clock,
  History,
  ShoppingBag,
  Sparkles,
  Edit2,
  Eye,
  EyeOff,
  ShieldCheck,
  ShieldAlert,
  Lock,
  FileSpreadsheet,
  RefreshCw,
  ExternalLink,
  Download,
  Settings,
  Copy,
  Check,
  X,
  MessageCircle
} from 'lucide-react';
import { buildCSV, maskAddress, maskBirthday, maskPhone } from '../../utils/privacy';
import { buildCustomerPromoMessage, openWhatsApp } from '../../utils/whatsapp';
import { FollowUpPanel } from './FollowUpPanel';

const APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  try {
    var payload = JSON.parse(e.postData.contents);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName('Data Pelanggan') || ss.insertSheet('Data Pelanggan');
    var headers = [
      'ID', 'Nama Pelanggan', 'No. HP / WA', 'Alamat', 'Tanggal Lahir',
      'Tier', 'Jumlah Kunjungan', 'Total Belanja (Rp)', 'Poin Loyalitas',
      'Kunjungan Terakhir', 'Catatan', 'Terakhir Sinkron'
    ];
    sheet.clearContents();
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold').setBackground('#F3ECE1');
    var syncedAt = payload.syncedAt || new Date().toISOString();
    var rows = (payload.customers || []).map(function(c) {
      return [
        c.id, c.name, c.phone, c.address, c.birthday,
        c.tier, c.visitCount, c.totalSpent, c.loyaltyPoints,
        c.lastVisit, c.notes, syncedAt
      ];
    });
    if (rows.length > 0) {
      sheet.getRange(2, 1, rows.length, headers.length).setValues(rows);
    }
    sheet.setFrozenRows(1);
    return ContentService.createTextOutput(JSON.stringify({ ok: true, count: rows.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;

export const CRMModule = () => {
  const {
    customers,
    addCustomer,
    updateCustomer,
    transactions,
    appointments,
    getCustomerBirthdayStatus,
    setActiveTab,
    setInitialPOSCart,
    privacyMode,
    setPrivacyMode,
    canRevealPII,
    sheetsConfig,
    updateSheetsConfig,
    sheetsSyncing,
    syncCustomersToSheets,
    salonProfile,
    showToast,
    isDemoMode
  } = useApp();

  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [selectedCustomer, setSelectedCustomer] = useState(customers[0] || null);

  // Sinkronkan pelanggan terpilih agar poin, tier, dan riwayat langsung update
  // setelah transaksi POS diproses di modul lain.
  useEffect(() => {
    if (!selectedCustomer) return;
    const latest = customers.find(c => c.id === selectedCustomer.id);
    if (latest && latest !== selectedCustomer) setSelectedCustomer(latest);
  }, [customers, selectedCustomer]);

  // Add/Edit Modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    birthday: '',
    tier: 'Standard',
    notes: ''
  });

  // Google Sheets Modal State
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);
  const [sheetsForm, setSheetsForm] = useState({
    sheetUrl: sheetsConfig?.sheetUrl || '',
    webhookUrl: sheetsConfig?.webhookUrl || '',
    autoSync: sheetsConfig?.autoSync ?? true
  });
  const [copiedScript, setCopiedScript] = useState(false);

  const openSheetsModal = () => {
    setSheetsForm({
      sheetUrl: sheetsConfig?.sheetUrl || '',
      webhookUrl: sheetsConfig?.webhookUrl || '',
      autoSync: sheetsConfig?.autoSync ?? true
    });
    setIsSheetsModalOpen(true);
  };

  const handleSaveSheetsConfig = async (e) => {
    e.preventDefault();
    const cleanedSheetUrl = sheetsForm.sheetUrl.trim();
    const cleanedWebhookUrl = sheetsForm.webhookUrl.trim();
    updateSheetsConfig({
      sheetUrl: cleanedSheetUrl,
      webhookUrl: cleanedWebhookUrl,
      autoSync: sheetsForm.autoSync
    });
    setIsSheetsModalOpen(false);
    if (cleanedWebhookUrl) {
      await syncCustomersToSheets();
    } else {
      showToast('success', 'Pengaturan Disimpan', 'Link Google Spreadsheet telah disimpan.');
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      showToast('success', 'Kode Disalin', 'Tempelkan kode di menu Ekstensi > Apps Script pada Google Sheets.');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      showToast('error', 'Gagal Menyalin', 'Silakan salin kode secara manual dari kotak di bawah.');
    }
  };

  const exportCustomersToCSV = () => {
    if (!canRevealPII) {
      showToast('error', 'Akses Ditolak', 'Hanya Owner atau Admin yang dapat mengekspor data pelanggan.');
      return;
    }
    const headers = [
      'ID', 'Nama Pelanggan', 'No. HP / WA', 'Alamat', 'Tanggal Lahir',
      'Tier', 'Jumlah Kunjungan', 'Total Belanja (Rp)', 'Poin Loyalitas',
      'Kunjungan Terakhir', 'Catatan'
    ];
    const rows = customers.map(c => [
      c.id,
      c.name,
      c.phone || '',
      c.address || '',
      c.birthday || '',
      c.tier || 'Standard',
      c.visitCount || 0,
      c.totalSpent || 0,
      getCustomerPoints(c),
      c.lastVisit || '',
      c.notes || ''
    ]);
    const blob = new Blob([buildCSV(headers, rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const todayStr = new Date().toISOString().slice(0, 10);
    link.setAttribute('href', url);
    link.setAttribute('download', `Data_Pelanggan_PU_Salon_${todayStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', 'Spreadsheet CSV Diunduh', `${customers.length} data pelanggan siap dibuka di Excel / Google Sheets.`);
  };

  // Filtered Customers
  const filteredCustomers = customers.filter(c => {
    const matchesSearch = c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          c.phone.includes(searchQuery) ||
                          (c.address && c.address.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesTier = tierFilter === 'all' || c.tier === tierFilter;
    return matchesSearch && matchesTier;
  });

  const openAddModal = () => {
    setEditingId(null);
    setFormData({
      name: '',
      phone: '',
      address: '',
      birthday: '',
      tier: 'Standard',
      notes: ''
    });
    setIsModalOpen(true);
  };

  const openEditModal = (c) => {
    setEditingId(c.id);
    setFormData({
      name: c.name,
      phone: c.phone,
      address: c.address || '',
      birthday: c.birthday || '',
      tier: c.tier || 'Standard',
      notes: c.notes || ''
    });
    setIsModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!formData.name || !formData.phone) return;

    if (editingId) {
      updateCustomer(editingId, formData);
      if (selectedCustomer && selectedCustomer.id === editingId) {
        setSelectedCustomer(prev => ({ ...prev, ...formData }));
      }
    } else {
      const newC = addCustomer(formData);
      setSelectedCustomer(newC);
    }
    setIsModalOpen(false);
  };

  // Get treatment history of selected customer
  const customerTransactions = transactions.filter(t => t.customerId === selectedCustomer?.id);
  const customerAppointments = appointments.filter(a => a.customerId === selectedCustomer?.id);
  const selectedPoints = selectedCustomer ? getCustomerPoints(selectedCustomer) : 0;
  const tierProgress = selectedCustomer
    ? getTierProgress(selectedCustomer.totalSpent, selectedCustomer.tier)
    : null;

  return (
    <div className="space-y-6">
      {/* Kontrol Privasi Data Pelanggan */}
      <div className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
        privacyMode
          ? 'bg-emerald-50/80 border-emerald-200'
          : 'bg-amber-50/90 border-amber-300'
      }`}>
        <div className="flex items-start gap-2.5">
          <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
            privacyMode ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
          }`}>
            {privacyMode ? <ShieldCheck className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
          </span>
          <div>
            <div className={`text-xs font-bold ${privacyMode ? 'text-emerald-900' : 'text-amber-900'}`}>
              Mode Privasi {privacyMode ? 'Aktif' : 'Nonaktif'}
            </div>
            <p className={`text-[10px] mt-0.5 ${privacyMode ? 'text-emerald-700' : 'text-amber-800'}`}>
              {privacyMode
                ? 'Nomor HP, alamat, dan tanggal lahir pelanggan disamarkan. Data tetap tersimpan lokal di perangkat ini.'
                : 'Data sensitif pelanggan sedang ditampilkan penuh. Aktifkan kembali setelah selesai.'}
            </p>
          </div>
        </div>

        {canRevealPII ? (
          <button
            onClick={() => setPrivacyMode(!privacyMode)}
            className={`shrink-0 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold transition-colors ${
              privacyMode
                ? 'bg-charcoal-900 text-ivory-50 hover:bg-charcoal-800'
                : 'bg-amber-500 text-white hover:bg-amber-600'
            }`}
          >
            {privacyMode ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {privacyMode ? 'Tampilkan Data' : 'Sembunyikan Data'}
          </button>
        ) : (
          <span
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/70 border border-emerald-200 text-emerald-800 text-[10px] font-bold"
            title="Hanya Owner atau Admin yang dapat menampilkan data sensitif"
          >
            <Lock className="w-3.5 h-3.5" /> Khusus Owner/Admin
          </span>
        )}
      </div>

      {/* Integrasi Google Sheets & Export Spreadsheet */}
      {canRevealPII && (
        <div className="bg-white rounded-2xl border border-ivory-300/80 shadow-soft px-4 py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-charcoal-900">Koneksi Google Sheets Pelanggan</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  sheetsConfig?.webhookUrl
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}>
                  {sheetsConfig?.webhookUrl ? 'Terhubung' : 'Belum Disambungkan'}
                </span>
              </div>
              <p className="text-[11px] text-charcoal-500 mt-0.5">
                {sheetsConfig?.lastSyncedAt
                  ? `Terakhir sinkron: ${new Date(sheetsConfig.lastSyncedAt).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}${sheetsConfig?.autoSync ? ' · Auto-sync aktif' : ''}`
                  : 'Sambungkan ke Google Sheets agar data pelanggan bisa dibuka & dipantau kapan saja dari HP atau laptop.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {sheetsConfig?.sheetUrl ? (
              <a
                href={sheetsConfig.sheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Buka Spreadsheet
              </a>
            ) : (
              <button
                onClick={openSheetsModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> Hubungkan Google Sheets
              </button>
            )}

            {sheetsConfig?.webhookUrl && (
              <button
                onClick={() => syncCustomersToSheets()}
                disabled={sheetsSyncing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-champagne-100 hover:bg-champagne-200 text-champagne-900 text-[11px] font-bold transition-colors disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sheetsSyncing ? 'animate-spin' : ''}`} />
                {sheetsSyncing ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}
              </button>
            )}

            <button
              onClick={exportCustomersToCSV}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ivory-100 hover:bg-ivory-200 border border-ivory-300 text-charcoal-800 text-[11px] font-bold transition-colors"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV/Excel
            </button>

            <button
              onClick={openSheetsModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-ivory-100 hover:bg-ivory-200 border border-ivory-300 text-charcoal-700 text-[11px] font-bold transition-colors"
              title="Atur koneksi Google Sheets"
            >
              <Settings className="w-3.5 h-3.5" /> Atur
            </button>
          </div>
        </div>
      )}

      {/* Follow-up pelanggan pasif */}
      <FollowUpPanel />

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-charcoal-400 uppercase tracking-wider">Total Pelanggan Terdaftar</div>
            <div className="text-2xl font-serif font-bold text-charcoal-900 mt-1">{customers.length} Orang</div>
            <div className="text-[11px] text-emerald-600 font-semibold">Tersimpan dalam database CRM</div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center">
            <Users className="w-6 h-6 stroke-[2]" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-charcoal-400 uppercase tracking-wider">Member VIP (Gold & Silver)</div>
            <div className="text-2xl font-serif font-bold text-champagne-800 mt-1">
              {customers.filter(c => c.tier === 'Gold' || c.tier === 'Silver').length} Member
            </div>
            <div className="text-[11px] text-charcoal-500 font-medium">Diskon loyalitas otomatis</div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-champagne-100 text-champagne-800 flex items-center justify-center">
            <Award className="w-6 h-6 stroke-[2]" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-charcoal-400 uppercase tracking-wider">Ulang Tahun Bulan Ini</div>
            <div className="text-2xl font-serif font-bold text-amber-600 mt-1">
              {customers.filter(c => getCustomerBirthdayStatus(c.birthday).isThisMonth).length} Orang
            </div>
            <div className="text-[11px] text-amber-700 font-bold">Promo Spesial Diskon 15%</div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
            <Cake className="w-6 h-6 stroke-[2]" />
          </div>
        </div>
      </div>

      {/* Main Grid: Customer List (7 cols) + Customer Detail Profile (5 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Customer Directory List */}
        <div className="lg:col-span-7 bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-ivory-200">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-charcoal-400" />
              <input
                type="text"
                placeholder="Cari nama, no WA, atau alamat..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 bg-ivory-100/70 border border-ivory-300 rounded-xl text-xs focus:outline-none focus:border-champagne-500"
              />
            </div>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl text-xs font-semibold text-charcoal-700"
            >
              <option value="all">Semua Tier</option>
              <option value="Gold">Gold Tier</option>
              <option value="Silver">Silver Tier</option>
              <option value="Standard">Standard Tier</option>
            </select>

            <button
              onClick={openAddModal}
              className="px-3.5 py-2 bg-champagne-600 hover:bg-champagne-500 text-white font-bold text-xs rounded-xl shadow-glow-pink flex items-center justify-center gap-1.5 transition-all"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Tambah Pelanggan</span>
            </button>
          </div>

          {/* Customer Cards List */}
          <div className="space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
            {filteredCustomers.length === 0 ? (
              <div className="text-center py-12 text-xs text-charcoal-400">
                Tidak ada data pelanggan yang cocok.
              </div>
            ) : (
              filteredCustomers.map(c => {
                const bdayStatus = getCustomerBirthdayStatus(c.birthday);
                const isSelected = selectedCustomer?.id === c.id;

                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedCustomer(c)}
                    className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                      isSelected
                        ? 'bg-champagne-50 border-champagne-400 shadow-sm'
                        : 'bg-ivory-50/70 border-ivory-200 hover:bg-ivory-100'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-charcoal-900 text-ivory-100 font-serif font-bold text-sm flex items-center justify-center shadow-sm">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-xs text-charcoal-900">{c.name}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                            c.tier === 'Gold' ? 'bg-amber-100 text-amber-800 border border-amber-300' :
                            c.tier === 'Silver' ? 'bg-slate-200 text-slate-800' : 'bg-ivory-200 text-charcoal-600'
                          }`}>
                            {c.tier}
                          </span>
                          {bdayStatus.isThisMonth && (
                            <span className="flex items-center gap-1 text-[9px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                              <Cake className="w-2.5 h-2.5" /> {bdayStatus.isToday ? 'Ultah hari ini' : 'Ultah bulan ini'}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-charcoal-500 flex items-center gap-3 mt-0.5">
                          <span>{privacyMode ? maskPhone(c.phone) : c.phone}</span>
                          <span>•</span>
                          <span>{c.visitCount} Kunjungan</span>
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xs font-bold text-champagne-800">
                        Rp {c.totalSpent.toLocaleString('id-ID')}
                      </div>
                      <div className="text-[10px] text-charcoal-400">Total Belanja</div>
                      <div className="text-[10px] font-bold text-amber-600 flex items-center justify-end gap-0.5">
                        <Award className="w-2.5 h-2.5" />
                        {getCustomerPoints(c).toLocaleString('id-ID')} poin
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Customer Profile & History (5 cols) */}
        <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-ivory-300/80 shadow-soft space-y-5">
          {selectedCustomer ? (
            <>
              {/* Profile Card Header */}
              <div className="flex items-start justify-between pb-4 border-b border-ivory-200">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-champagne-600 to-gold-500 text-white font-serif font-bold text-lg flex items-center justify-center shadow-glow-pink">
                    {selectedCustomer.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-base text-charcoal-900">{selectedCustomer.name}</h3>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="px-2 py-0.5 bg-champagne-100 text-champagne-800 text-[10px] font-bold rounded-full">
                        Member {selectedCustomer.tier}
                      </span>
                      <span className="text-xs text-charcoal-500 font-medium">
                        {privacyMode ? maskPhone(selectedCustomer.phone) : selectedCustomer.phone}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => openWhatsApp(selectedCustomer.phone, buildCustomerPromoMessage(selectedCustomer, getCustomerBirthdayStatus(selectedCustomer.birthday), salonProfile))}
                    disabled={isDemoMode || !canRevealPII || !selectedCustomer.phone}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded-xl transition-colors disabled:opacity-40"
                    title={isDemoMode ? 'Pengiriman WhatsApp nonaktif dalam demo' : 'Kirim Pesan / Promo Ulang Tahun via WhatsApp'}
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                  </button>
                  <button
                    onClick={() => openEditModal(selectedCustomer)}
                    className="p-2 text-charcoal-400 hover:text-charcoal-800 hover:bg-ivory-100 rounded-xl transition-colors"
                    title="Edit Data Pelanggan"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Detail Info & Notes */}
              <div className="space-y-2 text-xs">
                {getCustomerBirthdayStatus(selectedCustomer.birthday).isThisMonth && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                    <div className="flex items-center gap-2 font-bold text-[11px]">
                      <Cake className="w-4 h-4" />
                      {getCustomerBirthdayStatus(selectedCustomer.birthday).isToday ? 'Ulang tahun pelanggan hari ini!' : 'Pelanggan berulang tahun bulan ini'}
                    </div>
                    <p className="text-[10px] mt-1">Promo ulang tahun 15% siap ditawarkan. Pastikan tanggal lahir dan persetujuan pelanggan sudah benar sebelum menerapkan diskon di kasir.</p>
                  </div>
                )}
                <div className="flex items-center gap-2 text-charcoal-600">
                  <MapPin className="w-3.5 h-3.5 text-champagne-600 shrink-0" />
                  <span>
                    {privacyMode
                      ? maskAddress(selectedCustomer.address)
                      : (selectedCustomer.address || 'Alamat belum diisi')}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-charcoal-600">
                  <Cake className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>
                    Tanggal Lahir: {privacyMode
                      ? maskBirthday(selectedCustomer.birthday)
                      : (selectedCustomer.birthday
                        ? new Date(selectedCustomer.birthday).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
                        : '-')}
                  </span>
                </div>
                <div className="p-3 bg-ivory-50 rounded-xl border border-ivory-200 text-charcoal-700 text-[11px]">
                  <span className="font-bold text-charcoal-900 block mb-0.5">Catatan Preferensi / Treatment:</span>
                  {selectedCustomer.notes || 'Belum ada catatan khusus.'}
                </div>
              </div>

              {/* Loyalty Points & Tier Progress (terhubung otomatis ke POS) */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-charcoal-900 via-charcoal-800 to-charcoal-800 text-ivory-50 space-y-3 shadow-soft">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-champagne-300">
                    <Crown className="w-3.5 h-3.5" />
                    <span>Loyalty Member</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-champagne-500/20 text-champagne-200 text-[10px] font-bold border border-champagne-400/30">
                    {selectedCustomer.tier}
                  </span>
                </div>

                <div className="flex items-end justify-between gap-3">
                  <div>
                    <div className="text-2xl font-serif font-bold leading-none">
                      {selectedPoints.toLocaleString('id-ID')}
                      <span className="text-xs font-sans font-semibold text-charcoal-300 ml-1">poin</span>
                    </div>
                    <div className="text-[10px] text-charcoal-300 mt-1">
                      Senilai Rp {(selectedPoints * 10000).toLocaleString('id-ID')} belanja
                    </div>
                  </div>
                  <div className="text-right text-[10px] text-charcoal-300">
                    <div>Total belanja</div>
                    <div className="text-xs font-bold text-champagne-200">
                      Rp {selectedCustomer.totalSpent.toLocaleString('id-ID')}
                    </div>
                  </div>
                </div>

                {tierProgress?.nextTier ? (
                  <div className="space-y-1.5">
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-champagne-500 to-gold-400 transition-all duration-500"
                        style={{ width: `${tierProgress.percent}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-charcoal-300">
                      <span>{tierProgress.percent.toFixed(0)}% menuju {tierProgress.nextTier}</span>
                      <span>Kurang Rp {tierProgress.remaining.toLocaleString('id-ID')}</span>
                    </div>
                  </div>
                ) : (
                  <div className="text-[10px] font-semibold text-champagne-200">
                    Tier tertinggi • diskon 10% otomatis diterapkan di kasir
                  </div>
                )}

                <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2 text-[10px] text-charcoal-300">
                  <span>Transaksi terakhir</span>
                  <span className="font-mono font-bold text-ivory-100">
                    {selectedCustomer.lastInvoiceNo || (customerTransactions[0]?.invoiceNo ?? '—')}
                  </span>
                </div>
              </div>

              {/* Treatment & Transaction History */}
              <div className="space-y-3 pt-2">
                <h4 className="font-serif font-bold text-xs text-charcoal-900 flex items-center gap-1.5">
                  <History className="w-4 h-4 text-champagne-600" />
                  <span>Riwayat Treatment & Belanja ({customerTransactions.length})</span>
                </h4>

                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {customerTransactions.length === 0 ? (
                    <div className="text-center py-6 text-[11px] text-charcoal-400">
                      Belum ada riwayat transaksi kasir.
                    </div>
                  ) : (
                    customerTransactions.map(trx => (
                      <div key={trx.id} className="p-2.5 rounded-xl bg-ivory-100/70 border border-ivory-200 text-xs flex justify-between items-center">
                        <div>
                          <div className="font-bold text-charcoal-800">
                            {trx.items.map(i => i.name).join(', ')}
                          </div>
                          <div className="text-[10px] text-charcoal-500 font-mono">
                            {trx.invoiceNo} • {new Date(trx.date).toLocaleDateString('id-ID')} • Staf: {trx.staffName}
                          </div>
                        </div>
                        <div className="font-bold text-champagne-800 text-right">
                          Rp {trx.total.toLocaleString('id-ID')}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Fast Booking or POS conversion */}
              <button
                onClick={() => {
                  setInitialPOSCart({
                    customerId: selectedCustomer.id,
                    customerName: selectedCustomer.name,
                    items: []
                  });
                  setActiveTab('pos');
                }}
                className="w-full py-2.5 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-ivory-50 font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <ShoppingBag className="w-4 h-4 text-champagne-400" />
                <span>Buat Transaksi Kasir untuk {selectedCustomer.name}</span>
              </button>
            </>
          ) : (
            <div className="h-64 flex items-center justify-center text-charcoal-400 text-xs">
              Pilih pelanggan di daftar sebelah kiri.
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Customer Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-charcoal-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-luxury border border-ivory-300 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-ivory-200">
              <h3 className="font-serif font-bold text-base text-charcoal-900">
                {editingId ? 'Edit Data Pelanggan' : 'Tambah Pelanggan Baru'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-charcoal-400 hover:text-charcoal-700">✕</button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-charcoal-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder="Contoh: Dimas Anggara"
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-charcoal-700 mb-1">Nomor WhatsApp / HP *</label>
                <input
                  type="text"
                  required
                  value={formData.phone}
                  onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="0812-xxxx-xxxx"
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">
                  Tanggal Lahir <span className="font-normal text-xs text-charcoal-400">(untuk promo diskon ulang tahun)</span>
                </label>
                  <input
                    type="date"
                    value={formData.birthday}
                    onChange={(e) => setFormData(prev => ({ ...prev, birthday: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Membership Tier</label>
                  <select
                    value={formData.tier}
                    onChange={(e) => setFormData(prev => ({ ...prev, tier: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl font-medium"
                  >
                    <option value="Standard">Standard</option>
                    <option value="Silver">Silver (5% Disc)</option>
                    <option value="Gold">Gold (10% Disc)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-charcoal-700 mb-1">
                  Alamat <span className="font-normal text-xs text-charcoal-400">(untuk treatment khusus & promosi)</span>
                </label>
                <input
                  type="text"
                  value={formData.address}
                  onChange={(e) => setFormData(prev => ({ ...prev, address: e.target.value }))}
                  placeholder="Contoh: Jl. Maera Sari No.11, Banjarsari, Semarang"
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
                <p className="text-[10px] text-charcoal-400 mt-1">Data nama, tanggal lahir, dan alamat disimpan untuk treatment khusus serta promosi/diskon ulang tahun.</p>
              </div>

              <div>
                <label className="block font-bold text-charcoal-700 mb-1">Catatan Treatment / Gaya Rambut</label>
                <input
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                  placeholder="Contoh: Suka fade tipis, kulit kepala sensitif..."
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ivory-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 font-semibold text-charcoal-500"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-champagne-600 hover:bg-champagne-500 text-white font-bold rounded-xl shadow-glow-pink"
                >
                  {editingId ? 'Simpan Perubahan' : 'Tambah Pelanggan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Google Sheets Setup Modal */}
      {isSheetsModalOpen && (
        <div className="fixed inset-0 bg-charcoal-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 shadow-2xl border border-ivory-200 max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-ivory-200 pb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-serif font-bold text-lg text-charcoal-900">Hubungkan ke Google Sheets</h3>
                  <p className="text-[11px] text-charcoal-500">Sinkronisasi otomatis data pelanggan agar bisa dibuka kapan saja.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSheetsModalOpen(false)}
                className="p-1.5 rounded-xl text-charcoal-400 hover:text-charcoal-700 hover:bg-ivory-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSheetsConfig} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-charcoal-700 mb-1">
                  1. Link Google Spreadsheet <span className="font-normal text-charcoal-400">(untuk tombol Buka Spreadsheet)</span>
                </label>
                <input
                  type="url"
                  value={sheetsForm.sheetUrl}
                  onChange={(e) => setSheetsForm(prev => ({ ...prev, sheetUrl: e.target.value }))}
                  placeholder="https://docs.google.com/spreadsheets/d/..."
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-bold text-charcoal-700 mb-1">
                  2. URL Web App Google Apps Script <span className="font-normal text-charcoal-400">(untuk sinkronisasi otomatis)</span>
                </label>
                <input
                  type="url"
                  value={sheetsForm.webhookUrl}
                  onChange={(e) => setSheetsForm(prev => ({ ...prev, webhookUrl: e.target.value }))}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-ivory-100/70 border border-ivory-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sheetsForm.autoSync}
                  onChange={(e) => setSheetsForm(prev => ({ ...prev, autoSync: e.target.checked }))}
                  className="rounded border-ivory-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span className="font-semibold text-charcoal-800">
                  Auto-sinkronkan setiap kali ada pelanggan baru, edit data, atau transaksi kasir
                </span>
              </label>

              {/* Panduan Setup Singkat */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-emerald-900">Cara Pasang di Google Sheets (1 Menit):</span>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold transition-colors"
                  >
                    {copiedScript ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedScript ? 'Tersalin!' : 'Salin Kode Apps Script'}
                  </button>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-emerald-900/90 leading-relaxed">
                  <li>Buat Google Sheet baru di <b>sheets.google.com</b>, lalu salin link-nya ke kolom 1 di atas.</li>
                  <li>Di Google Sheet, klik menu <b>Ekstensi &gt; Apps Script</b>, hapus kode lama, lalu tempel kode di bawah ini.</li>
                  <li>Klik <b>Terapkan (Deploy) &gt; Deployment baru &gt; Aplikasi web</b>.</li>
                  <li>Pilih <b>Yang memiliki akses: Siapa saja (Anyone)</b>, klik <b>Terapkan</b>, lalu salin URL Web App-nya ke kolom 2.</li>
                </ol>
                <pre className="p-2.5 rounded-xl bg-charcoal-900 text-emerald-200 text-[10px] overflow-x-auto max-h-36 leading-relaxed">
                  {APPS_SCRIPT_TEMPLATE}
                </pre>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-ivory-200">
                <button
                  type="button"
                  onClick={() => setIsSheetsModalOpen(false)}
                  className="px-4 py-2 font-semibold text-charcoal-500"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl"
                >
                  Simpan &amp; Sinkronkan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

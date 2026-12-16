import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  CalendarPlus,
  CheckCircle2,
  Clock3,
  MessageCircle,
  PhoneOff,
  Send,
  ShieldAlert,
  UserRoundSearch
} from 'lucide-react';
import { openWhatsApp } from '../../utils/whatsapp';

const LOG_KEY = 'pu_salon_followUpLog';
const DAY = 24 * 60 * 60 * 1000;
const THRESHOLDS = [30, 45, 60, 90];

const readLog = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOG_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const daysSince = (dateString) => {
  if (!dateString) return null;
  const time = new Date(dateString).getTime();
  if (Number.isNaN(time)) return null;
  return Math.max(0, Math.floor((Date.now() - time) / DAY));
};

const formatDate = (dateString) => {
  if (!dateString) return '—';
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
};

const buildFollowUpMessage = (customer, idleDays, salonProfile) => {
  const salonName = salonProfile?.name || 'PU Salon & Barbershop';
  const discount = customer.tier === 'Gold' ? '20%' : customer.tier === 'Silver' ? '15%' : '10%';
  return (
    `Halo Kak *${customer.name}* 👋\n\n` +
    `Sudah ${idleDays} hari sejak kunjungan terakhir Kakak di *${salonName}*. Kami kangen! ✨\n\n` +
    `Sebagai member *${customer.tier || 'Standard'}*, Kakak berhak atas *diskon ${discount}* untuk perawatan berikutnya. ` +
    `Poin loyalitas saat ini: *${customer.loyaltyPoints || 0} poin*.\n\n` +
    `Mau sekalian saya bantu jadwalkan? Balas pesan ini dengan tanggal & jam favorit Kakak ya. Sampai jumpa! 💈🤍`
  );
};

export const FollowUpPanel = () => {
  const { customers, salonProfile, setActiveTab, showToast, canRevealPII, isDemoMode } = useApp();
  const [threshold, setThreshold] = useState(45);
  const [log, setLog] = useState(() => isDemoMode ? {} : readLog());
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    setLog(isDemoMode ? {} : readLog());
  }, [isDemoMode]);

  const passive = useMemo(() => {
    return (customers || [])
      .map((customer) => {
        const idleDays = daysSince(customer.lastVisit);
        return { customer, idleDays };
      })
      .filter(({ customer, idleDays }) => {
        if (!customer || (customer.visitCount || 0) <= 0) return false;
        return idleDays !== null && idleDays >= threshold;
      })
      .sort((a, b) => (b.idleDays || 0) - (a.idleDays || 0));
  }, [customers, threshold]);

  const visible = expanded ? passive : passive.slice(0, 5);

  const markContacted = (customerId) => {
    const next = { ...log, [customerId]: new Date().toISOString() };
    setLog(next);
    if (isDemoMode) return;
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(next));
    } catch {
      /* abaikan */
    }
  };

  const handleWhatsApp = (customer, idleDays) => {
    if (isDemoMode) {
      showToast('info', 'Mode Demo', 'Pengiriman WhatsApp dinonaktifkan dalam simulasi.');
      return;
    }
    const message = buildFollowUpMessage(customer, idleDays, salonProfile);
    openWhatsApp(customer.phone, message);
    markContacted(customer.id);
    showToast('success', 'Follow-up Dibuka', `Pesan WhatsApp untuk ${customer.name} siap dikirim.`);
  };

  const contactedRecently = (customerId) => {
    const at = log[customerId];
    if (!at) return null;
    return daysSince(at);
  };

  return (
    <div className="bg-white rounded-3xl border border-ivory-300/80 shadow-soft p-5 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-champagne-500 to-gold-500 text-white flex items-center justify-center shrink-0 shadow-glow-pink">
            <UserRoundSearch className="w-5 h-5" />
          </span>
          <div>
            <div className="text-sm font-bold text-charcoal-900">Follow-up Pelanggan Pasif</div>
            <p className="text-[11px] text-charcoal-500 mt-0.5 max-w-md">
              Pelanggan yang lama tidak berkunjung. Kirim pengingat + promo personal lewat WhatsApp agar mereka kembali.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {THRESHOLDS.map((value) => (
            <button
              key={`followup-${value}`}
              type="button"
              onClick={() => setThreshold(value)}
              className={`px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold border transition ${
                threshold === value
                  ? 'bg-charcoal-900 text-white border-charcoal-900'
                  : 'bg-white text-charcoal-500 border-ivory-300 hover:border-champagne-300'
              }`}
            >
              ≥ {value} hari
            </button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap text-[10.5px]">
        <span className="chip bg-rose-50 text-rose-700 border border-rose-200">
          <Clock3 className="w-3 h-3" /> {passive.length} pelanggan pasif
        </span>
        {!canRevealPII && (
          <span className="chip bg-amber-50 text-amber-800 border border-amber-200">
            <ShieldAlert className="w-3 h-3" /> Nomor HP disembunyikan (mode privasi)
          </span>
        )}
      </div>

      {passive.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-ivory-300 bg-ivory-50/60 py-8 text-center">
          <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
          <div className="text-xs font-bold text-charcoal-800">Semua pelanggan aktif</div>
          <p className="text-[11px] text-charcoal-500 mt-1">
            Tidak ada pelanggan dengan jeda kunjungan ≥ {threshold} hari. Coba turunkan ambang hari.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-ivory-200/80 rounded-2xl border border-ivory-200 overflow-hidden">
          {visible.map(({ customer, idleDays }) => {
            const contacted = contactedRecently(customer.id);
            return (
              <div key={`followup-${customer.id}`} className="px-3.5 py-3 flex items-center gap-3 flex-wrap sm:flex-nowrap">
                <div className="w-9 h-9 rounded-xl bg-champagne-100 text-champagne-800 flex items-center justify-center text-[11px] font-bold shrink-0">
                  {String(customer.name || '?')
                    .split(' ')
                    .map((word) => word[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-charcoal-900 truncate">{customer.name}</span>
                    <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-ivory-100 text-charcoal-500 border border-ivory-200">
                      {customer.tier || 'Standard'}
                    </span>
                    {contacted !== null && contacted <= 14 && (
                      <span className="px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        dihubungi {contacted === 0 ? 'hari ini' : `${contacted} hari lalu`}
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] text-charcoal-400 mt-0.5 truncate">
                    Terakhir {formatDate(customer.lastVisit)} · {customer.visitCount} kunjungan ·{' '}
                    {idleDays} hari tanpa kunjungan
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleWhatsApp(customer, idleDays)}
                    disabled={!canRevealPII || !customer.phone}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold transition disabled:opacity-40"
                    title={canRevealPII ? 'Kirim pesan WhatsApp' : 'Aktifkan mode data lengkap untuk menghubungi'}
                  >
                    {customer.phone && canRevealPII ? <MessageCircle className="w-3 h-3" /> : <PhoneOff className="w-3 h-3" />}
                    Follow-up
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('booking')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg bg-white border border-ivory-300 text-[10.5px] font-bold text-charcoal-700 hover:border-champagne-300 transition"
                  >
                    <CalendarPlus className="w-3 h-3" /> Jadwalkan
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {passive.length > 5 && (
        <button
          type="button"
          onClick={() => setExpanded((value) => !value)}
          className="inline-flex items-center gap-1.5 text-[11px] font-bold text-champagne-700 hover:text-champagne-800"
        >
          {expanded ? 'Tampilkan lebih sedikit' : `Lihat semua ${passive.length} pelanggan pasif`}
          <Send className="w-3 h-3" />
        </button>
      )}
    </div>
  );
};

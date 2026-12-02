import React, { useState, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Wallet,
  Users,
  Award,
  CheckCircle2,
  Clock,
  DollarSign,
  TrendingUp,
  Calendar,
  X,
  Star
} from 'lucide-react';
import { formatIDR } from '../../data/priceList';

export const PayrollModule = () => {
  const {
    staff,
    updateStaff,
    transactions,
    payrollRecords,
    processPayrollPayment
  } = useApp();

  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [payingStaff, setPayingStaff] = useState(null);
  const [payForm, setPayForm] = useState({
    baseSalary: 1500000,
    commissionAmount: 0,
    bonusAmount: 0,
    deductionAmount: 0,
    notes: ''
  });

  const staffMetrics = useMemo(() => {
    return staff.map((member) => {
      const monthTrx = transactions.filter(
        (t) =>
          (t.staffId === member.id || t.staffName === member.name) &&
          String(t.date || '').startsWith(selectedMonth)
      );
      const totalRevenue = monthTrx.reduce((sum, t) => sum + (Number(t.total) || 0), 0);
      const rate = Number(member.commissionRate) || 0.12;
      const estimatedCommission = Math.round(totalRevenue * rate);
      const paidForMonth = payrollRecords.filter(
        (p) => p.staffId === member.id && p.periodMonth === selectedMonth
      );
      const totalPaidMonth = paidForMonth.reduce((s, p) => s + (Number(p.totalPaid) || 0), 0);

      return {
        ...member,
        trxCount: monthTrx.length,
        totalRevenue,
        rate,
        estimatedCommission,
        isPaid: paidForMonth.length > 0,
        totalPaidMonth
      };
    });
  }, [staff, transactions, payrollRecords, selectedMonth]);

  const totalCommissionEst = staffMetrics.reduce((s, m) => s + m.estimatedCommission, 0);
  const totalRevenueHandled = staffMetrics.reduce((s, m) => s + m.totalRevenue, 0);
  const totalPayrollMonth = staffMetrics.reduce((s, m) => s + m.totalPaidMonth, 0);

  const openPayModal = (member) => {
    setPayingStaff(member);
    setPayForm({
      baseSalary: 1500000,
      commissionAmount: member.estimatedCommission,
      bonusAmount: 0,
      deductionAmount: 0,
      notes: `Gaji & komisi (${Math.round(member.rate * 100)}%) periode ${selectedMonth}`
    });
  };

  const handlePaySubmit = (e) => {
    e.preventDefault();
    if (!payingStaff) return;
    processPayrollPayment({
      staffId: payingStaff.id,
      staffName: payingStaff.name,
      periodMonth: selectedMonth,
      baseSalary: payForm.baseSalary,
      commissionAmount: payForm.commissionAmount,
      bonusAmount: payForm.bonusAmount,
      deductionAmount: payForm.deductionAmount,
      notes: payForm.notes
    });
    setPayingStaff(null);
  };

  const previewTotal = Math.max(
    0,
    (Number(payForm.baseSalary) || 0) +
      (Number(payForm.commissionAmount) || 0) +
      (Number(payForm.bonusAmount) || 0) -
      (Number(payForm.deductionAmount) || 0)
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-champagne-500 to-gold-500 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif text-lg font-bold text-charcoal-900">Komisi, Shift &amp; Penggajian Staf</h2>
            <p className="text-xs text-charcoal-500 mt-0.5">
              Hitung komisi otomatis dari transaksi POS dan catat pembayaran gaji langsung ke Laporan Keuangan.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Calendar className="w-4 h-4 text-charcoal-400" />
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl text-xs font-bold text-charcoal-800"
          />
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">Omzet Ditangani Staf</div>
            <div className="text-2xl font-serif font-bold text-charcoal-900 mt-1">{formatIDR(totalRevenueHandled)}</div>
            <div className="text-[11px] text-charcoal-500">Periode {selectedMonth}</div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-blue-100 text-blue-700 flex items-center justify-center">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">Estimasi Total Komisi</div>
            <div className="text-2xl font-serif font-bold text-champagne-700 mt-1">{formatIDR(totalCommissionEst)}</div>
            <div className="text-[11px] text-charcoal-500">Sesuai rate komisi per stylist</div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-champagne-100 text-champagne-800 flex items-center justify-center">
            <Award className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold text-charcoal-400 uppercase tracking-wider">Total Gaji Dibayarkan</div>
            <div className="text-2xl font-serif font-bold text-emerald-700 mt-1">{formatIDR(totalPayrollMonth)}</div>
            <div className="text-[11px] text-emerald-600 font-semibold">Otomatis masuk jurnal pengeluaran</div>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Staff Commission & Status Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {staffMetrics.map((m) => (
          <div key={m.id} className="bg-white p-5 rounded-3xl border border-ivory-300/80 shadow-soft flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img src={m.avatar} alt={m.name} className="w-12 h-12 rounded-2xl object-cover ring-2 ring-champagne-200 shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-charcoal-900 truncate">{m.name}</h3>
                    <p className="text-[11px] text-charcoal-500 truncate">{m.role}</p>
                    <div className="flex items-center gap-2 mt-1 text-[10px]">
                      <span className="inline-flex items-center gap-0.5 text-amber-600 font-bold">
                        <Star className="w-3 h-3 fill-amber-500" /> {m.rating}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-champagne-100 text-champagne-800 font-bold">
                        Komisi {Math.round(m.rate * 100)}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-ivory-100/80">
                  <div className="text-[10px] text-charcoal-500">Transaksi ({selectedMonth})</div>
                  <div className="font-bold text-charcoal-900 mt-0.5">{m.trxCount} nota</div>
                </div>
                <div className="p-2.5 rounded-xl bg-ivory-100/80">
                  <div className="text-[10px] text-charcoal-500">Omzet Ditangani</div>
                  <div className="font-bold text-charcoal-900 mt-0.5">{formatIDR(m.totalRevenue)}</div>
                </div>
              </div>

              <div className="mt-3 p-3 rounded-2xl bg-champagne-50/70 border border-champagne-200 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-champagne-900">Estimasi Komisi:</span>
                <span className="font-serif font-bold text-sm text-champagne-800">{formatIDR(m.estimatedCommission)}</span>
              </div>

              {/* Status Ketersediaan / Shift */}
              <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
                <span className="text-charcoal-500 font-medium">Status Kehadiran:</span>
                <select
                  value={m.status || 'available'}
                  onChange={(e) => updateStaff(m.id, { status: e.target.value })}
                  className="px-2.5 py-1 rounded-lg bg-ivory-100 border border-ivory-300 font-bold text-charcoal-800 text-[11px]"
                >
                  <option value="available">Tersedia (Masuk)</option>
                  <option value="busy">Sedang Melayani</option>
                  <option value="off">Libur / Cuti</option>
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-ivory-200 flex items-center justify-between gap-2">
              {m.isPaid ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" /> Dibayar ({formatIDR(m.totalPaidMonth)})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700">
                  <Clock className="w-3.5 h-3.5" /> Belum dibayar
                </span>
              )}
              <button
                onClick={() => openPayModal(m)}
                className="px-3.5 py-2 rounded-xl bg-charcoal-900 hover:bg-charcoal-800 text-ivory-50 text-[11px] font-bold transition-colors"
              >
                {m.isPaid ? 'Bayar Tambahan' : 'Proses Gaji'}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Payroll History Table */}
      <div className="bg-white rounded-3xl border border-ivory-300/80 shadow-soft p-5">
        <h3 className="font-serif text-base font-bold text-charcoal-900 mb-3 flex items-center gap-2">
          <Users className="w-4 h-4 text-champagne-700" />
          Riwayat Pembayaran Gaji &amp; Komisi
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-ivory-200 text-[10px] font-bold uppercase tracking-wider text-charcoal-400">
                <th className="py-2.5 px-3">Tanggal</th>
                <th className="py-2.5 px-3">Periode</th>
                <th className="py-2.5 px-3">Nama Staf</th>
                <th className="py-2.5 px-3 text-right">Gaji Pokok</th>
                <th className="py-2.5 px-3 text-right">Komisi</th>
                <th className="py-2.5 px-3 text-right">Bonus</th>
                <th className="py-2.5 px-3 text-right">Potongan</th>
                <th className="py-2.5 px-3 text-right">Total Dibayar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {payrollRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-ivory-50/60">
                  <td className="py-2.5 px-3 text-charcoal-500">{rec.paidDate}</td>
                  <td className="py-2.5 px-3 font-semibold text-charcoal-700">{rec.periodMonth}</td>
                  <td className="py-2.5 px-3 font-bold text-charcoal-900">{rec.staffName}</td>
                  <td className="py-2.5 px-3 text-right">{formatIDR(rec.baseSalary)}</td>
                  <td className="py-2.5 px-3 text-right text-champagne-700 font-semibold">{formatIDR(rec.commissionAmount)}</td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">{formatIDR(rec.bonusAmount)}</td>
                  <td className="py-2.5 px-3 text-right text-rose-600">{formatIDR(rec.deductionAmount)}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-charcoal-900">{formatIDR(rec.totalPaid)}</td>
                </tr>
              ))}
              {payrollRecords.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-charcoal-400">
                    Belum ada riwayat pembayaran gaji &amp; komisi. Klik "Proses Gaji" pada kartu staf di atas.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Proses Pembayaran Gaji */}
      {payingStaff && (
        <div className="fixed inset-0 bg-charcoal-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-ivory-200 space-y-4">
            <div className="flex items-center justify-between border-b border-ivory-200 pb-3">
              <div>
                <h3 className="font-serif font-bold text-lg text-charcoal-900">Proses Gaji &amp; Komisi</h3>
                <p className="text-xs text-charcoal-500">{payingStaff.name} · Periode {selectedMonth}</p>
              </div>
              <button onClick={() => setPayingStaff(null)} className="p-1.5 rounded-xl text-charcoal-400 hover:bg-ivory-100">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePaySubmit} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Gaji Pokok (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={payForm.baseSalary}
                    onChange={(e) => setPayForm((p) => ({ ...p, baseSalary: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Komisi Penjualan (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={payForm.commissionAmount}
                    onChange={(e) => setPayForm((p) => ({ ...p, commissionAmount: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Bonus / Tip (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={payForm.bonusAmount}
                    onChange={(e) => setPayForm((p) => ({ ...p, bonusAmount: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Potongan / Kasbon (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={payForm.deductionAmount}
                    onChange={(e) => setPayForm((p) => ({ ...p, deductionAmount: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-charcoal-700 mb-1">Catatan</label>
                <input
                  type="text"
                  value={payForm.notes}
                  onChange={(e) => setPayForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
              </div>

              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                <span className="font-bold text-emerald-900">Total Dibayarkan:</span>
                <span className="font-serif text-base font-extrabold text-emerald-800">{formatIDR(previewTotal)}</span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayingStaff(null)} className="px-4 py-2 font-semibold text-charcoal-500">
                  Batal
                </button>
                <button type="submit" className="px-5 py-2 bg-champagne-500 hover:bg-champagne-400 text-charcoal-900 font-bold rounded-xl shadow-gold">
                  Bayar &amp; Catat ke Keuangan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

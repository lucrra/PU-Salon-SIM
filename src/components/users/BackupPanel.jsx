import React, { useRef, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  ArchiveRestore,
  CheckCircle2,
  Database,
  Download,
  HardDriveDownload,
  Loader2,
  ShieldAlert,
  UploadCloud
} from 'lucide-react';
import { buildBackup, downloadBackup, formatBytes, parseBackupFile, restoreBackup } from '../../utils/backup';

const LAST_BACKUP_KEY = 'pu_salon_lastBackupAt';

const readLastBackup = () => {
  try {
    return localStorage.getItem(LAST_BACKUP_KEY) || '';
  } catch {
    return '';
  }
};

const formatDate = (iso) => {
  if (!iso) return 'Belum pernah';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Belum pernah';
  return date.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

export const BackupPanel = () => {
  const { canRevealPII, isDemoMode, showToast } = useApp();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState(() => {
    if (isDemoMode || !canRevealPII) return null;
    try {
      const preview = buildBackup();
      return { keyCount: preview.keyCount, sizeBytes: preview.sizeBytes };
    } catch {
      return null;
    }
  });
  const [pending, setPending] = useState(null);
  const [lastBackup, setLastBackup] = useState(readLastBackup);

  if (!canRevealPII) {
    return (
      <div className="bg-white rounded-2xl border border-ivory-300/80 shadow-soft px-5 py-4 flex items-start gap-3">
        <span className="w-9 h-9 rounded-xl bg-ivory-100 text-charcoal-400 flex items-center justify-center shrink-0">
          <ShieldAlert className="w-5 h-5" />
        </span>
        <div>
          <div className="text-xs font-bold text-charcoal-900">Cadangan Data (Backup)</div>
          <p className="text-[11px] text-charcoal-500 mt-0.5">
            Hanya Owner/Admin yang dapat mengunduh atau memulihkan cadangan data operasional.
          </p>
        </div>
      </div>
    );
  }

  const refreshSummary = () => {
    try {
      const preview = buildBackup();
      setSummary({ keyCount: preview.keyCount, sizeBytes: preview.sizeBytes });
    } catch {
      setSummary(null);
    }
  };

  const handleDownload = () => {
    try {
      downloadBackup();
      const now = new Date().toISOString();
      try {
        localStorage.setItem(LAST_BACKUP_KEY, now);
      } catch {
        /* abaikan */
      }
      setLastBackup(now);
      refreshSummary();
      showToast('success', 'Backup Diunduh', 'Berkas cadangan berisi seluruh data salon tersimpan di folder Unduhan.');
    } catch (error) {
      showToast('error', 'Backup Gagal', error.message || 'Tidak dapat membuat berkas cadangan.');
    }
  };

  const handlePickFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const parsed = await parseBackupFile(file);
      setPending({ ...parsed, fileName: file.name });
      showToast('info', 'Berkas Terbaca', 'Periksa ringkasan lalu konfirmasi untuk memulihkan data.');
    } catch (error) {
      setPending(null);
      showToast('error', 'Berkas Tidak Valid', error.message || 'Backup tidak dapat dibaca.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = () => {
    if (!pending) return;
    const confirmed = window.confirm(
      'Pulihkan data dari berkas ini? Data saat ini (pelanggan, transaksi, stok, pengaturan) akan ditimpa dengan isi cadangan.'
    );
    if (!confirmed) return;

    setBusy(true);
    try {
      const count = restoreBackup(pending.data, { replace: true });
      showToast('success', 'Data Dipulihkan', `${count} kumpulan data berhasil dimuat. Halaman akan dimuat ulang…`);
      setPending(null);
      window.setTimeout(() => window.location.reload(), 1100);
    } catch (error) {
      setBusy(false);
      showToast('error', 'Pemulihan Gagal', error.message || 'Data tidak dapat dipulihkan.');
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-ivory-300/80 shadow-soft p-5 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-xl bg-gradient-to-tr from-champagne-500 to-gold-500 text-white flex items-center justify-center shrink-0 shadow-glow-pink">
            <HardDriveDownload className="w-5 h-5" />
          </span>
          <div>
            <div className="text-sm font-bold text-charcoal-900">Cadangan & Pemulihan Data</div>
            <p className="text-[11px] text-charcoal-500 mt-0.5 max-w-md">
              Simpan seluruh data salon (pelanggan, transaksi, stok, keuangan, pengaturan) dalam satu berkas, lalu
              pulihkan kapan saja saat ganti perangkat atau sebelum reset.
            </p>
          </div>
        </div>
        <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="w-3 h-3" /> Lokal & privat
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="rounded-xl bg-ivory-50 border border-ivory-200 px-3 py-2">
          <div className="text-[9px] font-bold uppercase tracking-wider text-charcoal-400 flex items-center gap-1">
            <Database className="w-3 h-3" /> Data tersimpan
          </div>
          <div className="text-xs font-bold text-charcoal-800 mt-0.5">
            {summary ? `${summary.keyCount} kelompok` : 'Tidak terbaca'}
          </div>
        </div>
        <div className="rounded-xl bg-ivory-50 border border-ivory-200 px-3 py-2">
          <div className="text-[9px] font-bold uppercase tracking-wider text-charcoal-400">Perkiraan ukuran</div>
          <div className="text-xs font-bold text-charcoal-800 mt-0.5">
            {summary ? formatBytes(summary.sizeBytes) : '—'}
          </div>
        </div>
        <div className="rounded-xl bg-ivory-50 border border-ivory-200 px-3 py-2">
          <div className="text-[9px] font-bold uppercase tracking-wider text-charcoal-400">Backup terakhir</div>
          <div className="text-xs font-bold text-charcoal-800 mt-0.5">{formatDate(lastBackup)}</div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2.5">
        <button
          type="button"
          onClick={handleDownload}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-charcoal-900 text-white text-[11px] font-bold hover:bg-charcoal-800 transition"
        >
          <Download className="w-3.5 h-3.5" /> Unduh Backup (.json)
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-ivory-300 text-[11px] font-bold text-charcoal-700 hover:border-champagne-300 hover:bg-champagne-50 transition disabled:opacity-50"
        >
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
          Pilih Berkas untuk Dipulihkan
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={handlePickFile} />
      </div>

      {pending && (
        <div className="rounded-xl border border-champagne-200 bg-champagne-50/70 px-3.5 py-3 space-y-2">
          <div className="flex items-center gap-2 text-[11px] font-bold text-champagne-900">
            <ArchiveRestore className="w-4 h-4" /> Siap dipulihkan: {pending.fileName}
          </div>
          <div className="text-[10.5px] text-champagne-800 leading-relaxed">
            Berisi {pending.meta.keyCount} kelompok data ({formatBytes(pending.meta.sizeBytes)}), dicadangkan{' '}
            {formatDate(pending.meta.exportedAt)}.
            {pending.meta.origin ? ` Dari ${pending.meta.origin}.` : ''}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestore}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-charcoal-900 text-white text-[10.5px] font-bold disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ArchiveRestore className="w-3 h-3" />}
              Pulihkan Sekarang
            </button>
            <button
              type="button"
              onClick={() => setPending(null)}
              disabled={busy}
              className="px-3 py-2 rounded-lg bg-white border border-ivory-300 text-[10.5px] font-bold text-charcoal-600 disabled:opacity-50"
            >
              Batalkan
            </button>
          </div>
        </div>
      )}

      <p className="text-[10px] text-charcoal-400 leading-relaxed">
        Tips: unduh backup secara rutin, misalnya setiap akhir bulan. Berkas backup hanya tersimpan di perangkat Anda
        dan tidak diunggah ke server mana pun.
      </p>
    </div>
  );
};

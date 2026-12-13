// Utilitas cadangkan (backup) & pulihkan (restore) seluruh data PU Salon.
// Seluruh state aplikasi disimpan di localStorage dengan awalan "pu_salon_".
// Backup menyalin semua kunci tersebut ke satu berkas JSON yang bisa diunduh
// dan dipulihkan kembali kapan saja (mis. pindah perangkat atau sebelum reset).

const PREFIX = 'pu_salon_';
const APP_ID = 'PU Salon & Barbershop';
const FORMAT_VERSION = 1;

const isStorageAvailable = () => {
  try {
    const probe = '__pu_salon_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
};

const collectKeys = () => {
  const keys = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (key && key.startsWith(PREFIX)) keys.push(key);
  }
  return keys.sort();
};

// Bangun objek backup (tanpa langsung mengunduh) — dipakai juga untuk pratinjau.
export const buildBackup = () => {
  if (!isStorageAvailable()) {
    throw new Error('Penyimpanan lokal tidak tersedia di peramban ini.');
  }

  const data = {};
  const keys = collectKeys();
  keys.forEach((key) => {
    data[key] = localStorage.getItem(key);
  });

  return {
    app: APP_ID,
    format: 'pu-salon-backup',
    version: FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    keyCount: keys.length,
    sizeBytes: JSON.stringify(data).length,
    data
  };
};

const timestampSlug = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
};

// Unduh backup sebagai berkas .json.
export const downloadBackup = () => {
  const backup = buildBackup();
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pu-salon-backup-${timestampSlug()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return backup;
};

// Validasi isi berkas sebelum dipulihkan agar tidak menimpa data dengan sampah.
export const parseBackupFile = async (file) => {
  if (!file) throw new Error('Berkas backup tidak ditemukan.');
  if (file.size > 8 * 1024 * 1024) throw new Error('Ukuran berkas terlalu besar (maksimal 8 MB).');

  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('Berkas bukan JSON yang valid.');
  }

  if (!parsed || parsed.format !== 'pu-salon-backup' || typeof parsed.data !== 'object' || parsed.data === null) {
    throw new Error('Berkas ini bukan backup PU Salon yang dikenali.');
  }

  const keys = Object.keys(parsed.data);
  if (keys.length === 0) throw new Error('Backup tidak berisi data apa pun.');
  const invalid = keys.find((key) => !key.startsWith(PREFIX) || typeof parsed.data[key] !== 'string');
  if (invalid) throw new Error(`Data backup tidak valid pada kunci "${invalid}".`);

  return {
    meta: {
      exportedAt: parsed.exportedAt || null,
      origin: parsed.origin || '',
      keyCount: keys.length,
      sizeBytes: JSON.stringify(parsed.data).length
    },
    data: parsed.data
  };
};

// Pulihkan data dari objek hasil parseBackupFile ke localStorage.
// opsional: hapus kunci pu_salon_ lama yang tidak ada di backup agar kondisi
// kembali persis seperti saat dicadangkan.
export const restoreBackup = (data, { replace = true } = {}) => {
  if (!isStorageAvailable()) {
    throw new Error('Penyimpanan lokal tidak tersedia di peramban ini.');
  }
  if (!data || typeof data !== 'object') {
    throw new Error('Data backup tidak valid.');
  }

  if (replace) {
    collectKeys().forEach((key) => {
      if (!(key in data)) localStorage.removeItem(key);
    });
  }

  Object.entries(data).forEach(([key, value]) => {
    if (typeof value === 'string') localStorage.setItem(key, value);
  });

  return Object.keys(data).length;
};

export const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
};

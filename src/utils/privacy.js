/**
 * Utilitas privasi & keamanan data.
 *
 * Catatan: masking di sisi klien hanya melindungi tampilan (mencegah PII
 * terlihat sekilas / saat layar dibagikan). Untuk penegakan akses yang
 * sesungguhnya, data pelanggan harus disimpan di backend dengan otorisasi
 * per-field. Lihat SECURITY.md.
 */

const HIDDEN = '••••';

/** Samarkan nomor HP/WA: 0812-3456-7890 -> 0812-••••-7890 */
export const maskPhone = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 7) return `${HIDDEN}${HIDDEN}`;
  return `${digits.slice(0, 4)}-${HIDDEN}-${digits.slice(-4)}`;
};

/** Samarkan email: owner@pusalon.co.id -> o••••@pusalon.co.id */
export const maskEmail = (value) => {
  const raw = String(value ?? '').trim();
  if (!raw) return '—';
  const at = raw.indexOf('@');
  if (at < 1) return HIDDEN;
  const local = raw.slice(0, at);
  const domain = raw.slice(at + 1);
  return `${local.slice(0, 1)}${HIDDEN}@${domain}`;
};

/** Samarkan alamat lengkap. */
export const maskAddress = (value) => {
  if (!String(value ?? '').trim()) return '—';
  return `${HIDDEN}${HIDDEN}${HIDDEN} (alamat disembunyikan)`;
};

/** Samarkan tanggal lahir. */
export const maskBirthday = (value) => (String(value ?? '').trim() ? `${HIDDEN} ${HIDDEN} ${HIDDEN}` : '—');

/**
 * Netralkan sel CSV agar aman dari formula injection saat dibuka di
 * Excel/Google Sheets (mis. nama diawali "=", "+", "-", "@").
 */
export const escapeCSVCell = (value) => {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

/** Bangun isi CSV (UTF-8 BOM agar karakter Indonesia tampil benar di Excel). */
export const buildCSV = (headers, rows) => {
  const headerLine = headers.map(escapeCSVCell).join(',');
  const rowLines = rows.map((row) => row.map(escapeCSVCell).join(','));
  return '\uFEFF' + [headerLine, ...rowLines].join('\r\n');
};

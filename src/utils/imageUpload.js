// Helper unggah & kompresi gambar untuk menu/layanan.
// Gambar disimpan sebagai data URL (base64) agar tetap ringan di localStorage
// maupun di API D1. Ukuran maksimum sisi terpanjang 900px, kualitas JPEG 0.82.

export const MAX_IMAGE_SOURCE_BYTES = 8 * 1024 * 1024; // 8 MB file asli
export const MAX_IMAGE_RESULT_BYTES = 380 * 1024; // ±380 KB setelah dikompres

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('File gambar tidak dapat dibuka.'));
    img.onload = () => resolve(img);
    img.src = src;
  });

export const estimateDataUrlBytes = (dataUrl) => {
  if (!dataUrl || typeof dataUrl !== 'string') return 0;
  const base64 = dataUrl.split(',')[1] || '';
  return Math.round((base64.length * 3) / 4);
};

export const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
};

// Ubah file gambar pilihan pengguna menjadi data URL JPEG terkompresi.
export const compressImageFile = async (file, { maxSize = 900, quality = 0.82 } = {}) => {
  if (!file) throw new Error('Tidak ada file yang dipilih.');
  if (!String(file.type || '').startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, atau WebP).');
  }
  if (file.size > MAX_IMAGE_SOURCE_BYTES) {
    throw new Error(`Ukuran gambar terlalu besar (${formatBytes(file.size)}). Maksimal ${formatBytes(MAX_IMAGE_SOURCE_BYTES)}.`);
  }

  const dataUrl = await readAsDataUrl(file);
  const img = await loadImage(dataUrl);

  const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round((img.width || 1) * scale));
  const height = Math.max(1, Math.round((img.height || 1) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pengolahan gambar.');

  // Latar putih agar PNG transparan tetap terlihat rapi saat dijadikan JPEG.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let result = canvas.toDataURL('image/jpeg', quality);
  let estimate = estimateDataUrlBytes(result);

  // Kompres ulang otomatis jika hasilnya masih terlalu besar.
  let currentQuality = quality;
  let currentMax = maxSize;
  while (estimate > MAX_IMAGE_RESULT_BYTES && currentQuality > 0.4) {
    currentQuality = Math.max(0.4, currentQuality - 0.12);
    currentMax = Math.round(currentMax * 0.85);
    const nextScale = Math.min(1, currentMax / Math.max(img.width || 1, img.height || 1));
    canvas.width = Math.max(1, Math.round((img.width || 1) * nextScale));
    canvas.height = Math.max(1, Math.round((img.height || 1) * nextScale));
    const nextCtx = canvas.getContext('2d');
    nextCtx.fillStyle = '#ffffff';
    nextCtx.fillRect(0, 0, canvas.width, canvas.height);
    nextCtx.drawImage(img, 0, 0, canvas.width, canvas.height);
    result = canvas.toDataURL('image/jpeg', currentQuality);
    estimate = estimateDataUrlBytes(result);
  }

  return { dataUrl: result, bytes: estimate, width: canvas.width, height: canvas.height };
};

/**
 * Utilitas integrasi WhatsApp (deep-link wa.me) untuk PU Salon & Barbershop.
 * Tidak memerlukan API key/server tambahan; membuka WhatsApp Web/App secara langsung.
 */

export const normalizeIndoPhone = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
};

export const openWhatsApp = (phone, message) => {
  const normalized = normalizeIndoPhone(phone);
  const encoded = encodeURIComponent(message || '');
  const url = normalized
    ? `https://wa.me/${normalized}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  window.open(url, '_blank', 'noopener,noreferrer');
};

export const buildReceiptMessage = (receipt, salonProfile) => {
  const itemsText = (receipt.items || [])
    .map(i => `- ${i.name} (${i.qty}x) = Rp ${Number(i.subtotal || 0).toLocaleString('id-ID')}`)
    .join('\n');

  return (
    `*${salonProfile?.name || 'PU SALON & BARBERSHOP'}*\n` +
    `No. Nota: ${receipt.invoiceNo}\n` +
    `Tanggal: ${new Date(receipt.date).toLocaleString('id-ID')}\n` +
    `Pelanggan: ${receipt.customerName}\n` +
    `Stylist: ${receipt.staffName}\n\n` +
    `*RINCIAN ITEM:*\n${itemsText}\n\n` +
    `Subtotal: Rp ${Number(receipt.subtotal || 0).toLocaleString('id-ID')}\n` +
    (receipt.discount > 0
      ? `Diskon (${receipt.discountReason || 'Promo'}): -Rp ${Number(receipt.discount).toLocaleString('id-ID')}\n`
      : '') +
    `*TOTAL: Rp ${Number(receipt.total || 0).toLocaleString('id-ID')}*\n` +
    `Metode Bayar: ${String(receipt.paymentMethod || 'cash').toUpperCase()} (LUNAS)\n` +
    (receipt.customerId
      ? `Poin CRM: +${receipt.pointsEarned || 0} poin${receipt.tierUpgraded ? ` (Naik ke ${receipt.tierAfter})` : ''}\n`
      : '') +
    `\nTerima kasih sudah mempercayakan penampilan Anda kepada *${salonProfile?.name || 'PU Salon & Barbershop'}* 🤍\n` +
    `Setiap kunjungan Anda sangat berarti — sampai jumpa lagi! ✨`
  );
};

export const buildBookingReminderMessage = (apt, salonProfile) => {
  const servicesText = Array.isArray(apt.serviceNames) ? apt.serviceNames.join(', ') : (apt.serviceNames || 'Layanan Salon');
  return (
    `Halo Kak *${apt.customerName}* 👋\n\n` +
    `Kami dari *${salonProfile?.name || 'PU Salon & Barbershop'}* ingin mengingatkan jadwal reservasi Anda:\n` +
    `📅 Tanggal: ${apt.date}\n` +
    `⏰ Jam: ${apt.startTime} - ${apt.endTime} WIB\n` +
    `✂️ Layanan: ${servicesText}\n` +
    `👤 Stylist/Barber: ${apt.staffName || '-'}\n\n` +
    `Lokasi: ${salonProfile?.address || 'Jl. Maera Sari No.11, Semarang'}\n` +
    `Mohon konfirmasi jika ada perubahan jadwal ya Kak. Sampai jumpa! ✨`
  );
};

export const buildCustomerPromoMessage = (customer, birthdayStatus, salonProfile) => {
  const salonName = salonProfile?.name || 'PU Salon & Barbershop';
  if (birthdayStatus?.isToday || birthdayStatus?.isThisMonth) {
    return (
      `Selamat Ulang Tahun, Kak *${customer.name}*! 🎂✨\n\n` +
      `Sebagai member *${customer.tier || 'Standard'}* di *${salonName}*, nikmati *Diskon Spesial Ulang Tahun 15%* untuk semua perawatan rambut & barber bulan ini!\n\n` +
      `Yuk booking jadwal perawatan Anda sekarang sebelum akhir bulan. Kami tunggu kehadirannya ya Kak! 💇‍♀️💈`
    );
  }
  return (
    `Halo Kak *${customer.name}* 👋\n\n` +
    `Terima kasih telah menjadi pelanggan setia *${salonName}* (Tier: *${customer.tier || 'Standard'}*).\n` +
    `Saat ini Kakak memiliki *${customer.loyaltyPoints || 0} poin loyalitas*. Yuk manfaatkan untuk perawatan berikutnya! ✨`
  );
};

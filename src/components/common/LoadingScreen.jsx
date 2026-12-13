import React from 'react';

/**
 * Transisi singkat setelah login berhasil.
 * Latar putih polos, logo asli (cyan), progress bar pink ±1 detik.
 * Hanya dipakai sekali saat perpindahan dari halaman login ke dashboard.
 */
export const LoadingScreen = ({ fading = false }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Menyiapkan dashboard"
      className={`fixed inset-0 z-[80] flex items-center justify-center bg-white transition-opacity duration-200 ease-out ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="flex flex-col items-center text-center px-6">
        <img
          src="/logo.png"
          alt="PU Salon & Barbershop"
          className="w-24 h-24 object-contain splash-float"
        />
        <div className="mt-3.5 font-display text-2xl font-extrabold tracking-tight text-charcoal-900">
          PU SALON
        </div>
        <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.3em] text-champagne-600">
          &amp; BARBERSHOP
        </div>

        <div className="mt-6 text-xs font-semibold text-charcoal-600">
          Menyiapkan dashboard&hellip;
        </div>
        <div className="mt-3 h-1.5 w-[216px] rounded-full bg-ivory-200 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-champagne-500 to-champagne-400 splash-progress" />
        </div>
        <div className="mt-3.5 text-[10px] text-charcoal-400">
          Menyiapkan data salon Anda
        </div>
      </div>
    </div>
  );
};

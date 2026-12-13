import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Camera, Sparkles } from 'lucide-react';
import { priceLabel } from '../../data/priceList';

const BOOK_CSS = `
.bk-perspective { perspective: 1800px; }
.bk-spread { transform-style: preserve-3d; transition: transform .3s ease; }
.bk-flip-next { animation: bkNext .45s cubic-bezier(.22,.61,.36,1); }
.bk-flip-prev { animation: bkPrev .45s cubic-bezier(.22,.61,.36,1); }
@keyframes bkNext {
  from { opacity: .25; transform: rotateY(-14deg) translateX(22px); }
  to { opacity: 1; transform: rotateY(0) translateX(0); }
}
@keyframes bkPrev {
  from { opacity: .25; transform: rotateY(14deg) translateX(-22px); }
  to { opacity: 1; transform: rotateY(0) translateX(0); }
}
.bk-left { border-radius: 22px 0 0 22px; background: #fffdf7; }
.bk-right { border-radius: 0 22px 22px 0; background: #fffdfa; }
.bk-left::after {
  content: ''; position: absolute; top: 0; right: 0; bottom: 0; width: 26px;
  background: linear-gradient(to right, rgba(70,45,90,0), rgba(70,45,90,.10));
  pointer-events: none;
}
@media (max-width: 899px) {
  .bk-left { border-radius: 22px 22px 0 0; }
  .bk-right { border-radius: 0 0 22px 22px; }
  .bk-left::after { display: none; }
}
`;

export const BookMenu = ({
  categories = [],
  priceCategoryImages = {},
  canManage = false,
  onImage,
  onPickImage,
  onBookNow,
  IconFor
}) => {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState('next');
  const listRef = useRef(null);

  useEffect(() => {
    if (index > categories.length - 1) setIndex(Math.max(0, categories.length - 1));
  }, [categories.length, index]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [index]);

  if (!categories.length) {
    return (
      <div className="surface p-10 text-center text-sm text-charcoal-500">
        Belum ada layanan pada kategori ini.
      </div>
    );
  }

  const category = categories[Math.min(index, categories.length - 1)];
  const Icon = IconFor ? IconFor(category.id) : BookOpen;
  const coverImage = priceCategoryImages[category.id] || category.image;
  const itemCount = category.groups.reduce((sum, group) => sum + group.items.length, 0);

  const go = (nextIndex) => {
    if (nextIndex < 0 || nextIndex > categories.length - 1) return;
    setDirection(nextIndex > index ? 'next' : 'prev');
    setIndex(nextIndex);
  };

  return (
    <div className="space-y-4">
      <style>{BOOK_CSS}</style>

      <div className="bk-perspective">
        <div
          key={category.id}
          className={`bk-spread grid grid-cols-1 md:grid-cols-2 rounded-[22px] overflow-hidden shadow-luxury border border-ivory-300 ${
            direction === 'next' ? 'bk-flip-next' : 'bk-flip-prev'
          }`}
        >
          {/* Halaman kiri: sampul kategori */}
          <div className="bk-left relative min-h-[300px] md:min-h-[520px] p-6 md:p-7 flex flex-col justify-between overflow-hidden">
            {coverImage && (
              <>
                <img
                  src={coverImage}
                  alt={`Gambar ${category.name}`}
                  className="absolute inset-0 w-full h-full object-cover"
                  onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-charcoal-950/92 via-charcoal-900/60 to-charcoal-900/25" />
              </>
            )}

            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="chip bg-white/20 border border-white/25 text-white backdrop-blur">
                <BookOpen className="w-3 h-3" /> {category.code}
              </span>
              {canManage && (
                <label className="chip bg-white/20 border border-white/30 text-white cursor-pointer hover:bg-white/35 transition-colors">
                  <Camera className="w-3 h-3" /> Ganti cover
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (onPickImage) onPickImage(file, (dataUrl) => onImage?.(category.id, dataUrl));
                    }}
                  />
                </label>
              )}
            </div>

            <div className="relative z-10 text-white">
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur flex items-center justify-center mb-3">
                <Icon className="w-6 h-6" />
              </div>
              <h3 className="font-display text-2xl md:text-3xl font-extrabold leading-tight drop-shadow">{category.name}</h3>
              <p className="text-[11px] text-white/70 mt-1.5">
                {itemCount} pilihan layanan · halaman {index + 1} dari {categories.length}
              </p>
              {onBookNow && (
                <button onClick={onBookNow} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white text-charcoal-900 text-[11px] font-bold px-3.5 py-2 hover:bg-champagne-100 transition">
                  Booking layanan ini <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Halaman kanan: daftar harga */}
          <div ref={listRef} className="bk-right relative md:min-h-[520px] max-h-[520px] overflow-y-auto scroll-thin px-5 md:px-7 py-5">
            <div className="flex items-center justify-between border-b border-ivory-200 pb-3">
              <div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-champagne-700">
                <Sparkles className="w-3.5 h-3.5" /> Daftar Harga
              </div>
              <span className="text-[10px] text-charcoal-400">{itemCount} item</span>
            </div>

            {category.groups.map((group, groupIndex) => (
              <div key={`${category.id}-book-group-${groupIndex}`} className="pt-3">
                {group.label && (
                  <div className="text-[9px] font-extrabold uppercase tracking-[0.16em] text-charcoal-400 mb-1.5">
                    {group.label}
                  </div>
                )}
                <div className="divide-y divide-ivory-200/70">
                  {group.items.map((item, itemIndex) => (
                    <div key={`${category.id}-book-item-${groupIndex}-${itemIndex}`} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-[12px] font-semibold text-charcoal-800 leading-snug">
                          {item.detail || 'Layanan standar'}
                        </div>
                        {item.variant && (
                          <div className="text-[9px] text-charcoal-400 mt-0.5">{item.variant}</div>
                        )}
                      </div>
                      <div className="shrink-0 font-display text-[13px] font-bold text-charcoal-900">
                        {priceLabel(item)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            <div className="mt-4 pt-3 border-t border-dashed border-ivory-300 text-[9.5px] text-charcoal-400 leading-relaxed">
              Harga dapat berubah sewaktu-waktu. Konsultasikan kondisi rambut dengan stylist sebelum treatment.
            </div>
          </div>
        </div>
      </div>

      {/* Kontrol halaman */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div className="flex items-center gap-2">
          <button
            onClick={() => go(index - 1)}
            disabled={index === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-ivory-300 text-[11px] font-bold text-charcoal-700 disabled:opacity-40"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Sebelumnya
          </button>
          <button
            onClick={() => go(index + 1)}
            disabled={index >= categories.length - 1}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-charcoal-900 text-white text-[11px] font-bold disabled:opacity-40"
          >
            Berikutnya <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {categories.map((cat, catIndex) => (
            <button
              key={`book-dot-${cat.id}`}
              onClick={() => go(catIndex)}
              title={cat.name}
              className={`h-2 rounded-full transition-all ${
                catIndex === index ? 'w-6 bg-champagne-600' : 'w-2 bg-ivory-300 hover:bg-champagne-300'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

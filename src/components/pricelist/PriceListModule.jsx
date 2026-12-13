import React, { useMemo, useState } from 'react';
import { useApp } from '../../context/AppContext';
import {
  Sparkles,
  Search,
  Scissors,
  ArrowRight,
  CalendarDays,
  Star,
  Flower2,
  Palette,
  Wand2,
  Sparkle,
  Brush,
  Sun,
  ShoppingBag,
  Plus,
  Edit2,
  Trash2,
  X,
  Clock,
  Camera,
  ImagePlus,
  Upload,
  RotateCcw,
  BookOpen,
  LayoutGrid
} from 'lucide-react';
import {
  PRICE_LIST_CATEGORIES,
  DEFAULT_SERVICE_IMAGE,
  SALON_GALLERY,
  HERO_IMAGE,
  formatIDR,
  priceLabel
} from '../../data/priceList';
import { compressImageFile } from '../../utils/imageUpload';
import { BookMenu } from './BookMenu';

const iconFor = (id) => {
  const map = {
    'hair-cut': Scissors,
    haircut: Scissors,
    creambath: Flower2,
    'hairmask-keratin': Sparkle,
    hairmask: Sparkle,
    'semir-hitam': Palette,
    'semir-warna': Wand2,
    'semir-toning': Sun,
    perming: Sparkles,
    smoothing: Brush,
    'cuci-blow-catok': Sun,
    'cuci-blow': Sun,
    'rias-wajah': Sparkles,
  };
  return map[id] || Sparkles;
};

const accents = [
  'from-champagne-600 to-champagne-400',
  'from-gold-600 to-gold-400',
  'from-champagne-600 to-gold-500',
  'from-charcoal-800 to-gold-600',
  'from-champagne-500 to-pink-400',
  'from-emerald-600 to-gold-400',
  'from-gold-500 to-champagne-500',
  'from-emerald-700 to-emerald-500',
  'from-champagne-500 to-gold-500',
  'from-gold-600 to-champagne-500',
];

export const PriceListModule = () => {
  const {
    setActiveTab,
    products,
    services,
    addService,
    updateService,
    deleteService,
    priceCategoryImages,
    setPriceCategoryImage,
    userRole,
    showToast
  } = useApp();
  const [active, setActive] = useState('all');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem('pu_salon_pricelist_view') === 'book' ? 'book' : 'grid';
    } catch {
      return 'grid';
    }
  });
  const changeView = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('pu_salon_pricelist_view', mode);
    } catch {
      /* localStorage tidak tersedia — abaikan */
    }
  };
  const [imageProcessing, setImageProcessing] = useState(false);
  const canManageServices = userRole === 'owner' || userRole === 'admin';

  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState(null);
  const [serviceForm, setServiceForm] = useState({
    code: '',
    name: '',
    category: 'Barbershop',
    price: '',
    duration: 45,
    description: '',
    image: ''
  });

  const openAddService = () => {
    setEditingServiceId(null);
    setServiceForm({ code: '', name: '', category: 'Barbershop', price: '', duration: 45, description: '', image: '' });
    setIsServiceModalOpen(true);
  };

  const openEditService = (svc) => {
    setEditingServiceId(svc.id);
    setServiceForm({
      code: svc.code || '',
      name: svc.name || '',
      category: svc.category || 'Treatment',
      price: svc.price || '',
      duration: svc.duration || 45,
      description: svc.description || '',
      image: svc.image || ''
    });
    setIsServiceModalOpen(true);
  };

  // Kompres & pasang gambar hasil upload (file → data URL JPEG).
  const pickImageFile = async (file, onDone) => {
    if (!file) return;
    setImageProcessing(true);
    try {
      const { dataUrl } = await compressImageFile(file);
      onDone(dataUrl);
    } catch (err) {
      showToast('error', 'Gagal Memuat Gambar', err?.message || 'Gambar tidak dapat diproses.');
    } finally {
      setImageProcessing(false);
    }
  };

  const handleSaveService = (e) => {
    e.preventDefault();
    if (editingServiceId) {
      updateService(editingServiceId, serviceForm);
    } else {
      addService(serviceForm);
    }
    setIsServiceModalOpen(false);
  };

  const retailProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(p =>
      p.type === 'retail' &&
      p.sellPrice > 0 &&
      (!q || `${p.name} ${p.description || ''}`.toLowerCase().includes(q))
    );
  }, [products, query]);

  const categories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PRICE_LIST_CATEGORIES
      .map((cat, idx) => {
        const groups = cat.groups
          .map(g => ({
            ...g,
            items: q
              ? g.items.filter(i =>
                  `${cat.name} ${g.label} ${i.variant} ${i.detail || ''} ${i.priceLabel || i.price || ''}`
                    .toLowerCase()
                    .includes(q))
              : g.items,
          }))
          .filter(g => g.items.length > 0);
        return { ...cat, groups, accent: accents[idx % accents.length] };
      })
      .filter(cat => cat.groups.length > 0)
      .filter(cat => active === 'all' || cat.id === active);
  }, [active, query]);

  const totalItems = PRICE_LIST_CATEGORIES.reduce(
    (acc, c) => acc + c.groups.reduce((sum, g) => sum + g.items.length, 0),
    0
  );

  const countOf = (cat) => cat.groups.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-[2rem] shadow-luxury">
        <img src={HERO_IMAGE} alt="PU Salon &amp; Barbershop" className="absolute inset-0 w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-charcoal-950/90 via-charcoal-900/75 to-champagne-800/40" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_85%_20%,rgba(222,77,133,.35),transparent_45%),radial-gradient(circle_at_15%_90%,rgba(46,150,96,.32),transparent_45%)]" />

        <div className="relative z-10 p-8 md:p-11 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-xl space-y-3 text-white">
            <span className="chip bg-white/15 border border-white/20 text-champagne-100 backdrop-blur">
              <Sparkles className="w-3.5 h-3.5" /> Buku Menu Salon
            </span>
            <h1 className="font-display text-3xl md:text-4xl font-extrabold leading-tight">
              PRICE LIST
              <span className="block text-base md:text-xl font-medium text-champagne-200 tracking-[0.3em] mt-1.5">
                PU SALON &amp; BARBERSHOP
              </span>
            </h1>
            <p className="text-xs md:text-sm text-white/75 max-w-md leading-relaxed">
              Daftar harga resmi layanan hair cut, creambath, coloring, perming, hingga rias wajah.
              Harga transparan — pilih layanan favorit lalu lanjutkan ke booking.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="chip bg-emerald-400/15 text-emerald-200 border border-emerald-300/25">
                <Star className="w-3 h-3" /> 4.9 rating pelanggan
              </span>
              <span className="chip bg-blue-400/15 text-blue-200 border border-blue-300/25">
                {PRICE_LIST_CATEGORIES.length} kategori · {totalItems} layanan
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {canManageServices && (
              <button onClick={openAddService} className="btn-brand px-4 py-3 whitespace-nowrap">
                <Plus className="w-4 h-4" /> Tambah Layanan
              </button>
            )}
            <button onClick={() => setActiveTab('booking')} className="btn-brand px-5 py-3 whitespace-nowrap">
              <CalendarDays className="w-4 h-4" /> Booking Sekarang
            </button>
            <button onClick={() => setActiveTab('pos')} className="btn-ghost px-5 py-3 bg-white/10 text-white border-white/25 hover:bg-white/20 hover:text-white whitespace-nowrap">
              Kasir <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Filter & search */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1 min-w-0">
          <button
            onClick={() => setActive('all')}
            className={`shrink-0 px-4 py-2 rounded-2xl text-xs font-bold transition-all ${
              active === 'all'
                ? 'bg-gradient-to-r from-champagne-600 to-gold-600 text-white shadow-glow-pink'
                : 'bg-white/80 border border-ivory-300 text-charcoal-600 hover:border-champagne-300'
            }`}
          >
            Semua Layanan
          </button>
          {PRICE_LIST_CATEGORIES.map(c => (
            <button
              key={c.id}
              onClick={() => setActive(c.id)}
              className={`shrink-0 px-4 py-2 rounded-2xl text-xs font-bold transition-all ${
                active === c.id
                  ? 'bg-gradient-to-r from-champagne-600 to-gold-600 text-white shadow-glow-pink'
                  : 'bg-white/80 border border-ivory-300 text-charcoal-600 hover:border-champagne-300'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="relative lg:w-72 shrink-0">
          <Search className="w-4 h-4 text-charcoal-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari layanan…"
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white/85 border border-ivory-300 text-xs text-charcoal-700 placeholder:text-charcoal-400 focus:outline-none focus:ring-4 focus:ring-champagne-200/60 focus:border-champagne-300"
          />
        </div>

        <div className="flex items-center gap-1 bg-white/85 border border-ivory-300 rounded-2xl p-1 shrink-0 w-fit">
          <button
            onClick={() => changeView('grid')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold transition ${
              viewMode === 'grid' ? 'bg-charcoal-900 text-white shadow-sm' : 'text-charcoal-500 hover:text-charcoal-800'
            }`}
            title="Tampilan kartu"
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Grid
          </button>
          <button
            onClick={() => changeView('book')}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[11px] font-bold transition ${
              viewMode === 'book' ? 'bg-gradient-to-r from-champagne-600 to-gold-600 text-white shadow-glow-pink' : 'text-charcoal-500 hover:text-charcoal-800'
            }`}
            title="Tampilan buku menu"
          >
            <BookOpen className="w-3.5 h-3.5" /> Buku
          </button>
        </div>
      </div>

      {/* Menu book */}
      {viewMode === 'book' ? (
        <BookMenu
          categories={categories}
          priceCategoryImages={priceCategoryImages}
          canManage={canManageServices}
          onImage={setPriceCategoryImage}
          onPickImage={pickImageFile}
          onBookNow={() => setActiveTab('booking')}
          IconFor={iconFor}
        />
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {categories.map(cat => {
          const Icon = iconFor(cat.id);
          const coverImage = priceCategoryImages[cat.id] || cat.image;
          return (
            <article key={cat.id} className="surface overflow-hidden group">
              <header className={`relative px-6 py-5 bg-gradient-to-r ${cat.accent} text-white`}>
                {coverImage && (
                  <>
                    <img
                      src={coverImage}
                      alt={`Gambar ${cat.name}`}
                      loading="lazy"
                      className="absolute inset-0 w-full h-full object-cover opacity-50"
                      onError={(e) => { e.currentTarget.style.display = 'none'; }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-charcoal-950/90 via-charcoal-900/60 to-charcoal-900/20" />
                  </>
                )}
                <div className="relative z-10 flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-white/20 border border-white/25 backdrop-blur flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-baseline gap-2">
                        <span className="text-[11px] font-bold tracking-[0.25em] text-white/70">{cat.code}</span>
                        <h2 className="font-display text-lg font-bold leading-tight">{cat.name}</h2>
                      </div>
                      <p className="text-[11px] text-white/75 mt-0.5">
                        {cat.groups[0]?.label ? 'Harga per kategori pelanggan' : 'Daftar harga layanan'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {canManageServices && (
                      <label
                        className="chip bg-white/15 border border-white/25 text-white cursor-pointer hover:bg-white/30 transition-colors"
                        title="Ganti gambar kategori menu"
                      >
                        <Camera className="w-3 h-3" /> Ganti
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            pickImageFile(file, (dataUrl) => setPriceCategoryImage(cat.id, dataUrl));
                          }}
                        />
                      </label>
                    )}
                    <span className="chip bg-white/15 border border-white/25 text-white">
                      {countOf(cat)} item
                    </span>
                  </div>
                </div>
                <div className="absolute inset-0 bg-gradient-sheen opacity-40 pointer-events-none" />
              </header>

              <div className="divide-y divide-ivory-200/80">
                {cat.groups.map((group, gi) => (
                  <div key={`${cat.id}-g${gi}`}>
                    {group.label && (
                      <div className="px-6 pt-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-charcoal-400 bg-ivory-50/60">
                        {group.label}
                      </div>
                    )}
                    {group.items.map((item, idx) => (
                      <div
                        key={`${cat.id}-${gi}-${idx}`}
                        className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-ivory-50/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-7 h-7 shrink-0 rounded-xl bg-ivory-100 border border-ivory-300 text-[9px] font-bold text-charcoal-500 flex items-center justify-center">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-charcoal-800 truncate">
                              {item.detail || 'Layanan standar'}
                            </div>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold ${
                                item.variant === 'Male'
                                  ? 'bg-blue-50 text-blue-700'
                                  : item.variant === 'Female'
                                    ? 'bg-champagne-50 text-champagne-700'
                                    : 'bg-violet-50 text-violet-700'
                              }`}>
                                {item.variant}
                              </span>
                              {group.label && (
                                <span className="text-[9px] text-charcoal-400">{group.label}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-display text-sm font-bold text-charcoal-900">
                            {priceLabel(item)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>
      )}

      {viewMode === 'grid' && categories.length === 0 && (
        <div className="surface p-10 text-center text-sm text-charcoal-500">
          Tidak ada layanan yang cocok dengan pencarian “{query}”.
        </div>
      )}

      {/* Produk ritel untuk perawatan di rumah */}
      {active === 'all' && retailProducts.length > 0 && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-charcoal-900 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-champagne-600" />
                Produk Perawatan di Rumah
              </h2>
              <p className="text-xs text-charcoal-500 mt-1">
                Lanjutkan hasil treatment salon di rumah dengan produk pilihan terapis kami.
              </p>
            </div>
            <span className="chip bg-champagne-50 text-champagne-700 border border-champagne-200 w-fit">
              <ShoppingBag className="w-3 h-3" /> {retailProducts.length} produk tersedia
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {retailProducts.map(p => {
              const available = p.currentStock > 0;
              return (
                <article key={p.id} className="surface p-5 flex flex-col justify-between gap-3 hover:-translate-y-0.5 hover:shadow-luxury transition-all duration-300">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="chip bg-blue-50 text-blue-700 border border-blue-200 uppercase">{p.unit}</span>
                      <span className={`chip ${
                        available
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}>
                        {available ? 'Tersedia' : 'Habis'}
                      </span>
                    </div>
                    <h3 className="mt-2.5 font-bold text-sm text-charcoal-900 leading-snug">{p.name}</h3>
                    <p className="mt-1 text-[11px] text-charcoal-500 leading-relaxed line-clamp-3">{p.description}</p>
                  </div>
                  <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-ivory-200">
                    <div>
                      <div className="text-[9px] uppercase tracking-wider text-charcoal-400 font-bold">Harga</div>
                      <div className="font-display text-base font-bold text-charcoal-900">{formatIDR(p.sellPrice)}</div>
                    </div>
                    <button
                      onClick={() => setActiveTab('pos')}
                      disabled={!available}
                      className="btn-brand px-3 py-2 text-[11px] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" /> Beli di Kasir
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <p className="text-center text-[10px] text-charcoal-400 leading-relaxed">
        Harga dapat berubah sewaktu-waktu. Panjang rambut dan kondisi rambut tertentu dapat menyesuaikan konsultasi stylist.
      </p>

      {/* Gallery — engagement */}
      <section className="surface p-6 md:p-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 mb-5">
          <div>
            <span className="chip bg-champagne-50 text-champagne-700 border border-champagne-200">
              <Sparkles className="w-3.5 h-3.5" /> Galeri
            </span>
            <h2 className="font-display text-xl font-bold text-charcoal-900 mt-2">Momen di PU Salon</h2>
            <p className="text-xs text-charcoal-500 mt-1">Lihat suasana salon, hasil styling, dan treatment favorit pelanggan.</p>
          </div>
          <button onClick={() => setActiveTab('booking')} className="btn-ghost self-start md:self-auto">
            Reservasi Kursi <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {SALON_GALLERY.map((g, i) => (
            <figure key={g.src} className={`relative overflow-hidden rounded-2xl group ${i === 0 ? 'md:col-span-2 md:row-span-2' : ''}`}>
              <img
                src={g.src}
                alt={g.title}
                loading="lazy"
                className={`w-full object-cover transition-transform duration-700 group-hover:scale-105 ${i === 0 ? 'h-64 md:h-full min-h-[240px]' : 'h-40'}`}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-charcoal-950/75 via-charcoal-900/10 to-transparent" />
              <figcaption className="absolute bottom-0 left-0 right-0 p-3">
                <div className="text-xs font-bold text-white">{g.title}</div>
                <div className="text-[10px] text-white/70">{g.caption}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* Daftar Layanan Aktif (Real Data Input untuk Booking & Kasir POS) */}
      <section className="surface p-6 md:p-8 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="chip bg-emerald-50 text-emerald-700 border border-emerald-200">
              <Scissors className="w-3.5 h-3.5" /> Katalog Layanan Aktif
            </span>
            <h2 className="font-display text-xl font-bold text-charcoal-900 mt-2">
              Daftar Layanan untuk Booking &amp; Kasir POS
            </h2>
            <p className="text-xs text-charcoal-500 mt-0.5">
              Layanan yang Anda tambahkan atau ubah di sini langsung muncul saat membuat Booking dan transaksi di Kasir.
            </p>
          </div>
          {canManageServices && (
            <button onClick={openAddService} className="btn-brand px-4 py-2.5 text-xs shrink-0">
              <Plus className="w-4 h-4" /> Tambah Layanan Baru
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {services.map(svc => {
            const serviceImage = svc.image || DEFAULT_SERVICE_IMAGE;
            return (
            <div key={svc.id} className="rounded-2xl bg-ivory-50 border border-ivory-200 overflow-hidden flex flex-col">
              <div className="relative h-36 bg-ivory-200">
                <img
                  src={serviceImage}
                  alt={svc.name}
                  loading="lazy"
                  className="w-full h-full object-cover"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
                {canManageServices && (
                  <label
                    className="absolute bottom-2 right-2 px-2.5 py-1.5 rounded-xl bg-charcoal-900/75 text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer hover:bg-charcoal-900/90 transition-colors"
                    title="Ganti foto layanan"
                  >
                    <Camera className="w-3 h-3" /> Ganti foto
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        pickImageFile(file, (dataUrl) => updateService(svc.id, { image: dataUrl }));
                      }}
                    />
                  </label>
                )}
              </div>
              <div className="p-4 flex flex-col justify-between gap-2 flex-1">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="px-2 py-0.5 rounded-lg bg-champagne-100 text-champagne-800 text-[10px] font-bold">
                      {svc.code || 'SRV'} · {svc.category}
                    </span>
                    {canManageServices && (
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => openEditService(svc)}
                          className="p-1 text-charcoal-400 hover:text-charcoal-800 rounded-lg hover:bg-ivory-200"
                          title="Edit layanan"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {userRole === 'owner' && (
                          <button
                            onClick={() => deleteService(svc.id)}
                            className="p-1 text-rose-400 hover:text-rose-700 rounded-lg hover:bg-rose-50"
                            title="Hapus layanan"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="font-bold text-sm text-charcoal-900 mt-2">{svc.name}</div>
                  {svc.description && <p className="text-[11px] text-charcoal-500 mt-1 line-clamp-2">{svc.description}</p>}
                </div>
                <div className="pt-2 border-t border-ivory-200 flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1 text-charcoal-500 text-[11px]">
                    <Clock className="w-3 h-3" /> {svc.duration || 45} menit
                  </span>
                  <span className="font-display font-bold text-champagne-800">{formatIDR(svc.price)}</span>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      </section>

      {/* Modal Tambah / Edit Layanan */}
      {isServiceModalOpen && (
        <div className="fixed inset-0 bg-charcoal-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-ivory-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-ivory-200 pb-3">
              <h3 className="font-serif font-bold text-lg text-charcoal-900">
                {editingServiceId ? 'Edit Layanan Salon' : 'Tambah Layanan Salon Baru'}
              </h3>
              <button onClick={() => setIsServiceModalOpen(false)} className="p-1.5 rounded-xl text-charcoal-400 hover:bg-ivory-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveService} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Kode Layanan</label>
                  <input
                    type="text"
                    value={serviceForm.code}
                    onChange={(e) => setServiceForm(p => ({ ...p, code: e.target.value }))}
                    placeholder="BAR-04"
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Kategori</label>
                  <select
                    value={serviceForm.category}
                    onChange={(e) => setServiceForm(p => ({ ...p, category: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  >
                    <option value="Barbershop">Barbershop</option>
                    <option value="Treatment">Treatment</option>
                    <option value="Coloring">Coloring</option>
                    <option value="Styling">Styling</option>
                    <option value="Rias">Rias / Makeup</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-bold text-charcoal-700 mb-1">Nama Layanan *</label>
                <input
                  type="text"
                  value={serviceForm.name}
                  onChange={(e) => setServiceForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Contoh: Keratin Hair Treatment"
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Harga (Rp) *</label>
                  <input
                    type="number"
                    min="1000"
                    value={serviceForm.price}
                    onChange={(e) => setServiceForm(p => ({ ...p, price: e.target.value }))}
                    placeholder="150000"
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-charcoal-700 mb-1">Durasi (Menit)</label>
                  <input
                    type="number"
                    min="15"
                    step="15"
                    value={serviceForm.duration}
                    onChange={(e) => setServiceForm(p => ({ ...p, duration: e.target.value }))}
                    className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-charcoal-700 mb-1">Gambar Layanan</label>
                <div className="flex items-center gap-3">
                  <div className="w-20 h-20 rounded-xl overflow-hidden bg-ivory-100 border border-ivory-300 shrink-0">
                    {serviceForm.image ? (
                      <img src={serviceForm.image} alt="Pratinjau layanan" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-charcoal-300">
                        <ImagePlus className="w-6 h-6" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-2">
                    <label
                      className={`btn-brand px-3 py-2 text-[11px] w-fit cursor-pointer ${imageProcessing ? 'opacity-60 pointer-events-none' : ''}`}
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {imageProcessing ? 'Memproses…' : 'Upload Gambar'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = '';
                          pickImageFile(file, (dataUrl) => setServiceForm(p => ({ ...p, image: dataUrl })));
                        }}
                      />
                    </label>
                    <input
                      type="url"
                      value={serviceForm.image.startsWith('data:') ? '' : serviceForm.image}
                      onChange={(e) => setServiceForm(p => ({ ...p, image: e.target.value }))}
                      placeholder="atau tempel URL gambar"
                      className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                    />
                    {serviceForm.image && (
                      <button
                        type="button"
                        onClick={() => setServiceForm(p => ({ ...p, image: '' }))}
                        className="text-[11px] font-semibold text-rose-600 flex items-center gap-1"
                      >
                        <RotateCcw className="w-3 h-3" /> Hapus gambar
                      </button>
                    )}
                  </div>
                </div>
              </div>
              <div>
                <label className="block font-bold text-charcoal-700 mb-1">Deskripsi Layanan</label>
                <input
                  type="text"
                  value={serviceForm.description}
                  onChange={(e) => setServiceForm(p => ({ ...p, description: e.target.value }))}
                  placeholder="Keterangan singkat perawatan..."
                  className="w-full px-3 py-2 bg-ivory-100 border border-ivory-300 rounded-xl"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-ivory-200">
                <button type="button" onClick={() => setIsServiceModalOpen(false)} className="px-4 py-2 font-semibold text-charcoal-500">
                  Batal
                </button>
                <button type="submit" className="px-5 py-2 bg-champagne-500 hover:bg-champagne-400 text-charcoal-900 font-bold rounded-xl shadow-gold">
                  {editingServiceId ? 'Simpan Perubahan' : 'Tambah Layanan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

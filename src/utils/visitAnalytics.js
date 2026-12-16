/**
 * Analitik kunjungan aplikasi (client-side).
 *
 * Setiap perpindahan menu dicatat sebagai satu "page view". Sekumpulan
 * page view yang berdekatan waktunya dikelompokkan menjadi satu sesi
 * (idle > 30 menit dianggap sesi baru), lalu dihitung:
 * - rata-rata durasi kunjungan
 * - bounce rate (sesi yang hanya membuka 1 halaman)
 * - exit rate per halaman
 * - conversion (sesi yang mencapai halaman tujuan, mis. kasir)
 * - user flow (transisi antar halaman & jalur navigasi terpopuler)
 *
 * Catatan privasi: hanya nama menu & timestamp. Tidak ada data pribadi,
 * dan seluruh data disimpan di localStorage perangkat.
 */

export const VISIT_STORAGE_KEY = 'pu_salon_visit_log';
export const VISIT_SESSION_KEY = 'pu_salon_visit_session';
export const VISIT_DEMO_FLAG = 'pu_salon_visit_demo_seeded';

export const SESSION_IDLE_MS = 30 * 60 * 1000;
export const MAX_STORED_EVENTS = 6000;
const MAX_PAGE_TIME_MS = 5 * 60 * 1000;

export const TAB_LABELS = {
  dashboard: 'Dashboard',
  analytics: 'Analitik Website',
  booking: 'Booking & Jadwal',
  pricelist: 'Layanan & Price List',
  pos: 'Transaksi (Kasir)',
  crm: 'Pelanggan',
  inventory: 'Produk & Stok',
  procurement: 'Pemasok & PO',
  scm: 'Gudang (SCM)',
  finance: 'Laporan Keuangan',
  payroll: 'Komisi & Gaji Staf',
  users: 'Akun & Staf',
};

export const labelForTab = (tab) => TAB_LABELS[tab] || tab;

const hasStorage = () => typeof localStorage !== 'undefined';

let cache = null;

const safeParse = (raw, fallback) => {
  try {
    const parsed = JSON.parse(raw);
    return parsed === undefined || parsed === null ? fallback : parsed;
  } catch {
    return fallback;
  }
};

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

export const dayKey = (ts) => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const readVisitEvents = () => {
  if (cache) return cache;
  if (!hasStorage()) return [];
  const stored = safeParse(localStorage.getItem(VISIT_STORAGE_KEY), []);
  cache = Array.isArray(stored)
    ? stored.filter((e) => e && e.tab && e.at && e.session)
    : [];
  return cache;
};

const writeVisitEvents = (events) => {
  const trimmed = [...events]
    .sort((a, b) => a.at - b.at)
    .slice(-MAX_STORED_EVENTS);
  cache = trimmed;
  if (hasStorage()) {
    localStorage.setItem(VISIT_STORAGE_KEY, JSON.stringify(trimmed));
  }
  return trimmed;
};

const nextSession = () => {
  const now = Date.now();
  const fresh = { id: uid('ses'), startedAt: now, lastAt: now };
  if (typeof sessionStorage !== 'undefined') {
    sessionStorage.setItem(VISIT_SESSION_KEY, JSON.stringify(fresh));
  }
  return fresh;
};

export const getActiveVisitSession = () => {
  const now = Date.now();
  if (typeof sessionStorage !== 'undefined') {
    const stored = safeParse(sessionStorage.getItem(VISIT_SESSION_KEY), null);
    if (stored && typeof stored.lastAt === 'number' && now - stored.lastAt < SESSION_IDLE_MS) {
      const active = { ...stored, lastAt: now };
      sessionStorage.setItem(VISIT_SESSION_KEY, JSON.stringify(active));
      return active;
    }
  }
  return nextSession();
};

/**
 * Catat satu kunjungan halaman. Kunjungan identik yang terjadi < 1,5 detik
 * diabaikan agar re-render React tidak menghasilkan page view ganda.
 */
export const recordVisit = (tab) => {
  if (!tab || !hasStorage()) return null;
  const events = readVisitEvents();
  const session = getActiveVisitSession();
  const now = Date.now();
  const last = events[events.length - 1];

  if (last && last.session === session.id && last.tab === tab && now - last.at < 1500) {
    return last;
  }

  const event = { id: uid('evt'), session: session.id, tab, at: now };
  writeVisitEvents([...events, event]);
  return event;
};

/** Bersihkan seluruh riwayat kunjungan (dipakai tombol reset di modul analitik). */
export const resetVisitLog = () => {
  cache = [];
  if (hasStorage()) {
    localStorage.removeItem(VISIT_STORAGE_KEY);
    localStorage.setItem(VISIT_DEMO_FLAG, '1');
  }
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(VISIT_SESSION_KEY);
};

/** Hapus hanya data contoh sehingga yang tersisa adalah kunjungan asli. */
export const clearDemoVisits = () => {
  const real = readVisitEvents().filter((e) => !e.demo);
  writeVisitEvents(real);
  if (hasStorage()) localStorage.setItem(VISIT_DEMO_FLAG, '1');
};

export const createDemoVisitEvents = ({ days = 14, now = Date.now() } = {}) => {
  let lcg = 20261214;
  const rnd = () => {
    lcg = (lcg * 1103515245 + 12345) % 2147483648;
    return lcg / 2147483648;
  };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  const paths = [
    ['dashboard', 'pricelist', 'booking', 'pos'],
    ['dashboard', 'pricelist'],
    ['dashboard'],
    ['dashboard', 'booking'],
    ['dashboard', 'pos'],
    ['dashboard', 'pricelist', 'pos'],
    ['dashboard', 'crm', 'pos'],
    ['dashboard', 'finance'],
    ['dashboard', 'pricelist', 'booking'],
    ['dashboard', 'inventory', 'procurement'],
    ['dashboard', 'scm'],
    ['dashboard', 'booking', 'crm'],
    ['pricelist', 'booking', 'pos'],
    ['dashboard', 'payroll'],
  ];

  const currentDate = new Date(now);
  const events = [];

  for (let d = days - 1; d >= 0; d -= 1) {
    const day = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate() - d);
    const weekendBoost = [0, 6].includes(day.getDay()) ? 4 : 0;
    const sessions = 5 + Math.floor(rnd() * 8) + weekendBoost;

    for (let s = 0; s < sessions; s += 1) {
      const sessionId = `demo-${dayKey(day.getTime())}-${s}`;
      const startHour = 9 + Math.floor(rnd() * 11);
      const startMin = Math.floor(rnd() * 60);
      let cursor = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        startHour,
        startMin,
        Math.floor(rnd() * 60)
      ).getTime();

      const path = pick(paths);
      path.forEach((tab, index) => {
        if (index > 0) {
          cursor += 25000 + Math.floor(rnd() * 220000);
        }
        events.push({ id: `demo-${sessionId}-${index}`, session: sessionId, tab, at: cursor, demo: true });
      });
    }
  }

  return events;
};

/**
 * Seed synthetic visits into the local analytics history once.
 */
export const ensureDemoVisits = ({ days = 14 } = {}) => {
  if (!hasStorage()) return 0;
  if (localStorage.getItem(VISIT_DEMO_FLAG) === '1') return 0;
  const existing = readVisitEvents();
  const realEvents = existing.filter((e) => !e.demo).length;
  if (realEvents >= 5) {
    localStorage.setItem(VISIT_DEMO_FLAG, '1');
    return 0;
  }
  const events = createDemoVisitEvents({ days });
  writeVisitEvents([...readVisitEvents(), ...events]);
  localStorage.setItem(VISIT_DEMO_FLAG, '1');
  return events.length;
};

const startOfDay = (ts) => {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

/**
 * Hitung seluruh metrik analitik dari daftar event.
 * @param {Array} events
 * @param {{ days?: number, now?: number, goalTabs?: string[] }} options
 */
export const computeVisitMetrics = (events, options = {}) => {
  const { days = 14, now = Date.now(), goalTabs = ['pos'] } = options;
  const windowStart = startOfDay(now) - (days - 1) * 24 * 60 * 60 * 1000;
  const scoped = (Array.isArray(events) ? events : [])
    .filter((e) => e && e.at >= windowStart && e.at <= now + 60 * 1000)
    .sort((a, b) => a.at - b.at);

  const sessionMap = new Map();
  scoped.forEach((event) => {
    if (!sessionMap.has(event.session)) {
      sessionMap.set(event.session, { id: event.session, events: [], demo: false });
    }
    const session = sessionMap.get(event.session);
    session.events.push(event);
    if (event.demo) session.demo = true;
  });

  const sessions = Array.from(sessionMap.values()).map((session) => {
    const list = session.events.sort((a, b) => a.at - b.at);
    const pages = list.map((e) => e.tab);
    const start = list[0].at;
    const end = list[list.length - 1].at;
    return {
      id: session.id,
      demo: session.demo,
      events: list,
      pages,
      uniquePages: Array.from(new Set(pages)),
      pageviews: pages.length,
      start,
      end,
      duration: Math.min(end - start, SESSION_IDLE_MS),
      entry: pages[0],
      exit: pages[pages.length - 1],
    };
  });

  const totalSessions = sessions.length;
  const totalPageviews = sessions.reduce((sum, s) => sum + s.pageviews, 0);
  const bouncedSessions = sessions.filter((s) => s.pageviews <= 1);
  const totalDuration = sessions.reduce((sum, s) => sum + s.duration, 0);

  const tabAcc = new Map();
  const bumpTab = (tab) => {
    if (!tabAcc.has(tab)) {
      tabAcc.set(tab, { tab, views: 0, sessions: new Set(), exits: 0, timeSum: 0, timeCount: 0 });
    }
    return tabAcc.get(tab);
  };

  const transitionCount = new Map();
  const pathCount = new Map();

  sessions.forEach((session) => {
    session.uniquePages.forEach((tab) => bumpTab(tab).sessions.add(session.id));
    session.events.forEach((event, index) => {
      const acc = bumpTab(event.tab);
      acc.views += 1;
      const next = session.events[index + 1];
      if (next) {
        acc.timeSum += Math.min(next.at - event.at, MAX_PAGE_TIME_MS);
        acc.timeCount += 1;
        if (next.tab !== event.tab) {
          const key = `${event.tab}>${next.tab}`;
          transitionCount.set(key, (transitionCount.get(key) || 0) + 1);
        }
      } else {
        acc.exits += 1;
      }
    });

    const pathKey = session.pages.slice(0, 4).join('>');
    pathCount.set(pathKey, (pathCount.get(pathKey) || 0) + 1);
  });

  const tabStats = Array.from(tabAcc.values())
    .map((acc) => ({
      tab: acc.tab,
      label: labelForTab(acc.tab),
      views: acc.views,
      sessions: acc.sessions.size,
      avgTime: acc.timeCount ? acc.timeSum / acc.timeCount : 0,
      exitRate: totalSessions ? (acc.exits / totalSessions) * 100 : 0,
      pageExitRate: acc.views ? (acc.exits / acc.views) * 100 : 0,
      share: totalPageviews ? (acc.views / totalPageviews) * 100 : 0,
    }))
    .sort((a, b) => b.views - a.views);

  const transitions = Array.from(transitionCount.entries())
    .map(([key, count]) => {
      const [from, to] = key.split('>');
      return {
        from,
        to,
        fromLabel: labelForTab(from),
        toLabel: labelForTab(to),
        count,
        share: totalPageviews ? (count / Math.max(1, totalPageviews - totalSessions)) * 100 : 0,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const topPaths = Array.from(pathCount.entries())
    .map(([key, count]) => {
      const pages = key.split('>');
      return {
        key,
        pages,
        labels: pages.map(labelForTab),
        count,
        share: totalSessions ? (count / totalSessions) * 100 : 0,
      };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const funnelSteps = ['dashboard', 'pricelist', 'booking', 'pos'];
  let remaining = sessions;
  const funnel = funnelSteps.map((step) => {
    remaining = remaining.filter((s) => s.uniquePages.includes(step));
    return {
      tab: step,
      label: labelForTab(step),
      sessions: remaining.length,
      share: totalSessions ? (remaining.length / totalSessions) * 100 : 0,
    };
  });

  const goalSessions = sessions.filter((s) => goalTabs.some((tab) => s.uniquePages.includes(tab)));
  const demoEvents = scoped.filter((e) => e.demo).length;

  const daily = Array.from({ length: days }, (_, index) => {
    const ts = windowStart + index * 24 * 60 * 60 * 1000;
    return { key: dayKey(ts), ts, label: new Date(ts).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }), sessions: 0, pageviews: 0 };
  });
  const dailyMap = new Map(daily.map((d) => [d.key, d]));
  sessions.forEach((session) => {
    const bucket = dailyMap.get(dayKey(session.start));
    if (!bucket) return;
    bucket.sessions += 1;
    bucket.pageviews += session.pageviews;
  });

  const returning = sessions.filter((s) => s.pageviews > 1).length;

  return {
    windowDays: days,
    totalSessions,
    totalPageviews,
    totalEvents: scoped.length,
    avgDuration: totalSessions ? totalDuration / totalSessions : 0,
    avgPagesPerSession: totalSessions ? totalPageviews / totalSessions : 0,
    bounceRate: totalSessions ? (bouncedSessions.length / totalSessions) * 100 : 0,
    engagedRate: totalSessions ? (returning / totalSessions) * 100 : 0,
    conversionRate: totalSessions ? (goalSessions.length / totalSessions) * 100 : 0,
    conversionSessions: goalSessions.length,
    hasDemo: demoEvents > 0,
    demoEvents,
    tabStats,
    transitions,
    topPaths,
    funnel,
    daily,
    sessions,
  };
};

export const formatDuration = (ms) => {
  const totalSeconds = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (totalSeconds < 60) return `${totalSeconds} dtk`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes < 60) return `${minutes}m ${seconds}s`;
  const hours = Math.floor(minutes / 60);
  return `${hours}j ${minutes % 60}m`;
};

export const formatPercent = (value, digits = 1) => `${(Number(value) || 0).toFixed(digits)}%`;

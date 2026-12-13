// Cloudflare Worker — API state D1 dengan autentikasi bearer token.
//
// Model keamanan:
// - Semua endpoint /api/* (kecuali /api/health dan /api/auth/login) WAJIB
//   menyertakan header `Authorization: Bearer <token>`.
// - Token ditandatangani HMAC-SHA256 memakai secret server `AUTH_SECRET`
//   (set via `wrangler secret put AUTH_SECRET`), berlaku 12 jam.
// - Endpoint bulk/reset hanya boleh diakses Owner/Admin.
// - `role` dan `activeStaffId` TIDAK disinkronkan ke D1 karena bersifat sesi.
//
// Catatan: kredensial demo di bawah memang publik di frontend. Autentikasi ini
// mencegah /api/state diakses tanpa token, BUKAN pengganti auth produksi.

const ALLOWED_KEYS = new Set([
  'staff',
  'services',
  'priceCategoryImages',
  'products',
  'batches',
  'customers',
  'appointments',
  'transactions',
  'suppliers',
  'pos',
  'finances',
  'movements',
  'warehouses',
  'warehouseStock',
  'requisitions',
  'goodsReceipts',
  'stockTransfers',
  'stockAdjustments',
  'purchaseReturns'
]);

const DEMO_ACCOUNTS = {
  'owner@pusalon.co.id': { role: 'owner', name: 'Yuni Puspita', password: 'demo123' },
  'admin@pusalon.co.id': { role: 'admin', name: 'Dian Kartika', password: 'demo123' },
  'staff@pusalon.co.id': { role: 'staff', name: 'Budi Santoso', password: 'demo123' }
};

const TOKEN_TTL_SECONDS = 12 * 60 * 60;
const encoder = new TextEncoder();

const jsonResponse = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });

const toBase64Url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const fromBase64Url = (value) => {
  const normalized = String(value).replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
};

const encodeJson = (payload) => toBase64Url(encoder.encode(JSON.stringify(payload)));

const decodeJson = (value) => JSON.parse(new TextDecoder().decode(fromBase64Url(value)));

async function importKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

async function signPayload(secret, payloadB64) {
  const key = await importKey(secret);
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payloadB64));
  return toBase64Url(signature);
}

async function createToken(secret, { email, role }) {
  const payloadB64 = encodeJson({
    sub: email,
    role,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS
  });
  const signature = await signPayload(secret, payloadB64);
  return `${payloadB64}.${signature}`;
}

async function verifyToken(secret, token) {
  if (!token || typeof token !== 'string') return null;
  const [payloadB64, signature] = token.split('.');
  if (!payloadB64 || !signature) return null;

  try {
    const key = await importKey(secret);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      fromBase64Url(signature),
      encoder.encode(payloadB64)
    );
    if (!valid) return null;

    const payload = decodeJson(payloadB64);
    if (!payload?.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function ensureSchema(db) {
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS app_state (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        action TEXT NOT NULL,
        entity TEXT NOT NULL,
        details TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `)
  ]);
}

const isManager = (session) => session?.role === 'owner' || session?.role === 'admin';

const filterEntries = (entries) => {
  const filtered = [];
  for (const [key, value] of Object.entries(entries || {})) {
    if (!ALLOWED_KEYS.has(key)) continue;
    filtered.push([key, value]);
  }
  return filtered;
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (!url.pathname.startsWith('/api/')) {
      // Serve static assets (React SPA)
      if (env.ASSETS) return env.ASSETS.fetch(request);
      return new Response('Not Found', { status: 404 });
    }

    if (!env.DB) {
      return jsonResponse({ ok: false, error: 'D1 database binding (DB) is not configured' }, 500);
    }

    try {
      // Health check — publik, hanya mengembalikan jumlah key.
      if (url.pathname === '/api/health' && request.method === 'GET') {
        await ensureSchema(env.DB);
        const row = await env.DB.prepare('SELECT COUNT(*) AS keysCount FROM app_state').first();
        return jsonResponse({
          ok: true,
          database: 'pu-salon-db',
          keysCount: row?.keysCount ?? 0
        });
      }

      // Login — publik, menukar kredensial demo dengan bearer token bertanda tangan.
      if (url.pathname === '/api/auth/login' && request.method === 'POST') {
        const secret = env.AUTH_SECRET;
        if (!secret) {
          return jsonResponse(
            { ok: false, error: 'AUTH_SECRET belum dikonfigurasi di server.' },
            500
          );
        }
        const body = await request.json().catch(() => ({}));
        const email = String(body?.email || '').trim().toLowerCase();
        const password = String(body?.password || '');
        const account = DEMO_ACCOUNTS[email];

        if (!account || account.password !== password) {
          return jsonResponse({ ok: false, error: 'Email atau password tidak sesuai.' }, 401);
        }

        const token = await createToken(secret, { email, role: account.role });
        return jsonResponse({
          ok: true,
          token,
          role: account.role,
          user: { name: account.name, email, role: account.role },
          expiresIn: TOKEN_TTL_SECONDS
        });
      }

      // Seluruh endpoint lain wajib terautentikasi.
      const secret = env.AUTH_SECRET;
      if (!secret) {
        return jsonResponse(
          { ok: false, error: 'AUTH_SECRET belum dikonfigurasi di server.' },
          500
        );
      }
      const authHeader = request.headers.get('Authorization') || '';
      const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const session = await verifyToken(secret, bearer);
      if (!session) {
        return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
      }

      // Get all application state
      if (url.pathname === '/api/state' && request.method === 'GET') {
        await ensureSchema(env.DB);
        const { results } = await env.DB.prepare('SELECT key, value, updated_at FROM app_state').all();
        const state = {};
        for (const row of results || []) {
          if (!ALLOWED_KEYS.has(row.key)) continue;
          try {
            state[row.key] = JSON.parse(row.value);
          } catch {
            state[row.key] = row.value;
          }
        }
        return jsonResponse({ ok: true, state });
      }

      // Bulk save / seed state — khusus Owner/Admin.
      if (url.pathname === '/api/state/bulk' && request.method === 'POST') {
        if (!isManager(session)) {
          return jsonResponse({ ok: false, error: 'Forbidden: hanya Owner/Admin.' }, 403);
        }
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const entries = filterEntries(body?.entries);
        const statements = entries.map(([key, value]) =>
          env.DB.prepare(
            `INSERT INTO app_state (key, value, updated_at)
             VALUES (?, ?, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          ).bind(key, JSON.stringify(value))
        );

        if (statements.length > 0) {
          await env.DB.batch(statements);
        }
        return jsonResponse({ ok: true, updated: statements.length });
      }

      // Reset state — khusus Owner/Admin.
      if (url.pathname === '/api/state/reset' && request.method === 'POST') {
        if (!isManager(session)) {
          return jsonResponse({ ok: false, error: 'Forbidden: hanya Owner/Admin.' }, 403);
        }
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const entries = filterEntries(body?.entries);
        const statements = [env.DB.prepare('DELETE FROM app_state')];

        entries.forEach(([key, value]) => {
          statements.push(
            env.DB.prepare(
              `INSERT INTO app_state (key, value, updated_at)
               VALUES (?, ?, datetime('now'))`
            ).bind(key, JSON.stringify(value))
          );
        });

        statements.push(
          env.DB.prepare(
            `INSERT INTO audit_logs (action, entity, details) VALUES (?, ?, ?)`
          ).bind('RESET', 'app_state', `Reset database oleh ${session.sub} (${session.role})`)
        );

        await env.DB.batch(statements);
        return jsonResponse({ ok: true });
      }

      // Update single state key
      if (url.pathname.startsWith('/api/state/') && request.method === 'PUT') {
        const key = decodeURIComponent(url.pathname.slice('/api/state/'.length));
        if (!ALLOWED_KEYS.has(key)) {
          return jsonResponse({ ok: false, error: `Invalid state key: ${key}` }, 400);
        }
        const body = await request.json().catch(() => ({}));
        await env.DB.prepare(
          `INSERT INTO app_state (key, value, updated_at)
           VALUES (?, ?, datetime('now'))
           ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
        )
          .bind(key, JSON.stringify(body?.value ?? null))
          .run();

        return jsonResponse({ ok: true, key });
      }

      return jsonResponse({ ok: false, error: 'API endpoint not found' }, 404);
    } catch (err) {
      return jsonResponse({ ok: false, error: err?.message || 'Internal server error' }, 500);
    }
  }
};

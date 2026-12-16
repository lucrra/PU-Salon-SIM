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

import {
  RELATIONAL_DDL,
  RELATIONAL_KEYS,
  loadRelationalState,
  prepareInsertMovement,
  prepareUpsertAppointment,
  prepareUpsertBatch,
  prepareUpsertTransaction,
  seedRelationalTables
} from './d1Relational.js';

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
    `),
    ...RELATIONAL_DDL.map((sql) => db.prepare(sql))
  ]);
}

function buildStockDeductionStatements(db, stockDeductions = []) {
  const statements = [];
  for (const d of stockDeductions) {
    if (!d?.productId || !(Number(d.qty) > 0)) continue;
    statements.push(
      db
        .prepare(
          `UPDATE products
           SET current_stock = MAX(0, current_stock - ?), updated_at = datetime('now')
           WHERE id = ?`
        )
        .bind(Number(d.qty), d.productId)
    );
    for (const b of d.batchDeductions || []) {
      if (!b?.batchId || !(Number(b.qty) > 0)) continue;
      statements.push(
        db
          .prepare(
            `UPDATE batches
             SET remaining_qty = MAX(0, remaining_qty - ?), updated_at = datetime('now')
             WHERE id = ?`
          )
          .bind(Number(b.qty), b.batchId)
      );
    }
    for (const w of d.warehouseDeductions || []) {
      if (!w?.warehouseId || !(Number(w.qty) > 0)) continue;
      statements.push(
        db
          .prepare(
            `UPDATE warehouse_stock
             SET qty = MAX(0, qty - ?), updated_at = datetime('now')
             WHERE warehouse_id = ? AND product_id = ?`
          )
          .bind(Number(w.qty), w.warehouseId, d.productId)
      );
    }
  }
  return statements;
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

      // Get all application state (gabungan app_state + 6 tabel relasional D1)
      if (url.pathname === '/api/state' && request.method === 'GET') {
        await ensureSchema(env.DB);
        const { results } = await env.DB.prepare('SELECT key, value, updated_at FROM app_state').all();
        const state = {};
        const legacyRelational = {};
        for (const row of results || []) {
          if (!ALLOWED_KEYS.has(row.key)) continue;
          let parsed;
          try {
            parsed = JSON.parse(row.value);
          } catch {
            parsed = row.value;
          }
          if (RELATIONAL_KEYS.has(row.key)) {
            legacyRelational[row.key] = parsed;
          } else {
            state[row.key] = parsed;
          }
        }
        const relationalState = await loadRelationalState(env.DB, legacyRelational);
        return jsonResponse({ ok: true, state: { ...state, ...relationalState } });
      }

      // Bulk save / seed state — khusus Owner/Admin.
      if (url.pathname === '/api/state/bulk' && request.method === 'POST') {
        if (!isManager(session)) {
          return jsonResponse({ ok: false, error: 'Forbidden: hanya Owner/Admin.' }, 403);
        }
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const entries = filterEntries(body?.entries);
        const statements = [];
        const relationalEntries = {};

        for (const [key, value] of entries) {
          if (RELATIONAL_KEYS.has(key)) {
            relationalEntries[key] = value;
          } else {
            statements.push(
              env.DB.prepare(
                `INSERT INTO app_state (key, value, updated_at)
                 VALUES (?, ?, datetime('now'))
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
              ).bind(key, JSON.stringify(value))
            );
          }
        }

        if (statements.length > 0) {
          await env.DB.batch(statements);
        }
        await seedRelationalTables(env.DB, relationalEntries, { clearFirst: false });
        return jsonResponse({ ok: true, updated: entries.length });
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
        const relationalEntries = {};

        entries.forEach(([key, value]) => {
          if (RELATIONAL_KEYS.has(key)) {
            relationalEntries[key] = value;
          } else {
            statements.push(
              env.DB.prepare(
                `INSERT INTO app_state (key, value, updated_at)
                 VALUES (?, ?, datetime('now'))`
              ).bind(key, JSON.stringify(value))
            );
          }
        });

        statements.push(
          env.DB.prepare(
            `INSERT INTO audit_logs (action, entity, details) VALUES (?, ?, ?)`
          ).bind('RESET', 'app_state', `Reset database oleh ${session.sub} (${session.role})`)
        );

        await env.DB.batch(statements);
        await seedRelationalTables(env.DB, relationalEntries, { clearFirst: true });
        return jsonResponse({ ok: true });
      }

      // Atomic POS Checkout: insert transaction + decrement products/batches/warehouse_stock + insert movements + complete appointment
      if (url.pathname === '/api/pos/checkout' && request.method === 'POST') {
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const tx = body?.transaction;
        if (!tx?.id) {
          return jsonResponse({ ok: false, error: 'Data transaksi tidak valid.' }, 400);
        }

        const statements = [
          prepareUpsertTransaction(env.DB, tx),
          ...buildStockDeductionStatements(env.DB, body?.stockDeductions || []),
          ...(body?.movements || []).map((m) => prepareInsertMovement(env.DB, m))
        ];

        if (body?.appointmentId) {
          statements.push(
            env.DB
              .prepare(
                `UPDATE appointments SET status = 'completed', updated_at = datetime('now') WHERE id = ?`
              )
              .bind(body.appointmentId)
          );
        }

        await env.DB.batch(statements);
        return jsonResponse({ ok: true, id: tx.id });
      }

      // Atomic Appointment Create / Upsert
      if (url.pathname === '/api/appointments' && request.method === 'POST') {
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const apt = body?.appointment;
        if (!apt?.id) {
          return jsonResponse({ ok: false, error: 'Data appointment tidak valid.' }, 400);
        }
        await prepareUpsertAppointment(env.DB, apt).run();
        return jsonResponse({ ok: true, id: apt.id });
      }

      // Atomic Appointment Status Update
      if (url.pathname.startsWith('/api/appointments/') && request.method === 'PATCH') {
        await ensureSchema(env.DB);
        const id = decodeURIComponent(url.pathname.slice('/api/appointments/'.length));
        const body = await request.json().catch(() => ({}));
        if (!id || !body?.status) {
          return jsonResponse({ ok: false, error: 'ID dan status appointment wajib diisi.' }, 400);
        }
        await env.DB
          .prepare(`UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?`)
          .bind(body.status, id)
          .run();
        return jsonResponse({ ok: true, id, status: body.status });
      }

      // Atomic Stock Deduction (FIFO / Retur / Manual)
      if (url.pathname === '/api/stock/deduct' && request.method === 'POST') {
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const statements = [
          ...buildStockDeductionStatements(env.DB, body?.stockDeductions || []),
          ...(body?.movements || []).map((m) => prepareInsertMovement(env.DB, m))
        ];
        if (statements.length > 0) {
          await env.DB.batch(statements);
        }
        return jsonResponse({ ok: true });
      }

      // Atomic Warehouse Stock Transfer
      if (url.pathname === '/api/stock/transfer' && request.method === 'POST') {
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const { fromWarehouseId, toWarehouseId, productId, qty, movementOut, movementIn } = body || {};
        const qtyNum = Number(qty) || 0;
        if (!fromWarehouseId || !toWarehouseId || !productId || qtyNum <= 0) {
          return jsonResponse({ ok: false, error: 'Parameter transfer stok tidak valid.' }, 400);
        }
        const statements = [
          env.DB
            .prepare(
              `UPDATE warehouse_stock
               SET qty = MAX(0, qty - ?), updated_at = datetime('now')
               WHERE warehouse_id = ? AND product_id = ?`
            )
            .bind(qtyNum, fromWarehouseId, productId),
          env.DB
            .prepare(
              `INSERT INTO warehouse_stock (id, warehouse_id, product_id, qty, updated_at)
               VALUES (?, ?, ?, ?, datetime('now'))
               ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
                 qty = warehouse_stock.qty + excluded.qty,
                 updated_at = datetime('now')`
            )
            .bind(`wst-${toWarehouseId}-${productId}`, toWarehouseId, productId, qtyNum)
        ];
        if (movementOut) statements.push(prepareInsertMovement(env.DB, movementOut));
        if (movementIn) statements.push(prepareInsertMovement(env.DB, movementIn));
        await env.DB.batch(statements);
        return jsonResponse({ ok: true });
      }

      // Atomic Stock Adjustment (Stock Opname)
      if (url.pathname === '/api/stock/adjust' && request.method === 'POST') {
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const { warehouseId, productId, physicalQty, difference, movement } = body || {};
        if (!warehouseId || !productId) {
          return jsonResponse({ ok: false, error: 'Parameter stock opname tidak valid.' }, 400);
        }
        const statements = [
          env.DB
            .prepare(
              `INSERT INTO warehouse_stock (id, warehouse_id, product_id, qty, updated_at)
               VALUES (?, ?, ?, ?, datetime('now'))
               ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
                 qty = excluded.qty,
                 updated_at = datetime('now')`
            )
            .bind(`wst-${warehouseId}-${productId}`, warehouseId, productId, Math.max(0, Number(physicalQty) || 0)),
          env.DB
            .prepare(
              `UPDATE products
               SET current_stock = MAX(0, current_stock + ?), updated_at = datetime('now')
               WHERE id = ?`
            )
            .bind(Number(difference) || 0, productId)
        ];
        if (movement) statements.push(prepareInsertMovement(env.DB, movement));
        await env.DB.batch(statements);
        return jsonResponse({ ok: true });
      }

      // Atomic Stock Receive (Purchase Order Received)
      if (url.pathname === '/api/stock/receive' && request.method === 'POST') {
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const { warehouseId, items = [], batches = [], movements = [] } = body || {};
        const statements = [];
        for (const item of items) {
          const qty = Number(item.qty) || 0;
          if (!item.productId || qty <= 0) continue;
          statements.push(
            env.DB
              .prepare(
                `UPDATE products
                 SET current_stock = current_stock + ?, updated_at = datetime('now')
                 WHERE id = ?`
              )
              .bind(qty, item.productId)
          );
          if (warehouseId) {
            statements.push(
              env.DB
                .prepare(
                  `INSERT INTO warehouse_stock (id, warehouse_id, product_id, qty, updated_at)
                   VALUES (?, ?, ?, ?, datetime('now'))
                   ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
                     qty = warehouse_stock.qty + excluded.qty,
                     updated_at = datetime('now')`
                )
                .bind(`wst-${warehouseId}-${item.productId}`, warehouseId, item.productId, qty)
            );
          }
        }
        for (const b of batches) {
          statements.push(prepareUpsertBatch(env.DB, b));
        }
        for (const m of movements) {
          statements.push(prepareInsertMovement(env.DB, m));
        }
        if (statements.length > 0) {
          await env.DB.batch(statements);
        }
        return jsonResponse({ ok: true });
      }

      // Update single state key (non-relational keys)
      if (url.pathname.startsWith('/api/state/') && request.method === 'PUT') {
        const key = decodeURIComponent(url.pathname.slice('/api/state/'.length));
        if (!ALLOWED_KEYS.has(key)) {
          return jsonResponse({ ok: false, error: `Invalid state key: ${key}` }, 400);
        }
        const body = await request.json().catch(() => ({}));
        if (RELATIONAL_KEYS.has(key)) {
          await ensureSchema(env.DB);
          await seedRelationalTables(env.DB, { [key]: body?.value || [] }, { clearFirst: false });
          return jsonResponse({ ok: true, key, relational: true });
        }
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

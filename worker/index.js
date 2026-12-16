// Cloudflare Worker API with D1-backed authentication and server-side RBAC.


import {
  RELATIONAL_DDL,
  RELATIONAL_KEYS,
  loadRelationalState,
  prepareInsertMovement,
  prepareUpsertAppointment,
  prepareUpsertBatch,
  prepareUpsertTransaction,
  prepareSeedRelationalStatements
} from './d1Relational.js';
import {
  AUTH_DDL,
  canAccessApi,
  constantTimeSecretEqual,
  filterStateForUser,
  hashPassword,
  isManager,
  isOwner,
  isValidEmail,
  publicUser,
  validatePassword,
  verifyPassword
} from './auth.js';
import {
  OPERATIONS_DDL,
  OperationError,
  runIdempotentOperation
} from './idempotency.js';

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

const TOKEN_TTL_SECONDS = 30 * 60;
const encoder = new TextEncoder();
const hasStrongSecret = (secret) => typeof secret === 'string' && encoder.encode(secret).length >= 32;

const jsonResponse = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders
    }
  });

const sessionCookie = (token, maxAge = TOKEN_TTL_SECONDS) =>
  `__Host-pu_salon_session=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`;

const readSessionCookie = (request) => {
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(/(?:^|;\s*)__Host-pu_salon_session=([^;]+)/);
  return match?.[1] || '';
};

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

export async function createToken(secret, user) {
  const payloadB64 = encodeJson({
    sub: user.id,
    role: user.role,
    tv: Number(user.token_version) || 0,
    exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS
  });
  const signature = await signPayload(secret, payloadB64);
  return `${payloadB64}.${signature}`;
}

export async function verifyToken(secret, token) {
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
    if (
      typeof payload?.sub !== 'string' ||
      !['owner', 'admin', 'staff'].includes(payload.role) ||
      !Number.isInteger(payload.tv) ||
      !Number.isInteger(payload.exp) ||
      payload.exp <= Math.floor(Date.now() / 1000)
    ) return null;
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
    ...RELATIONAL_DDL.map((sql) => db.prepare(sql)),
    ...AUTH_DDL.map((sql) => db.prepare(sql)),
    ...OPERATIONS_DDL.map((sql) => db.prepare(sql))
  ]);
}

export function buildStockDeductionStatements(db, stockDeductions = []) {
  const statements = [];
  for (const d of stockDeductions) {
    if (!d?.productId || !(Number(d.qty) > 0)) continue;
    statements.push(
      db
        .prepare(
          `UPDATE products
             SET current_stock = current_stock - ?, updated_at = datetime('now')
             WHERE id = ? AND current_stock >= ?`
        )
        .bind(Number(d.qty), d.productId, Number(d.qty))
    );
    for (const b of d.batchDeductions || []) {
      if (!b?.batchId || !(Number(b.qty) > 0)) continue;
      statements.push(
        db
          .prepare(
            `UPDATE batches
             SET remaining_qty = remaining_qty - ?, updated_at = datetime('now')
             WHERE id = ? AND remaining_qty >= ?`
          )
          .bind(Number(b.qty), b.batchId, Number(b.qty))
      );
    }
    for (const w of d.warehouseDeductions || []) {
      if (!w?.warehouseId || !(Number(w.qty) > 0)) continue;
      statements.push(
        db
          .prepare(
            `UPDATE warehouse_stock
             SET qty = qty - ?, updated_at = datetime('now')
             WHERE warehouse_id = ? AND product_id = ? AND qty >= ?`
          )
          .bind(Number(w.qty), w.warehouseId, d.productId, Number(w.qty))
      );
    }
  }
  return statements;
}

export async function validateStockDeductions(db, stockDeductions = []) {
  if (!Array.isArray(stockDeductions)) {
    throw new OperationError('Rincian pengurangan stok tidak valid.', 400);
  }
  const products = new Map();
  const batches = new Map();
  const batchProducts = new Map();
  const warehouses = new Map();
  for (const deduction of stockDeductions) {
    const qty = Number(deduction?.qty);
    if (!deduction?.productId || !Number.isFinite(qty) || qty <= 0) {
      throw new OperationError('Rincian pengurangan stok tidak valid.', 400);
    }
    products.set(deduction.productId, (products.get(deduction.productId) || 0) + qty);
    for (const batch of deduction.batchDeductions || []) {
      const batchQty = Number(batch?.qty);
      if (!batch?.batchId || !Number.isFinite(batchQty) || batchQty <= 0) {
        throw new OperationError('Rincian batch stok tidak valid.', 400);
      }
      if (batchProducts.has(batch.batchId) && batchProducts.get(batch.batchId) !== deduction.productId) {
        throw new OperationError('Batch tidak sesuai dengan produk transaksi.', 400);
      }
      batchProducts.set(batch.batchId, deduction.productId);
      batches.set(batch.batchId, (batches.get(batch.batchId) || 0) + batchQty);
    }
    for (const warehouse of deduction.warehouseDeductions || []) {
      const warehouseQty = Number(warehouse?.qty);
      if (!warehouse?.warehouseId || !Number.isFinite(warehouseQty) || warehouseQty <= 0) {
        throw new OperationError('Rincian gudang stok tidak valid.', 400);
      }
      const key = `${warehouse.warehouseId}\u0000${deduction.productId}`;
      warehouses.set(key, (warehouses.get(key) || 0) + warehouseQty);
    }
  }

  for (const [productId, qty] of products) {
    const row = await db.prepare('SELECT current_stock FROM products WHERE id = ?').bind(productId).first();
    if (!row || Number(row.current_stock) < qty) {
      throw new OperationError(`Stok produk ${productId} tidak mencukupi.`, 409);
    }
  }
  for (const [batchId, qty] of batches) {
    const row = await db.prepare('SELECT product_id, remaining_qty FROM batches WHERE id = ?').bind(batchId).first();
    if (!row || row.product_id !== batchProducts.get(batchId) || Number(row.remaining_qty) < qty) {
      throw new OperationError(`Stok batch ${batchId} tidak mencukupi.`, 409);
    }
  }
  for (const [key, qty] of warehouses) {
    const [warehouseId, productId] = key.split('\u0000');
    const row = await db.prepare(
      'SELECT qty FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ?'
    ).bind(warehouseId, productId).first();
    if (!row || Number(row.qty) < qty) {
      throw new OperationError(`Stok produk ${productId} di gudang ${warehouseId} tidak mencukupi.`, 409);
    }
  }
}

async function idempotentApiResponse(db, request, user, endpoint, payload, locks, execute) {
  const result = await runIdempotentOperation(db, {
    idempotencyKey: request.headers.get('Idempotency-Key'),
    userId: user.id,
    endpoint,
    payload,
    locks,
    execute
  });
  return jsonResponse(result.body, result.status, {
    'Idempotent-Replay': String(result.replayed)
  });
}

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

    const requestOrigin = request.headers.get('Origin');
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
      requestOrigin &&
      requestOrigin !== url.origin
    ) {
      return jsonResponse({ ok: false, error: 'Origin tidak diizinkan.' }, 403);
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

      if (url.pathname === '/api/auth/status' && request.method === 'GET') {
        await ensureSchema(env.DB);
        const row = await env.DB.prepare('SELECT COUNT(*) AS userCount FROM auth_users').first();
        return jsonResponse({
          initialized: Number(row?.userCount) > 0,
          bootstrapEnabled: hasStrongSecret(env.BOOTSTRAP_SECRET),
          authConfigured: hasStrongSecret(env.AUTH_SECRET)
        });
      }

      if (url.pathname === '/api/auth/logout' && request.method === 'POST') {
        return jsonResponse({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
      }

      // Bootstrap is available only until the first server-side account exists.
      if (url.pathname === '/api/auth/bootstrap' && request.method === 'POST') {
        await ensureSchema(env.DB);
        if (!hasStrongSecret(env.AUTH_SECRET) || !hasStrongSecret(env.BOOTSTRAP_SECRET)) {
          return jsonResponse({ ok: false, error: 'Konfigurasi bootstrap belum tersedia.' }, 503);
        }
        const count = await env.DB.prepare('SELECT COUNT(*) AS userCount FROM auth_users').first();
        if (Number(count?.userCount) > 0) {
          return jsonResponse({ ok: false, error: 'Akun Owner sudah diinisialisasi.' }, 409);
        }
        const body = await request.json().catch(() => ({}));
        const suppliedSecret = String(body?.bootstrapSecret || '');
        const email = String(body?.email || '').trim().toLowerCase();
        const name = String(body?.name || '').trim();
        const password = body?.password;
        if (!constantTimeSecretEqual(suppliedSecret, env.BOOTSTRAP_SECRET)) {
          return jsonResponse({ ok: false, error: 'Bootstrap secret tidak valid.' }, 401);
        }
        if (!isValidEmail(email) || !name || name.length > 120 || !validatePassword(password)) {
          return jsonResponse({ ok: false, error: 'Nama, email, atau password tidak memenuhi kebijakan keamanan.' }, 400);
        }
        const user = {
          id: crypto.randomUUID(),
          email,
          name,
          role: 'owner',
          staff_id: null,
          token_version: 0
        };
        const credentials = await hashPassword(password);
        await env.DB.batch([
          env.DB.prepare(
            `INSERT INTO auth_users (id, email, name, role, staff_id, password_salt, password_hash)
             VALUES (?, ?, ?, 'owner', NULL, ?, ?)`
          ).bind(user.id, user.email, user.name, credentials.salt, credentials.hash),
          env.DB.prepare(
            `INSERT INTO audit_logs (action, entity, details) VALUES ('BOOTSTRAP', 'auth_users', ?)`
          ).bind(`Owner pertama dibuat: ${user.email}`)
        ]);
        const token = await createToken(env.AUTH_SECRET, user);
        return jsonResponse(
          { ok: true, user: publicUser(user), expiresIn: TOKEN_TTL_SECONDS },
          201,
          { 'Set-Cookie': sessionCookie(token) }
        );
      }

      // Login only validates accounts stored in D1; no demo credentials are accepted.
      if (url.pathname === '/api/auth/login' && request.method === 'POST') {
        const secret = env.AUTH_SECRET;
        if (!hasStrongSecret(secret)) {
          return jsonResponse(
            { ok: false, error: 'AUTH_SECRET belum dikonfigurasi di server.' },
            500
          );
        }
        const body = await request.json().catch(() => ({}));
        const email = String(body?.email || '').trim().toLowerCase();
        const password = body?.password;
        if (!isValidEmail(email) || typeof password !== 'string' || password.length > 128) {
          return jsonResponse({ ok: false, error: 'Email atau password tidak sesuai.' }, 401);
        }
        await ensureSchema(env.DB);
        const now = Math.floor(Date.now() / 1000);
        const attempt = await env.DB
          .prepare('SELECT failures, locked_until FROM auth_login_attempts WHERE email = ?')
          .bind(email)
          .first();
        if (Number(attempt?.locked_until) > now) {
          return jsonResponse({ ok: false, error: 'Terlalu banyak percobaan masuk. Coba lagi nanti.' }, 429);
        }
        const user = await env.DB
          .prepare('SELECT * FROM auth_users WHERE email = ? AND is_active = 1')
          .bind(email)
          .first();
        const passwordValid = user
          ? await verifyPassword(password, user.password_salt, user.password_hash)
          : false;
        if (!passwordValid) {
          await env.DB.prepare(
            `INSERT INTO auth_login_attempts (email, failures, locked_until, updated_at)
             VALUES (?, 1, 0, datetime('now'))
             ON CONFLICT(email) DO UPDATE SET
               failures = CASE
                 WHEN auth_login_attempts.locked_until > 0 AND auth_login_attempts.locked_until <= ? THEN 1
                 ELSE auth_login_attempts.failures + 1
               END,
               locked_until = CASE
                 WHEN (CASE
                   WHEN auth_login_attempts.locked_until > 0 AND auth_login_attempts.locked_until <= ? THEN 1
                   ELSE auth_login_attempts.failures + 1
                 END) >= 5 THEN ? + 900
                 WHEN auth_login_attempts.locked_until > 0 AND auth_login_attempts.locked_until <= ? THEN 0
                 ELSE auth_login_attempts.locked_until
               END,
               updated_at = datetime('now')`
          ).bind(email, now, now, now, now).run();
          await env.DB.prepare(
            `INSERT INTO audit_logs (action, entity, details) VALUES ('LOGIN_FAILED', 'auth_users', ?)`
          ).bind(`Percobaan login gagal: ${email}`).run();
          const updated = await env.DB
            .prepare('SELECT locked_until FROM auth_login_attempts WHERE email = ?')
            .bind(email)
            .first();
          const locked = Number(updated?.locked_until) > now;
          return jsonResponse(
            { ok: false, error: locked ? 'Terlalu banyak percobaan masuk. Coba lagi nanti.' : 'Email atau password tidak sesuai.' },
            locked ? 429 : 401
          );
        }
        await env.DB.prepare('DELETE FROM auth_login_attempts WHERE email = ?').bind(email).run();
        await env.DB.prepare(
          `INSERT INTO audit_logs (action, entity, details) VALUES ('LOGIN', 'auth_users', ?)`
        ).bind(`Login berhasil: ${user.email}`).run();
        const token = await createToken(secret, user);
        return jsonResponse(
          { ok: true, user: publicUser(user), expiresIn: TOKEN_TTL_SECONDS },
          200,
          { 'Set-Cookie': sessionCookie(token) }
        );
      }

      // All remaining API routes require a live account and a role-checked session.
      const secret = env.AUTH_SECRET;
      if (!hasStrongSecret(secret)) {
        return jsonResponse(
          { ok: false, error: 'AUTH_SECRET belum dikonfigurasi di server.' },
          500
        );
      }
      const session = await verifyToken(secret, readSessionCookie(request));
      if (!session) {
        return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
      }
      await ensureSchema(env.DB);
      const currentUser = await env.DB
        .prepare('SELECT * FROM auth_users WHERE id = ? AND is_active = 1')
        .bind(session.sub)
        .first();
      if (!currentUser || Number(currentUser.token_version) !== session.tv) {
        return jsonResponse({ ok: false, error: 'Unauthorized' }, 401);
      }
      const principal = publicUser(currentUser);
      if (!canAccessApi(currentUser, request.method, url.pathname)) {
        return jsonResponse({ ok: false, error: 'Forbidden: role tidak memiliki izin untuk tindakan ini.' }, 403);
      }

      if (url.pathname === '/api/auth/me' && request.method === 'GET') {
        return jsonResponse({ ok: true, user: principal });
      }

      if (url.pathname === '/api/auth/password' && request.method === 'PUT') {
        const body = await request.json().catch(() => ({}));
        if (
          typeof body?.currentPassword !== 'string' ||
          body.currentPassword.length > 128 ||
          !validatePassword(body?.newPassword)
        ) {
          return jsonResponse({ ok: false, error: 'Password baru wajib memiliki 12–128 karakter.' }, 400);
        }
        const valid = await verifyPassword(
          body.currentPassword,
          currentUser.password_salt,
          currentUser.password_hash
        );
        if (!valid) return jsonResponse({ ok: false, error: 'Password saat ini tidak sesuai.' }, 401);
        const credentials = await hashPassword(body.newPassword);
        await env.DB.batch([
          env.DB.prepare(
            `UPDATE auth_users SET password_salt = ?, password_hash = ?,
             token_version = token_version + 1, updated_at = datetime('now') WHERE id = ?`
          ).bind(credentials.salt, credentials.hash, currentUser.id),
          env.DB.prepare(
            `INSERT INTO audit_logs (action, entity, details) VALUES ('PASSWORD_CHANGE', 'auth_users', ?)`
          ).bind(`Password diubah: ${currentUser.email}`)
        ]);
        return jsonResponse({ ok: true, message: 'Password diperbarui. Silakan masuk kembali.' });
      }

      if (url.pathname === '/api/auth/users' && request.method === 'GET') {
        const { results } = await env.DB
          .prepare('SELECT id, email, name, role, staff_id, is_active, created_at FROM auth_users ORDER BY created_at')
          .all();
        return jsonResponse({ ok: true, users: (results || []).map((user) => ({
          ...publicUser(user),
          isActive: Boolean(user.is_active),
          createdAt: user.created_at
        })) });
      }

      if (url.pathname === '/api/auth/audit' && request.method === 'GET') {
        const { results } = await env.DB
          .prepare(
            `SELECT id, action, entity, details, created_at
             FROM audit_logs ORDER BY id DESC LIMIT 50`
          )
          .all();
        return jsonResponse({ ok: true, logs: results || [] });
      }

      if (url.pathname === '/api/auth/users' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const email = String(body?.email || '').trim().toLowerCase();
        const name = String(body?.name || '').trim();
        const role = body?.role;
        const staffId = role === 'staff' ? String(body?.staffId || '').trim() : null;
        if (
          !isValidEmail(email) ||
          !name ||
          name.length > 120 ||
          !['admin', 'staff'].includes(role) ||
          (role === 'staff' && !staffId) ||
          !validatePassword(body?.password)
        ) {
          return jsonResponse({ ok: false, error: 'Data akun tidak valid; password minimal 12 karakter.' }, 400);
        }
        const credentials = await hashPassword(body.password);
        const userId = crypto.randomUUID();
        try {
          await env.DB.batch([
            env.DB.prepare(
              `INSERT INTO auth_users (id, email, name, role, staff_id, password_salt, password_hash)
               VALUES (?, ?, ?, ?, ?, ?, ?)`
            ).bind(userId, email, name, role, staffId, credentials.salt, credentials.hash),
            env.DB.prepare(
              `INSERT INTO audit_logs (action, entity, details) VALUES ('USER_CREATE', 'auth_users', ?)`
            ).bind(`Akun ${role} dibuat oleh ${currentUser.email}`)
          ]);
        } catch (error) {
          if (String(error?.message || '').toLowerCase().includes('unique')) {
            return jsonResponse({ ok: false, error: 'Email tersebut sudah terdaftar.' }, 409);
          }
          throw error;
        }
        return jsonResponse({ ok: true, user: publicUser({ id: userId, email, name, role, staff_id: staffId }) }, 201);
      }

      const userActiveMatch = url.pathname.match(/^\/api\/auth\/users\/([^/]+)$/);
      if (userActiveMatch && request.method === 'PATCH') {
        const userId = decodeURIComponent(userActiveMatch[1]);
        const body = await request.json().catch(() => ({}));
        if (typeof body?.isActive !== 'boolean') {
          return jsonResponse({ ok: false, error: 'isActive harus berupa boolean.' }, 400);
        }
        if (userId === currentUser.id && !body.isActive) {
          return jsonResponse({ ok: false, error: 'Akun yang sedang digunakan tidak dapat dinonaktifkan.' }, 400);
        }
        const target = await env.DB.prepare('SELECT id, role FROM auth_users WHERE id = ?').bind(userId).first();
        if (!target) return jsonResponse({ ok: false, error: 'Akun tidak ditemukan.' }, 404);
        if (target.role === 'owner' && !body.isActive) {
          const owners = await env.DB
            .prepare(`SELECT COUNT(*) AS count FROM auth_users WHERE role = 'owner' AND is_active = 1`)
            .first();
          if (Number(owners?.count) <= 1) {
            return jsonResponse({ ok: false, error: 'Owner aktif terakhir tidak dapat dinonaktifkan.' }, 409);
          }
        }
        await env.DB.batch([
          env.DB.prepare(
            `UPDATE auth_users SET is_active = ?, token_version = token_version + 1,
             updated_at = datetime('now') WHERE id = ?`
          ).bind(body.isActive ? 1 : 0, userId),
          env.DB.prepare(
            `INSERT INTO audit_logs (action, entity, details) VALUES ('USER_STATUS', 'auth_users', ?)`
          ).bind(`Status akun diperbarui oleh ${currentUser.email}`)
        ]);
        return jsonResponse({ ok: true, id: userId, isActive: body.isActive });
      }

      // Get all application state (gabungan app_state + 6 tabel relasional D1)
      if (url.pathname === '/api/state' && request.method === 'GET') {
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
        return jsonResponse({
          ok: true,
          state: filterStateForUser({ ...state, ...relationalState }, currentUser)
        });
      }

      // Bulk save / seed state — khusus Owner/Admin.
      if (url.pathname === '/api/state/bulk' && request.method === 'POST') {
        if (!isManager(currentUser)) {
          return jsonResponse({ ok: false, error: 'Forbidden: hanya Owner/Admin.' }, 403);
        }
        await ensureSchema(env.DB);
        const body = await request.json().catch(() => ({}));
        const entries = filterEntries(body?.entries);
        if (currentUser.role === 'admin' && entries.some(([key]) => key === 'finances')) {
          return jsonResponse({ ok: false, error: 'Hanya Owner yang dapat mengubah data keuangan.' }, 403);
        }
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

        statements.push(...prepareSeedRelationalStatements(env.DB, relationalEntries));
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          ['stock:global'],
          async () => ({ statements, body: { ok: true, updated: entries.length } })
        );
      }

      // Reset state — khusus Owner/Admin.
      if (url.pathname === '/api/state/reset' && request.method === 'POST') {
        if (!isOwner(currentUser)) {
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
          ).bind('RESET', 'app_state', `Reset database oleh ${currentUser.email} (${currentUser.role})`)
        );

        statements.push(...prepareSeedRelationalStatements(env.DB, relationalEntries, { clearFirst: true }));
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          ['stock:global'],
          async () => ({ statements, body: { ok: true } })
        );
      }

      // Atomic POS Checkout: insert transaction + decrement products/batches/warehouse_stock + insert movements + complete appointment
      if (url.pathname === '/api/pos/checkout' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const tx = body?.transaction;
        if (!tx?.id || !Array.isArray(body?.movements || [])) {
          return jsonResponse({ ok: false, error: 'Data transaksi tidak valid.' }, 400);
        }

        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          ['stock:global'],
          async () => {
            const deductions = body?.stockDeductions || [];
            await validateStockDeductions(env.DB, deductions);
            const statements = [
              prepareUpsertTransaction(env.DB, tx, { insertOnly: true }),
              ...buildStockDeductionStatements(env.DB, deductions),
              ...(body?.movements || []).map((movement) => prepareInsertMovement(env.DB, movement))
            ];
            if (body?.appointmentId) {
              const appointment = await env.DB
                .prepare('SELECT id FROM appointments WHERE id = ?')
                .bind(body.appointmentId)
                .first();
              if (!appointment) throw new OperationError('Booking transaksi tidak ditemukan.', 409);
              statements.push(
                env.DB.prepare(
                  `UPDATE appointments SET status = 'completed', updated_at = datetime('now') WHERE id = ?`
                ).bind(body.appointmentId)
              );
            }
            return { statements, body: { ok: true, id: tx.id } };
          }
        );
      }

      // Atomic Appointment Create / Upsert
      if (url.pathname === '/api/appointments' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const apt = { ...body?.appointment };
        if (!apt?.id) {
          return jsonResponse({ ok: false, error: 'Data appointment tidak valid.' }, 400);
        }
        if (currentUser.role === 'staff') {
          if (!currentUser.staff_id || apt.staffId !== currentUser.staff_id) {
            return jsonResponse({ ok: false, error: 'Staf hanya dapat membuat booking untuk dirinya sendiri.' }, 403);
          }
          apt.customerPhone = '';
          apt.notes = '';
        }
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          [],
          async () => {
            const existing = await env.DB.prepare('SELECT id FROM appointments WHERE id = ?').bind(apt.id).first();
            if (existing) throw new OperationError('Booking sudah ada.', 409);
            return {
              statements: [prepareUpsertAppointment(env.DB, apt)],
              body: { ok: true, id: apt.id }
            };
          }
        );
      }

      // Atomic Appointment Status Update
      if (url.pathname.startsWith('/api/appointments/') && request.method === 'PATCH') {
        const id = decodeURIComponent(url.pathname.slice('/api/appointments/'.length));
        const body = await request.json().catch(() => ({}));
        const validStatuses = ['pending', 'confirmed', 'in_progress', 'completed', 'cancelled'];
        if (!id || !validStatuses.includes(body?.status)) {
          return jsonResponse({ ok: false, error: 'ID dan status appointment wajib diisi.' }, 400);
        }
        if (currentUser.role === 'staff' && (!currentUser.staff_id || !['in_progress', 'completed'].includes(body.status))) {
          return jsonResponse({ ok: false, error: 'Staf hanya dapat memulai atau menyelesaikan layanan sendiri.' }, 403);
        }
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          [],
          async () => {
            const statement = currentUser.role === 'staff'
              ? env.DB.prepare(
                `UPDATE appointments SET status = ?, updated_at = datetime('now')
                 WHERE id = ? AND staff_id = ? AND status IN ('pending', 'confirmed', 'in_progress')`
              ).bind(body.status, id, currentUser.staff_id)
              : env.DB.prepare(
                `UPDATE appointments SET status = ?, updated_at = datetime('now') WHERE id = ?`
              ).bind(body.status, id);
            const row = await env.DB.prepare(
              currentUser.role === 'staff'
                ? 'SELECT id FROM appointments WHERE id = ? AND staff_id = ?'
                : 'SELECT id FROM appointments WHERE id = ?'
            ).bind(...(currentUser.role === 'staff' ? [id, currentUser.staff_id] : [id])).first();
            if (!row) throw new OperationError('Booking tidak ditemukan atau bukan milik staf ini.', 404);
            return { statements: [statement], body: { ok: true, id, status: body.status } };
          }
        );
      }

      // Atomic Stock Deduction (FIFO / Retur / Manual)
      if (url.pathname === '/api/stock/deduct' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        if (!Array.isArray(body?.stockDeductions || []) || !Array.isArray(body?.movements || [])) {
          return jsonResponse({ ok: false, error: 'Rincian pengurangan stok tidak valid.' }, 400);
        }
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          ['stock:global'],
          async () => {
            const deductions = body?.stockDeductions || [];
            await validateStockDeductions(env.DB, deductions);
            return {
              statements: [
                ...buildStockDeductionStatements(env.DB, deductions),
                ...(body?.movements || []).map((movement) => prepareInsertMovement(env.DB, movement))
              ],
              body: { ok: true }
            };
          }
        );
      }

      // Atomic Warehouse Stock Transfer
      if (url.pathname === '/api/stock/transfer' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const { fromWarehouseId, toWarehouseId, productId, qty, movementOut, movementIn } = body || {};
        const qtyNum = Number(qty) || 0;
        if (!fromWarehouseId || !toWarehouseId || fromWarehouseId === toWarehouseId || !productId || !Number.isFinite(qtyNum) || qtyNum <= 0) {
          return jsonResponse({ ok: false, error: 'Parameter transfer stok tidak valid.' }, 400);
        }
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          ['stock:global'],
          async () => {
            const source = await env.DB.prepare(
              'SELECT qty FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ?'
            ).bind(fromWarehouseId, productId).first();
            if (!source || Number(source.qty) < qtyNum) {
              throw new OperationError('Stok gudang asal tidak mencukupi.', 409);
            }
            const statements = [
              env.DB.prepare(
                `UPDATE warehouse_stock
                 SET qty = qty - ?, updated_at = datetime('now')
                 WHERE warehouse_id = ? AND product_id = ? AND qty >= ?`
              ).bind(qtyNum, fromWarehouseId, productId, qtyNum),
              env.DB.prepare(
                `INSERT INTO warehouse_stock (id, warehouse_id, product_id, qty, updated_at)
                 VALUES (?, ?, ?, ?, datetime('now'))
                 ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
                   qty = warehouse_stock.qty + excluded.qty,
                   updated_at = datetime('now')`
              ).bind(`wst-${toWarehouseId}-${productId}`, toWarehouseId, productId, qtyNum)
            ];
            if (movementOut) statements.push(prepareInsertMovement(env.DB, movementOut));
            if (movementIn) statements.push(prepareInsertMovement(env.DB, movementIn));
            return { statements, body: { ok: true } };
          }
        );
      }

      // Atomic Stock Adjustment (Stock Opname)
      if (url.pathname === '/api/stock/adjust' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const { warehouseId, productId, physicalQty, movement } = body || {};
        const physical = Number(physicalQty);
        if (!warehouseId || !productId || !Number.isFinite(physical) || physical < 0) {
          return jsonResponse({ ok: false, error: 'Parameter stock opname tidak valid.' }, 400);
        }
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          ['stock:global'],
          async () => {
            const current = await env.DB.prepare(
              'SELECT qty FROM warehouse_stock WHERE warehouse_id = ? AND product_id = ?'
            ).bind(warehouseId, productId).first();
            const product = await env.DB.prepare(
              'SELECT current_stock FROM products WHERE id = ?'
            ).bind(productId).first();
            if (!product) throw new OperationError('Produk tidak ditemukan.', 404);
            const difference = physical - Number(current?.qty || 0);
            if (difference < 0 && Number(product.current_stock) < -difference) {
              throw new OperationError('Stok produk tidak mencukupi untuk koreksi gudang ini.', 409);
            }
            const statements = [
              env.DB.prepare(
                `INSERT INTO warehouse_stock (id, warehouse_id, product_id, qty, updated_at)
                 VALUES (?, ?, ?, ?, datetime('now'))
                 ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
                   qty = excluded.qty,
                   updated_at = datetime('now')`
              ).bind(`wst-${warehouseId}-${productId}`, warehouseId, productId, physical),
              env.DB.prepare(
                `UPDATE products
                 SET current_stock = current_stock + ?, updated_at = datetime('now')
                 WHERE id = ? AND current_stock + ? >= 0`
              ).bind(difference, productId, difference)
            ];
            if (movement) statements.push(prepareInsertMovement(env.DB, movement));
            return { statements, body: { ok: true, difference } };
          }
        );
      }

      // Atomic Stock Receive (Purchase Order Received)
      if (url.pathname === '/api/stock/receive' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const { warehouseId, poId, items = [], batches = [], movements = [] } = body || {};
        if (
          !poId ||
          !warehouseId ||
          !Array.isArray(items) ||
          items.length === 0 ||
          !Array.isArray(batches) ||
          !Array.isArray(movements)
        ) {
          return jsonResponse({ ok: false, error: 'ID purchase order, gudang, dan item wajib diisi.' }, 400);
        }
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          ['stock:global'],
          async () => {
            const existingReceipt = await env.DB.prepare(
              'SELECT po_id FROM purchase_receipts WHERE po_id = ?'
            ).bind(poId).first();
            if (existingReceipt) throw new OperationError('Purchase order ini sudah diterima.', 409);
            const statements = [
              env.DB.prepare(
                'INSERT INTO purchase_receipts (po_id, warehouse_id) VALUES (?, ?)'
              ).bind(poId, warehouseId)
            ];
            const receivedTotals = new Map();
            for (const item of items) {
              const qty = Number(item?.qty);
              if (!item?.productId || !Number.isFinite(qty) || qty <= 0) {
                throw new OperationError('Item penerimaan barang tidak valid.', 400);
              }
              receivedTotals.set(item.productId, (receivedTotals.get(item.productId) || 0) + qty);
              statements.push(
                env.DB.prepare(
                  `UPDATE products SET current_stock = current_stock + ?, updated_at = datetime('now')
                   WHERE id = ?`
                ).bind(qty, item.productId),
                env.DB.prepare(
                  `INSERT INTO warehouse_stock (id, warehouse_id, product_id, qty, updated_at)
                   VALUES (?, ?, ?, ?, datetime('now'))
                   ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
                     qty = warehouse_stock.qty + excluded.qty,
                     updated_at = datetime('now')`
                ).bind(`wst-${warehouseId}-${item.productId}`, warehouseId, item.productId, qty)
              );
            }
            const batchTotals = new Map();
            for (const batch of batches) {
              const batchQty = Number(batch?.initialQty);
              const remainingQty = Number(batch?.remainingQty);
              if (
                !batch?.productId ||
                !batch?.id ||
                !Number.isFinite(batchQty) ||
                batchQty <= 0 ||
                !Number.isFinite(remainingQty) ||
                remainingQty !== batchQty
              ) {
                throw new OperationError('Data batch tidak valid.', 400);
              }
              batchTotals.set(batch.productId, (batchTotals.get(batch.productId) || 0) + batchQty);
              statements.push(prepareUpsertBatch(env.DB, batch));
            }
            for (const [productId, qty] of receivedTotals) {
              if (Number(batchTotals.get(productId) || 0) !== qty) {
                throw new OperationError(`Jumlah batch produk ${productId} tidak sama dengan jumlah penerimaan.`, 400);
              }
              const product = await env.DB.prepare('SELECT id FROM products WHERE id = ?').bind(productId).first();
              if (!product) throw new OperationError(`Produk ${productId} tidak ditemukan.`, 404);
            }
            if ([...batchTotals.keys()].some((productId) => !receivedTotals.has(productId))) {
              throw new OperationError('Batch penerimaan memuat produk yang tidak ada pada purchase order.', 400);
            }
            for (const movement of movements) statements.push(prepareInsertMovement(env.DB, movement));
            return {
              statements,
              body: { ok: true, poId }
            };
          }
        );
      }

      // Update single state key (non-relational keys)
      if (url.pathname.startsWith('/api/state/') && request.method === 'PUT') {
        const key = decodeURIComponent(url.pathname.slice('/api/state/'.length));
        if (!ALLOWED_KEYS.has(key)) {
          return jsonResponse({ ok: false, error: `Invalid state key: ${key}` }, 400);
        }
        if (key === 'finances' && !isOwner(currentUser)) {
          return jsonResponse({ ok: false, error: 'Hanya Owner yang dapat mengubah data keuangan.' }, 403);
        }
        const body = await request.json().catch(() => ({}));
        const statements = RELATIONAL_KEYS.has(key)
          ? prepareSeedRelationalStatements(env.DB, { [key]: body?.value || [] })
          : [env.DB.prepare(
            `INSERT INTO app_state (key, value, updated_at)
             VALUES (?, ?, datetime('now'))
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          ).bind(key, JSON.stringify(body?.value ?? null))];
        return await idempotentApiResponse(
          env.DB,
          request,
          currentUser,
          url.pathname,
          body,
          RELATIONAL_KEYS.has(key) ? ['stock:global'] : [],
          async () => ({
            statements,
            body: { ok: true, key, ...(RELATIONAL_KEYS.has(key) ? { relational: true } : {}) }
          })
        );
      }

      return jsonResponse({ ok: false, error: 'API endpoint not found' }, 404);
    } catch (err) {
      console.error('Worker API request failed', err);
      if (err instanceof OperationError) {
        return jsonResponse({ ok: false, error: err.message }, err.status);
      }
      return jsonResponse({ ok: false, error: 'Internal server error' }, 500);
    }
  }
};

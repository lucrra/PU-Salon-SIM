const ALLOWED_KEYS = new Set([
  'staff',
  'services',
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
  'purchaseReturns',
  'role',
  'activeStaffId'
]);

const jsonResponse = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store'
    }
  });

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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      if (!env.DB) {
        return jsonResponse({ ok: false, error: 'D1 database binding (DB) is not configured' }, 500);
      }

      try {
        // Health check
        if (url.pathname === '/api/health' && request.method === 'GET') {
          await ensureSchema(env.DB);
          const row = await env.DB.prepare('SELECT COUNT(*) AS keysCount FROM app_state').first();
          return jsonResponse({
            ok: true,
            database: 'pu-salon-db',
            keysCount: row?.keysCount ?? 0
          });
        }

        // Get all application state
        if (url.pathname === '/api/state' && request.method === 'GET') {
          await ensureSchema(env.DB);
          const { results } = await env.DB.prepare('SELECT key, value, updated_at FROM app_state').all();
          const state = {};
          for (const row of results || []) {
            try {
              state[row.key] = JSON.parse(row.value);
            } catch {
              state[row.key] = row.value;
            }
          }
          return jsonResponse({ ok: true, state });
        }

        // Bulk save / seed state
        if (url.pathname === '/api/state/bulk' && request.method === 'POST') {
          await ensureSchema(env.DB);
          const body = await request.json();
          const entries = body?.entries || {};
          const statements = [];

          for (const [key, value] of Object.entries(entries)) {
            if (!ALLOWED_KEYS.has(key)) continue;
            statements.push(
              env.DB.prepare(
                `INSERT INTO app_state (key, value, updated_at)
                 VALUES (?, ?, datetime('now'))
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
              ).bind(key, JSON.stringify(value))
            );
          }

          if (statements.length > 0) {
            await env.DB.batch(statements);
          }
          return jsonResponse({ ok: true, updated: statements.length });
        }

        // Reset state
        if (url.pathname === '/api/state/reset' && request.method === 'POST') {
          await ensureSchema(env.DB);
          const body = await request.json().catch(() => ({}));
          const entries = body?.entries || {};
          const statements = [env.DB.prepare('DELETE FROM app_state')];

          for (const [key, value] of Object.entries(entries)) {
            if (!ALLOWED_KEYS.has(key)) continue;
            statements.push(
              env.DB.prepare(
                `INSERT INTO app_state (key, value, updated_at)
                 VALUES (?, ?, datetime('now'))`
              ).bind(key, JSON.stringify(value))
            );
          }

          statements.push(
            env.DB.prepare(
              `INSERT INTO audit_logs (action, entity, details) VALUES (?, ?, ?)`
            ).bind('RESET', 'app_state', 'Reset database to initial demo state')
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
          const body = await request.json();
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

    // Serve static assets (React SPA)
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response('Not Found', { status: 404 });
  }
};

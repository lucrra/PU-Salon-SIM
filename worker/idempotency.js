const encoder = new TextEncoder();
const LOCK_TTL_SECONDS = 120;

export const OPERATIONS_DDL = [
  `CREATE TABLE IF NOT EXISTS operation_locks (
    lock_key TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS idempotency_records (
    idempotency_key TEXT NOT NULL,
    user_id TEXT NOT NULL,
    endpoint TEXT NOT NULL,
    request_hash TEXT NOT NULL,
    status_code INTEGER NOT NULL,
    response_json TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (user_id, idempotency_key)
  )`,
  `CREATE TABLE IF NOT EXISTS purchase_receipts (
    po_id TEXT PRIMARY KEY,
    warehouse_id TEXT NOT NULL,
    received_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_idempotency_created_at ON idempotency_records(created_at)`,
  `CREATE TRIGGER IF NOT EXISTS prevent_negative_product_stock
   BEFORE UPDATE OF current_stock ON products
   WHEN NEW.current_stock < 0
   BEGIN SELECT RAISE(ABORT, 'Insufficient product stock'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_negative_product_stock_insert
   BEFORE INSERT ON products
   WHEN NEW.current_stock < 0
   BEGIN SELECT RAISE(ABORT, 'Insufficient product stock'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_negative_batch_stock
   BEFORE UPDATE OF remaining_qty ON batches
   WHEN NEW.remaining_qty < 0
   BEGIN SELECT RAISE(ABORT, 'Insufficient batch stock'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_negative_batch_stock_insert
   BEFORE INSERT ON batches
   WHEN NEW.remaining_qty < 0
   BEGIN SELECT RAISE(ABORT, 'Insufficient batch stock'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_negative_warehouse_stock
   BEFORE UPDATE OF qty ON warehouse_stock
   WHEN NEW.qty < 0
   BEGIN SELECT RAISE(ABORT, 'Insufficient warehouse stock'); END`,
  `CREATE TRIGGER IF NOT EXISTS prevent_negative_warehouse_stock_insert
   BEFORE INSERT ON warehouse_stock
   WHEN NEW.qty < 0
   BEGIN SELECT RAISE(ABORT, 'Insufficient warehouse stock'); END`
];

export class OperationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'OperationError';
    this.status = status;
  }
}

const canonicalize = (value) => {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, canonicalize(value[key])])
    );
  }
  return value;
};

export async function hashRequestPayload(payload) {
  const bytes = encoder.encode(JSON.stringify(canonicalize(payload)));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function runIdempotentOperation(db, {
  idempotencyKey,
  userId,
  endpoint,
  payload,
  locks = [],
  execute
}) {
  if (
    typeof idempotencyKey !== 'string' ||
    !/^[A-Za-z0-9._:-]{8,128}$/.test(idempotencyKey)
  ) {
    throw new OperationError('Header Idempotency-Key wajib diisi (8–128 karakter).', 400);
  }

  const requestHash = await hashRequestPayload(payload);
  const ownerId = crypto.randomUUID();
  const lockKeys = [...new Set([`idempotency:${userId}:${idempotencyKey}`, ...locks])].sort();
  const acquired = [];
  const now = Math.floor(Date.now() / 1000);

  try {
    for (const lockKey of lockKeys) {
      const result = await db.prepare(
        `INSERT INTO operation_locks (lock_key, owner_id, expires_at)
         VALUES (?, ?, ?)
         ON CONFLICT(lock_key) DO UPDATE SET
           owner_id = excluded.owner_id,
           expires_at = excluded.expires_at,
           created_at = datetime('now')
         WHERE operation_locks.expires_at <= ?`
      ).bind(lockKey, ownerId, now + LOCK_TTL_SECONDS, now).run();
      if (Number(result?.meta?.changes) !== 1) {
        throw new OperationError('Operasi serupa sedang diproses. Coba lagi sebentar.', 409);
      }
      acquired.push(lockKey);
    }

    const stored = await db.prepare(
      `SELECT endpoint, request_hash, status_code, response_json
       FROM idempotency_records WHERE user_id = ? AND idempotency_key = ?`
    ).bind(userId, idempotencyKey).first();

    if (stored) {
      if (stored.endpoint !== endpoint || stored.request_hash !== requestHash) {
        throw new OperationError('Idempotency-Key sudah digunakan untuk request berbeda.', 409);
      }
      return {
        status: Number(stored.status_code),
        body: JSON.parse(stored.response_json),
        replayed: true
      };
    }

    const result = await execute();
    const status = Number(result?.status) || 200;
    const body = result?.body ?? { ok: true };
    const statements = [...(result?.statements || [])];
    statements.push(db.prepare(
      `INSERT INTO idempotency_records
       (idempotency_key, user_id, endpoint, request_hash, status_code, response_json)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind(idempotencyKey, userId, endpoint, requestHash, status, JSON.stringify(body)));

    await db.batch(statements);
    return { status, body, replayed: false };
  } finally {
    if (acquired.length > 0) {
      await db.batch(acquired.map((lockKey) => db.prepare(
        'DELETE FROM operation_locks WHERE lock_key = ? AND owner_id = ?'
      ).bind(lockKey, ownerId)));
    }
  }
}

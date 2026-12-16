import { runIdempotentOperation } from './idempotency.js';

/**
 * Relational D1 helpers for high-concurrency tables:
 * transactions, appointments, products, batches, warehouse_stock, inventory_movements.
 */

export const RELATIONAL_KEYS = new Set([
  'transactions',
  'appointments',
  'products',
  'batches',
  'warehouseStock',
  'movements'
]);

export const RELATIONAL_DDL = [
  `CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    invoice_no TEXT NOT NULL,
    date TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    staff_id TEXT,
    staff_name TEXT,
    subtotal REAL NOT NULL DEFAULT 0,
    discount REAL NOT NULL DEFAULT 0,
    discount_reason TEXT DEFAULT '',
    total REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'cash',
    payment_status TEXT NOT NULL DEFAULT 'paid',
    cash_given REAL NOT NULL DEFAULT 0,
    change_amount REAL NOT NULL DEFAULT 0,
    points_earned INTEGER NOT NULL DEFAULT 0,
    tier_before TEXT,
    tier_after TEXT,
    tier_upgraded INTEGER NOT NULL DEFAULT 0,
    notes TEXT DEFAULT '',
    items_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_transactions_customer ON transactions(customer_id)`,
  `CREATE TABLE IF NOT EXISTS appointments (
    id TEXT PRIMARY KEY,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT DEFAULT '',
    staff_id TEXT NOT NULL,
    staff_name TEXT DEFAULT '',
    service_ids_json TEXT NOT NULL DEFAULT '[]',
    date TEXT NOT NULL,
    time TEXT NOT NULL,
    duration INTEGER NOT NULL DEFAULT 60,
    status TEXT NOT NULL DEFAULT 'pending',
    booking_type TEXT NOT NULL DEFAULT 'online',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_appointments_date_staff ON appointments(date, staff_id)`,
  `CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    sku TEXT DEFAULT '',
    name TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'retail',
    category TEXT DEFAULT '',
    unit TEXT DEFAULT 'pcs',
    buy_price REAL NOT NULL DEFAULT 0,
    sell_price REAL NOT NULL DEFAULT 0,
    current_stock REAL NOT NULL DEFAULT 0,
    min_stock REAL NOT NULL DEFAULT 0,
    extra_json TEXT DEFAULT '{}',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS batches (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    batch_number TEXT DEFAULT '',
    date_in TEXT NOT NULL,
    expiry_date TEXT,
    initial_qty REAL NOT NULL DEFAULT 0,
    remaining_qty REAL NOT NULL DEFAULT 0,
    unit_cost REAL NOT NULL DEFAULT 0,
    supplier_id TEXT,
    notes TEXT DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_batches_product_date ON batches(product_id, date_in)`,
  `CREATE TABLE IF NOT EXISTS warehouse_stock (
    id TEXT PRIMARY KEY,
    warehouse_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    qty REAL NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(warehouse_id, product_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_warehouse_stock_wh_prod ON warehouse_stock(warehouse_id, product_id)`,
  `CREATE TABLE IF NOT EXISTS inventory_movements (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    product_id TEXT NOT NULL,
    product_name TEXT DEFAULT '',
    type TEXT NOT NULL,
    qty REAL NOT NULL DEFAULT 0,
    reference TEXT DEFAULT '',
    channel TEXT DEFAULT 'manual',
    invoice_no TEXT,
    customer_name TEXT,
    staff_name TEXT,
    source_id TEXT,
    warehouse_id TEXT,
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_movements_date ON inventory_movements(date DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_movements_product ON inventory_movements(product_id)`
];

const parseJsonSafe = (raw, fallback) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const rowToTransaction = (r) => ({
  id: r.id,
  invoiceNo: r.invoice_no,
  date: r.date,
  customerId: r.customer_id || null,
  customerName: r.customer_name,
  staffId: r.staff_id || null,
  staffName: r.staff_name || '',
  items: parseJsonSafe(r.items_json, []),
  subtotal: Number(r.subtotal) || 0,
  discount: Number(r.discount) || 0,
  discountReason: r.discount_reason || '',
  total: Number(r.total) || 0,
  paymentMethod: r.payment_method || 'cash',
  paymentStatus: r.payment_status || 'paid',
  cashGiven: Number(r.cash_given) || 0,
  change: Number(r.change_amount) || 0,
  pointsEarned: Number(r.points_earned) || 0,
  tierBefore: r.tier_before || null,
  tierAfter: r.tier_after || null,
  tierUpgraded: Boolean(r.tier_upgraded),
  notes: r.notes || ''
});

export const rowToAppointment = (r) => ({
  id: r.id,
  customerId: r.customer_id || null,
  customerName: r.customer_name,
  customerPhone: r.customer_phone || '',
  staffId: r.staff_id,
  staffName: r.staff_name || '',
  serviceIds: parseJsonSafe(r.service_ids_json, []),
  date: r.date,
  time: r.time,
  startTime: r.time,
  duration: Number(r.duration) || 60,
  status: r.status || 'pending',
  bookingType: r.booking_type || 'online',
  notes: r.notes || '',
  createdAt: r.created_at || null
});

export const rowToProduct = (r) => ({
  ...parseJsonSafe(r.extra_json, {}),
  id: r.id,
  sku: r.sku || '',
  name: r.name,
  type: r.type || 'retail',
  category: r.category || '',
  unit: r.unit || 'pcs',
  buyPrice: Number(r.buy_price) || 0,
  sellPrice: Number(r.sell_price) || 0,
  currentStock: Number(r.current_stock) || 0,
  minStock: Number(r.min_stock) || 0
});

export const rowToBatch = (r) => ({
  id: r.id,
  productId: r.product_id,
  batchNumber: r.batch_number || '',
  dateIn: r.date_in,
  expiryDate: r.expiry_date || null,
  initialQty: Number(r.initial_qty) || 0,
  remainingQty: Number(r.remaining_qty) || 0,
  unitCost: Number(r.unit_cost) || 0,
  supplierId: r.supplier_id || null,
  notes: r.notes || ''
});

export const rowToWarehouseStock = (r) => ({
  id: r.id,
  warehouseId: r.warehouse_id,
  productId: r.product_id,
  qty: Number(r.qty) || 0
});

export const rowToMovement = (r) => ({
  id: r.id,
  date: r.date,
  productId: r.product_id,
  productName: r.product_name || '',
  type: r.type,
  qty: Number(r.qty) || 0,
  reference: r.reference || '',
  channel: r.channel || 'manual',
  invoiceNo: r.invoice_no || null,
  customerName: r.customer_name || null,
  staffName: r.staff_name || null,
  sourceId: r.source_id || null,
  warehouseId: r.warehouse_id || null,
  notes: r.notes || ''
});

export const prepareInsertTransaction = (db, tx) =>
  db
    .prepare(
      `INSERT INTO transactions (
        id, invoice_no, date, customer_id, customer_name, staff_id, staff_name,
        subtotal, discount, discount_reason, total, payment_method, payment_status,
        cash_given, change_amount, points_earned, tier_before, tier_after, tier_upgraded,
        notes, items_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        status_note = excluded.notes`
    )
    .bind(
      tx.id,
      tx.invoiceNo || '',
      tx.date || new Date().toISOString(),
      tx.customerId || null,
      tx.customerName || 'Pelanggan Umum (Walk-in)',
      tx.staffId || null,
      tx.staffName || '',
      Number(tx.subtotal) || 0,
      Number(tx.discount) || 0,
      tx.discountReason || '',
      Number(tx.total) || 0,
      tx.paymentMethod || 'cash',
      tx.paymentStatus || 'paid',
      Number(tx.cashGiven) || 0,
      Number(tx.change) || 0,
      Number(tx.pointsEarned) || 0,
      tx.tierBefore || null,
      tx.tierAfter || null,
      tx.tierUpgraded ? 1 : 0,
      tx.notes || '',
      JSON.stringify(tx.items || [])
    );

export const prepareUpsertTransaction = (db, tx, { insertOnly = false } = {}) =>
  db
    .prepare(
      `INSERT INTO transactions (
        id, invoice_no, date, customer_id, customer_name, staff_id, staff_name,
        subtotal, discount, discount_reason, total, payment_method, payment_status,
        cash_given, change_amount, points_earned, tier_before, tier_after, tier_upgraded,
        notes, items_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ${insertOnly ? '' : `ON CONFLICT(id) DO UPDATE SET
        total = excluded.total,
        payment_status = excluded.payment_status,
        notes = excluded.notes,
        updated_at = datetime('now')`}`
    )
    .bind(
      tx.id,
      tx.invoiceNo || '',
      tx.date || new Date().toISOString(),
      tx.customerId || null,
      tx.customerName || 'Pelanggan Umum (Walk-in)',
      tx.staffId || null,
      tx.staffName || '',
      Number(tx.subtotal) || 0,
      Number(tx.discount) || 0,
      tx.discountReason || '',
      Number(tx.total) || 0,
      tx.paymentMethod || 'cash',
      tx.paymentStatus || 'paid',
      Number(tx.cashGiven) || 0,
      Number(tx.change) || 0,
      Number(tx.pointsEarned) || 0,
      tx.tierBefore || null,
      tx.tierAfter || null,
      tx.tierUpgraded ? 1 : 0,
      tx.notes || '',
      JSON.stringify(tx.items || [])
    );

export const prepareUpsertAppointment = (db, apt) =>
  db
    .prepare(
      `INSERT INTO appointments (
        id, customer_id, customer_name, customer_phone, staff_id, staff_name,
        service_ids_json, date, time, duration, status, booking_type, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        customer_id = excluded.customer_id,
        customer_name = excluded.customer_name,
        customer_phone = excluded.customer_phone,
        staff_id = excluded.staff_id,
        staff_name = excluded.staff_name,
        service_ids_json = excluded.service_ids_json,
        date = excluded.date,
        time = excluded.time,
        duration = excluded.duration,
        status = excluded.status,
        booking_type = excluded.booking_type,
        notes = excluded.notes,
        updated_at = datetime('now')`
    )
    .bind(
      apt.id,
      apt.customerId || null,
      apt.customerName || '',
      apt.customerPhone || '',
      apt.staffId || '',
      apt.staffName || '',
      JSON.stringify(apt.serviceIds || []),
      apt.date || '',
      apt.time || apt.startTime || '',
      Number(apt.duration) || 60,
      apt.status || 'pending',
      apt.bookingType || 'online',
      apt.notes || '',
      apt.createdAt || new Date().toISOString()
    );

export const prepareUpsertProduct = (db, prd) => {
  const { id, sku, name, type, category, unit, buyPrice, sellPrice, currentStock, minStock, ...rest } = prd;
  return db
    .prepare(
      `INSERT INTO products (
        id, sku, name, type, category, unit, buy_price, sell_price, current_stock, min_stock, extra_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        sku = excluded.sku,
        name = excluded.name,
        type = excluded.type,
        category = excluded.category,
        unit = excluded.unit,
        buy_price = excluded.buy_price,
        sell_price = excluded.sell_price,
        min_stock = excluded.min_stock,
        extra_json = excluded.extra_json,
        updated_at = datetime('now')`
    )
    .bind(
      id,
      sku || '',
      name || '',
      type || 'retail',
      category || '',
      unit || 'pcs',
      Number(buyPrice) || 0,
      Number(sellPrice) || 0,
      Number(currentStock) || 0,
      Number(minStock) || 0,
      JSON.stringify(rest || {})
    );
};

export const prepareUpsertBatch = (db, b) =>
  db
    .prepare(
      `INSERT INTO batches (
        id, product_id, batch_number, date_in, expiry_date, initial_qty, remaining_qty, unit_cost, supplier_id, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        expiry_date = excluded.expiry_date,
        notes = excluded.notes,
        updated_at = datetime('now')`
    )
    .bind(
      b.id,
      b.productId,
      b.batchNumber || '',
      b.dateIn || new Date().toISOString().slice(0, 10),
      b.expiryDate || null,
      Number(b.initialQty) || 0,
      Number(b.remainingQty) || 0,
      Number(b.unitCost) || 0,
      b.supplierId || null,
      b.notes || ''
    );

export const prepareUpsertWarehouseStock = (db, ws) =>
  db
    .prepare(
      `INSERT INTO warehouse_stock (id, warehouse_id, product_id, qty, updated_at)
       VALUES (?, ?, ?, ?, datetime('now'))
       ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
         updated_at = datetime('now')`
    )
    .bind(
      ws.id || `wst-${ws.warehouseId}-${ws.productId}`,
      ws.warehouseId,
      ws.productId,
      Number(ws.qty) || 0
    );

export const prepareInsertMovement = (db, m) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO inventory_movements (
        id, date, product_id, product_name, type, qty, reference,
        channel, invoice_no, customer_name, staff_name, source_id, warehouse_id, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      m.id,
      m.date || new Date().toISOString(),
      m.productId,
      m.productName || '',
      m.type || 'out',
      Number(m.qty) || 0,
      m.reference || '',
      m.channel || 'manual',
      m.invoiceNo || null,
      m.customerName || null,
      m.staffName || null,
      m.sourceId || null,
      m.warehouseId || null,
      m.notes || ''
    );

export function prepareSeedRelationalStatements(db, entries = {}, { clearFirst = false } = {}) {
  const statements = [];

  if (clearFirst) {
    statements.push(
      db.prepare('DELETE FROM transactions'),
      db.prepare('DELETE FROM appointments'),
      db.prepare('DELETE FROM products'),
      db.prepare('DELETE FROM batches'),
      db.prepare('DELETE FROM warehouse_stock'),
      db.prepare('DELETE FROM inventory_movements')
    );
  }

  for (const tx of entries.transactions || []) {
    statements.push(prepareUpsertTransaction(db, tx));
  }
  for (const apt of entries.appointments || []) {
    statements.push(prepareUpsertAppointment(db, apt));
  }
  for (const prd of entries.products || []) {
    statements.push(prepareUpsertProduct(db, prd));
  }
  for (const b of entries.batches || []) {
    statements.push(prepareUpsertBatch(db, b));
  }
  for (const ws of entries.warehouseStock || []) {
    statements.push(prepareUpsertWarehouseStock(db, ws));
  }
  for (const m of entries.movements || []) {
    statements.push(prepareInsertMovement(db, m));
  }

  return statements;
}

export async function seedRelationalTables(db, entries = {}, { clearFirst = false } = {}) {
  const statements = prepareSeedRelationalStatements(db, entries, { clearFirst });
  if (statements.length > 0) await db.batch(statements);
}

export async function loadRelationalState(db, legacyAppState = {}) {
  const [txRes, aptRes, prdRes, batchRes, wsRes, movRes] = await Promise.all([
    db.prepare('SELECT * FROM transactions ORDER BY date DESC').all(),
    db.prepare('SELECT * FROM appointments ORDER BY date DESC, time DESC').all(),
    db.prepare('SELECT * FROM products').all(),
    db.prepare('SELECT * FROM batches ORDER BY date_in ASC').all(),
    db.prepare('SELECT * FROM warehouse_stock').all(),
    db.prepare('SELECT * FROM inventory_movements ORDER BY date DESC').all()
  ]);

  let transactions = (txRes.results || []).map(rowToTransaction);
  let appointments = (aptRes.results || []).map(rowToAppointment);
  let products = (prdRes.results || []).map(rowToProduct);
  let batches = (batchRes.results || []).map(rowToBatch);
  let warehouseStock = (wsRes.results || []).map(rowToWarehouseStock);
  let movements = (movRes.results || []).map(rowToMovement);

  // Auto-migrate legacy app_state JSON rows into relational tables on first read
  const toMigrate = {};
  if (transactions.length === 0 && Array.isArray(legacyAppState.transactions) && legacyAppState.transactions.length > 0) {
    toMigrate.transactions = legacyAppState.transactions;
    transactions = legacyAppState.transactions;
  }
  if (appointments.length === 0 && Array.isArray(legacyAppState.appointments) && legacyAppState.appointments.length > 0) {
    toMigrate.appointments = legacyAppState.appointments;
    appointments = legacyAppState.appointments;
  }
  if (products.length === 0 && Array.isArray(legacyAppState.products) && legacyAppState.products.length > 0) {
    toMigrate.products = legacyAppState.products;
    products = legacyAppState.products;
  }
  if (batches.length === 0 && Array.isArray(legacyAppState.batches) && legacyAppState.batches.length > 0) {
    toMigrate.batches = legacyAppState.batches;
    batches = legacyAppState.batches;
  }
  if (warehouseStock.length === 0 && Array.isArray(legacyAppState.warehouseStock) && legacyAppState.warehouseStock.length > 0) {
    toMigrate.warehouseStock = legacyAppState.warehouseStock;
    warehouseStock = legacyAppState.warehouseStock;
  }
  if (movements.length === 0 && Array.isArray(legacyAppState.movements) && legacyAppState.movements.length > 0) {
    toMigrate.movements = legacyAppState.movements;
    movements = legacyAppState.movements;
  }

  if (Object.keys(toMigrate).length > 0) {
    await runIdempotentOperation(db, {
      idempotencyKey: 'legacy-state-migration',
      userId: 'system',
      endpoint: '/internal/state/legacy-migration',
      payload: toMigrate,
      locks: ['stock:global'],
      execute: async () => ({
        statements: prepareSeedRelationalStatements(db, toMigrate),
        body: { ok: true }
      })
    });
  }

  return { transactions, appointments, products, batches, warehouseStock, movements };
}

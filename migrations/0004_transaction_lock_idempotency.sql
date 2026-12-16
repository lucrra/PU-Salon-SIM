CREATE TABLE IF NOT EXISTS operation_locks (
  lock_key TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS idempotency_records (
  idempotency_key TEXT NOT NULL,
  user_id TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS purchase_receipts (
  po_id TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL,
  received_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_idempotency_created_at
  ON idempotency_records(created_at);

CREATE TRIGGER IF NOT EXISTS prevent_negative_product_stock
BEFORE UPDATE OF current_stock ON products
WHEN NEW.current_stock < 0
BEGIN
  SELECT RAISE(ABORT, 'Insufficient product stock');
END;

CREATE TRIGGER IF NOT EXISTS prevent_negative_product_stock_insert
BEFORE INSERT ON products
WHEN NEW.current_stock < 0
BEGIN
  SELECT RAISE(ABORT, 'Insufficient product stock');
END;

CREATE TRIGGER IF NOT EXISTS prevent_negative_batch_stock
BEFORE UPDATE OF remaining_qty ON batches
WHEN NEW.remaining_qty < 0
BEGIN
  SELECT RAISE(ABORT, 'Insufficient batch stock');
END;

CREATE TRIGGER IF NOT EXISTS prevent_negative_batch_stock_insert
BEFORE INSERT ON batches
WHEN NEW.remaining_qty < 0
BEGIN
  SELECT RAISE(ABORT, 'Insufficient batch stock');
END;

CREATE TRIGGER IF NOT EXISTS prevent_negative_warehouse_stock
BEFORE UPDATE OF qty ON warehouse_stock
WHEN NEW.qty < 0
BEGIN
  SELECT RAISE(ABORT, 'Insufficient warehouse stock');
END;

CREATE TRIGGER IF NOT EXISTS prevent_negative_warehouse_stock_insert
BEFORE INSERT ON warehouse_stock
WHEN NEW.qty < 0
BEGIN
  SELECT RAISE(ABORT, 'Insufficient warehouse stock');
END;

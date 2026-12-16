import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadRelationalState,
  rowToAppointment,
  rowToBatch,
  rowToMovement,
  rowToProduct,
  rowToTransaction,
  rowToWarehouseStock,
  prepareUpsertProduct,
  prepareUpsertBatch,
  prepareUpsertWarehouseStock,
  prepareUpsertTransaction
} from '../worker/d1Relational.js';

test('rowToTransaction: memetakan kolom SQLite ke objek transaksi frontend', () => {
  const tx = rowToTransaction({
    id: 'trx-1',
    invoice_no: 'INV-20261216-001',
    date: '2026-12-16T08:00:00.000Z',
    customer_id: 'cst-1',
    customer_name: 'Rina',
    staff_id: 'stf-1',
    staff_name: 'Budi',
    subtotal: 100000,
    discount: 10000,
    discount_reason: 'Member',
    total: 90000,
    payment_method: 'qris',
    payment_status: 'paid',
    cash_given: 90000,
    change_amount: 0,
    points_earned: 9,
    tier_before: 'Standard',
    tier_after: 'Silver',
    tier_upgraded: 1,
    notes: 'OK',
    items_json: JSON.stringify([{ id: 'srv-1', name: 'Cut', qty: 1 }])
  });

  assert.equal(tx.invoiceNo, 'INV-20261216-001');
  assert.equal(tx.total, 90000);
  assert.equal(tx.tierUpgraded, true);
  assert.equal(tx.items.length, 1);
});

test('rowToAppointment, rowToProduct, rowToBatch, rowToWarehouseStock, rowToMovement: memetakan kolom SQLite dengan benar', () => {
  const apt = rowToAppointment({
    id: 'apt-1',
    customer_name: 'Sari',
    staff_id: 'stf-2',
    service_ids_json: '["srv-1"]',
    date: '2026-12-16',
    time: '14:00',
    duration: 45,
    status: 'confirmed',
    booking_type: 'walk-in'
  });
  assert.equal(apt.startTime, '14:00');
  assert.deepEqual(apt.serviceIds, ['srv-1']);

  const prd = rowToProduct({
    id: 'prd-1',
    sku: 'SKU-1',
    name: 'Pomade',
    type: 'retail',
    buy_price: 50000,
    sell_price: 85000,
    current_stock: 12,
    min_stock: 3,
    extra_json: '{"brand":"Suavecito"}'
  });
  assert.equal(prd.currentStock, 12);
  assert.equal(prd.brand, 'Suavecito');

  const batch = rowToBatch({
    id: 'b-1',
    product_id: 'prd-1',
    batch_number: 'B01',
    date_in: '2026-11-01',
    initial_qty: 10,
    remaining_qty: 4,
    unit_cost: 50000
  });
  assert.equal(batch.remainingQty, 4);

  const ws = rowToWarehouseStock({ id: 'ws-1', warehouse_id: 'wh-retail', product_id: 'prd-1', qty: 7 });
  assert.equal(ws.warehouseId, 'wh-retail');
  assert.equal(ws.qty, 7);

  const mov = rowToMovement({
    id: 'mov-1',
    date: '2026-12-16',
    product_id: 'prd-1',
    product_name: 'Pomade',
    type: 'out',
    qty: 2,
    warehouse_id: 'wh-retail'
  });
  assert.equal(mov.warehouseId, 'wh-retail');
  assert.equal(mov.qty, 2);
});

test('loadRelationalState: otomatis memigrasikan data lama app_state jika tabel relasional masih kosong', async () => {
  const batchedStatements = [];
  const records = new Map();
  const mockDb = {
    prepare(sql) {
      return {
        sql,
        args: [],
        bind(...args) {
          this.args = args;
          return this;
        },
        async run() {
          if (sql.includes('INSERT INTO operation_locks')) return { meta: { changes: 1 } };
          return { meta: { changes: 1 } };
        },
        async first() {
          const [userId, idempotencyKey] = this.args;
          return records.get(`${userId}:${idempotencyKey}`) || null;
        },
        async all() {
          return { results: [] };
        }
      };
    },
    async batch(stmts) {
      batchedStatements.push(...stmts);
      for (const statement of stmts) {
        if (statement.sql.includes('INSERT INTO idempotency_records')) {
          const [idempotencyKey, userId, endpoint, requestHash, statusCode, responseJson] = statement.args;
          records.set(`${userId}:${idempotencyKey}`, {
            idempotency_key: idempotencyKey,
            user_id: userId,
            endpoint,
            request_hash: requestHash,
            status_code: statusCode,
            response_json: responseJson
          });
        }
      }
      return [];
    }
  };

  const state = await loadRelationalState(mockDb, {
    transactions: [{ id: 'trx-legacy', invoiceNo: 'INV-1', customerName: 'Budi', total: 50000 }],
    appointments: [{ id: 'apt-legacy', customerName: 'Andi', staffId: 'stf-1', date: '2026-12-16', time: '11:00' }],
    products: [{ id: 'prd-legacy', name: 'Gel', currentStock: 5 }]
  });

  assert.equal(state.transactions.length, 1);
  assert.equal(state.appointments.length, 1);
  assert.equal(state.products.length, 1);
  assert.equal(batchedStatements.filter(({ sql }) => /INSERT INTO (transactions|appointments|products)/.test(sql)).length, 3);
});

test('upsert transaksional dapat dibuat insert-only dan sinkronisasi state tidak menimpa stok', () => {
  const statements = [];
  const db = {
    prepare(sql) {
      statements.push(sql);
      return { bind() { return this; } };
    }
  };

  prepareUpsertTransaction(db, { id: 'tx-1' }, { insertOnly: true });
  prepareUpsertProduct(db, { id: 'prd-1', currentStock: 5 });
  prepareUpsertBatch(db, { id: 'batch-1', productId: 'prd-1', remainingQty: 4 });
  prepareUpsertWarehouseStock(db, { id: 'stock-1', warehouseId: 'wh-1', productId: 'prd-1', qty: 4 });

  assert.doesNotMatch(statements[0], /ON CONFLICT/);
  assert.doesNotMatch(statements[1].split('ON CONFLICT')[1], /current_stock\s*=/);
  assert.doesNotMatch(statements[2].split('ON CONFLICT')[1], /remaining_qty\s*=/);
  assert.doesNotMatch(statements[3].split('ON CONFLICT')[1], /qty\s*=/);
});

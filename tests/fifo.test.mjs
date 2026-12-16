import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFifoStockDeduction,
  computeFifoBatchDeduction,
  computeWarehouseDeduction
} from '../src/utils/inventoryFifo.js';

test('FIFO batch deduction: selalu mengurangi batch paling lama (dateIn terawal) terlebih dahulu', () => {
  const batches = [
    { id: 'b-new', productId: 'prd-1', batchNumber: 'B-NEW', dateIn: '2026-11-20', remainingQty: 10 },
    { id: 'b-old', productId: 'prd-1', batchNumber: 'B-OLD', dateIn: '2026-10-01', remainingQty: 4 },
    { id: 'b-mid', productId: 'prd-1', batchNumber: 'B-MID', dateIn: '2026-11-05', remainingQty: 6 }
  ];

  const { nextBatches, deductedBatches, remainingUnfulfilled } = computeFifoBatchDeduction(
    batches,
    'prd-1',
    7
  );

  assert.equal(remainingUnfulfilled, 0);
  assert.deepEqual(
    deductedBatches.map((d) => ({ id: d.batchId, qty: d.qty })),
    [
      { id: 'b-old', qty: 4 },
      { id: 'b-mid', qty: 3 }
    ]
  );

  const byId = Object.fromEntries(nextBatches.map((b) => [b.id, b.remainingQty]));
  assert.equal(byId['b-old'], 0);
  assert.equal(byId['b-mid'], 3);
  assert.equal(byId['b-new'], 10);
});

test('FIFO batch deduction: tidak menghasilkan stok negatif saat permintaan melebihi total batch', () => {
  const batches = [
    { id: 'b-1', productId: 'prd-1', batchNumber: 'B-1', dateIn: '2026-10-01', remainingQty: 3 }
  ];

  const { nextBatches, remainingUnfulfilled } = computeFifoBatchDeduction(batches, 'prd-1', 5);

  assert.equal(nextBatches[0].remainingQty, 0);
  assert.equal(remainingUnfulfilled, 2);
});

test('Warehouse deduction: produk retail memprioritaskan wh-retail -> wh-main -> wh-barber', () => {
  const warehouseStock = [
    { id: 'w1', warehouseId: 'wh-barber', productId: 'prd-retail', qty: 5 },
    { id: 'w2', warehouseId: 'wh-main', productId: 'prd-retail', qty: 4 },
    { id: 'w3', warehouseId: 'wh-retail', productId: 'prd-retail', qty: 2 }
  ];

  const { nextWarehouseStock, allocations, unallocated } = computeWarehouseDeduction(
    warehouseStock,
    { id: 'prd-retail', type: 'retail' },
    5
  );

  assert.equal(unallocated, 0);
  assert.deepEqual(allocations, [
    { warehouseId: 'wh-retail', qty: 2 },
    { warehouseId: 'wh-main', qty: 3 }
  ]);

  const byWh = Object.fromEntries(nextWarehouseStock.map((r) => [r.warehouseId, r.qty]));
  assert.equal(byWh['wh-retail'], 0);
  assert.equal(byWh['wh-main'], 1);
  assert.equal(byWh['wh-barber'], 5);
});

test('Warehouse deduction: bahan treatment memprioritaskan wh-barber -> wh-main -> wh-retail', () => {
  const warehouseStock = [
    { id: 'w1', warehouseId: 'wh-retail', productId: 'prd-trt', qty: 5 },
    { id: 'w2', warehouseId: 'wh-main', productId: 'prd-trt', qty: 4 },
    { id: 'w3', warehouseId: 'wh-barber', productId: 'prd-trt', qty: 2 }
  ];

  const { allocations, unallocated } = computeWarehouseDeduction(
    warehouseStock,
    { id: 'prd-trt', type: 'treatment' },
    4
  );

  assert.equal(unallocated, 0);
  assert.deepEqual(allocations, [
    { warehouseId: 'wh-barber', qty: 2 },
    { warehouseId: 'wh-main', qty: 2 }
  ]);
});

test('applyFifoStockDeduction: memperbarui batch, currentStock produk, gudang, dan audit movement', () => {
  const products = [{ id: 'prd-1', name: 'Matte Pomade', type: 'retail', currentStock: 10 }];
  const batches = [
    { id: 'b-1', productId: 'prd-1', batchNumber: 'B-1', dateIn: '2026-10-01', remainingQty: 3 },
    { id: 'b-2', productId: 'prd-1', batchNumber: 'B-2', dateIn: '2026-11-01', remainingQty: 7 }
  ];
  const warehouseStock = [
    { id: 'ws-1', warehouseId: 'wh-retail', productId: 'prd-1', qty: 4 },
    { id: 'ws-2', warehouseId: 'wh-main', productId: 'prd-1', qty: 6 }
  ];

  const result = applyFifoStockDeduction({
    batches,
    products,
    warehouseStock,
    productId: 'prd-1',
    qtyToDeduct: 6,
    reference: 'INV-20261216-101',
    nowIso: '2026-12-16T08:00:00.000Z',
    meta: { channel: 'pos', invoiceNo: 'INV-20261216-101', customerName: 'Andi' }
  });

  assert.equal(result.nextProducts[0].currentStock, 4);
  assert.equal(result.nextBatches[0].remainingQty, 0);
  assert.equal(result.nextBatches[1].remainingQty, 4);
  assert.equal(result.movementRows.length, 2);
  assert.deepEqual(
    result.movementRows.map((m) => ({ wh: m.warehouseId, qty: m.qty, type: m.type })),
    [
      { wh: 'wh-retail', qty: 4, type: 'out' },
      { wh: 'wh-main', qty: 2, type: 'out' }
    ]
  );
});

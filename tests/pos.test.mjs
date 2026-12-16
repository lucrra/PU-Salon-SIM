import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCartTotals,
  calculateCashPayment,
  executePosCheckout
} from '../src/utils/posEngine.js';

test('calculateCartTotals: menghitung subtotal, diskon persentase + kustom, dan mencegah total negatif', () => {
  const items = [
    { id: 'srv-1', type: 'service', price: 120000, qty: 1 },
    { id: 'prd-1', type: 'product', price: 85000, qty: 2 }
  ];

  const normal = calculateCartTotals({ items, discountPercent: 10, customDiscount: 10000 });
  assert.equal(normal.subtotal, 290000);
  assert.equal(normal.discount, 39000);
  assert.equal(normal.total, 251000);

  const clamped = calculateCartTotals({ items, discountPercent: 50, customDiscount: 500000 });
  assert.equal(clamped.discount, 290000);
  assert.equal(clamped.total, 0);
});

test('calculateCashPayment: memvalidasi uang tunai cukup dan menghitung kembalian', () => {
  assert.deepEqual(calculateCashPayment({ total: 150000, cashGiven: 200000 }), {
    isValid: true,
    change: 50000,
    shortfall: 0
  });

  assert.deepEqual(calculateCashPayment({ total: 150000, cashGiven: 100000 }), {
    isValid: false,
    change: 0,
    shortfall: 50000
  });
});

test('executePosCheckout: memotong stok ritel & bahan layanan secara FIFO, mencatat keuangan, poin CRM, dan menyelesaikan appointment', () => {
  const initialState = {
    products: [
      { id: 'prd-pomade', name: 'Matte Pomade', type: 'retail', currentStock: 5 },
      { id: 'prd-cream', name: 'Creambath 500g', type: 'treatment', currentStock: 6 }
    ],
    batches: [
      { id: 'b-p1', productId: 'prd-pomade', batchNumber: 'PM-01', dateIn: '2026-10-01', remainingQty: 1 },
      { id: 'b-p2', productId: 'prd-pomade', batchNumber: 'PM-02', dateIn: '2026-11-01', remainingQty: 4 },
      { id: 'b-c1', productId: 'prd-cream', batchNumber: 'CR-01', dateIn: '2026-10-10', remainingQty: 2 },
      { id: 'b-c2', productId: 'prd-cream', batchNumber: 'CR-02', dateIn: '2026-11-10', remainingQty: 4 }
    ],
    warehouseStock: [
      { id: 'w1', warehouseId: 'wh-retail', productId: 'prd-pomade', qty: 3 },
      { id: 'w2', warehouseId: 'wh-main', productId: 'prd-pomade', qty: 2 },
      { id: 'w3', warehouseId: 'wh-barber', productId: 'prd-cream', qty: 3 },
      { id: 'w4', warehouseId: 'wh-main', productId: 'prd-cream', qty: 3 }
    ],
    services: [
      {
        id: 'srv-creambath',
        name: 'Creambath Tradisional',
        price: 150000,
        materials: [{ productId: 'prd-cream', qty: 2 }]
      }
    ],
    customers: [
      {
        id: 'cst-1',
        name: 'Rina Wijaya',
        visitCount: 2,
        totalSpent: 400000,
        loyaltyPoints: 40,
        tier: 'Standard'
      }
    ],
    appointments: [
      { id: 'apt-1', customerId: 'cst-1', status: 'in_progress' }
    ],
    transactions: [],
    financialRecords: [],
    movements: []
  };

  const result = executePosCheckout({
    state: initialState,
    nowIso: '2026-12-16T08:00:00.000Z',
    invoiceNo: 'INV-20261216-999',
    payload: {
      appointmentId: 'apt-1',
      customerId: 'cst-1',
      customerName: 'Rina Wijaya',
      staffId: 'stf-2',
      staffName: 'Siti Rahmawati',
      items: [
        { id: 'prd-pomade', type: 'product', name: 'Matte Pomade', price: 85000, qty: 2 },
        { id: 'srv-creambath', type: 'service', name: 'Creambath Tradisional', price: 150000, qty: 2 }
      ],
      subtotal: 470000,
      discount: 20000,
      discountReason: 'Promo Member',
      total: 450000,
      paymentMethod: 'qris',
      cashGiven: 450000,
      change: 0
    }
  });

  // 1. Produk ritel & bahan layanan (2x2 = 4 unit) keduanya terpotong akurat tanpa saling menimpa
  const prodById = Object.fromEntries(result.nextProducts.map((p) => [p.id, p.currentStock]));
  assert.equal(prodById['prd-pomade'], 3);
  assert.equal(prodById['prd-cream'], 2);

  // 2. Batch FIFO keduanya terpotong sesuai urutan dateIn
  const batchById = Object.fromEntries(result.nextBatches.map((b) => [b.id, b.remainingQty]));
  assert.equal(batchById['b-p1'], 0);
  assert.equal(batchById['b-p2'], 3);
  assert.equal(batchById['b-c1'], 0);
  assert.equal(batchById['b-c2'], 2);

  // 3. Jurnal keuangan mencatat pemasukan QRIS
  assert.equal(result.newFinanceRecord.type, 'income');
  assert.equal(result.newFinanceRecord.amount, 450000);
  assert.equal(result.newFinanceRecord.paymentMethod, 'QRIS');

  // 4. CRM: poin bertambah (450.000 / 10.000 = 45 poin) & tier naik Standard -> Silver (totalSpent 850.000 >= 500.000)
  const updatedCust = result.nextCustomers[0];
  assert.equal(updatedCust.visitCount, 3);
  assert.equal(updatedCust.totalSpent, 850000);
  assert.equal(updatedCust.loyaltyPoints, 85);
  assert.equal(updatedCust.tier, 'Silver');
  assert.equal(result.newTransaction.tierUpgraded, true);

  // 5. Appointment terkait menjadi completed
  assert.equal(result.nextAppointments[0].status, 'completed');
});

test('executePosCheckout: transaksi walk-in tanpa customerId tetap berjalan aman', () => {
  const result = executePosCheckout({
    state: {
      products: [],
      batches: [],
      warehouseStock: [],
      services: [{ id: 'srv-cut', name: 'Gentlemen Cut', price: 80000, materials: [] }],
      customers: [],
      appointments: [],
      transactions: [],
      financialRecords: [],
      movements: []
    },
    nowIso: '2026-12-16T08:00:00.000Z',
    invoiceNo: 'INV-20261216-100',
    payload: {
      customerId: null,
      customerName: '',
      staffId: 'stf-1',
      staffName: 'Budi Santoso',
      items: [{ id: 'srv-cut', type: 'service', name: 'Gentlemen Cut', price: 80000, qty: 1 }],
      subtotal: 80000,
      discount: 0,
      total: 80000,
      paymentMethod: 'cash',
      cashGiven: 100000,
      change: 20000
    }
  });

  assert.equal(result.newTransaction.customerName, 'Pelanggan Umum (Walk-in)');
  assert.equal(result.newTransaction.pointsEarned, 0);
  assert.equal(result.newFinanceRecord.paymentMethod, 'Tunai');
});
